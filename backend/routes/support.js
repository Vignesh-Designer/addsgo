import express from 'express';
import { randomUUID } from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from '../database.js';
import { authenticateToken } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();
router.use(authenticateToken);

const MAX_MESSAGE_LENGTH = 4000;
const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024;
const supportUploadDir = path.resolve(__dirname, '../private_uploads/support');
const allowedAttachments = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'video/quicktime': ['mov'],
};

fs.mkdirSync(supportUploadDir, { recursive: true });

const supportUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, supportUploadDir),
    filename: (_req, file, callback) => {
      const extension = allowedAttachments[file.mimetype]?.[0];
      callback(null, `${randomUUID()}.${extension}`);
    },
  }),
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname || '').slice(1).toLowerCase();
    if (allowedAttachments[file.mimetype]?.includes(extension)) {
      callback(null, true);
      return;
    }
    callback(new Error('Choose a supported image or video file.'));
  },
  limits: { fileSize: MAX_ATTACHMENT_SIZE, files: 1 },
});

function uploadSupportAttachment(req, res, next) {
  supportUpload.single('attachment')(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Support images and videos must be 25 MB or smaller' });
    }
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Send one image or video per support message' });
    }
    if (error.message === 'Choose a supported image or video file.') {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  });
}

function validId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function formatMessage(message) {
  if (!message) return message;
  const { attachment_path: attachmentPath, ...formatted } = message;
  return {
    ...formatted,
    attachment_url: attachmentPath
      ? `/support/media/${encodeURIComponent(attachmentPath)}`
      : null,
  };
}

function getAttachmentFields(file) {
  return file
    ? {
      path: file.filename,
      name: file.originalname.split(/[\\/]/).pop(),
      mime: file.mimetype,
    }
    : { path: null, name: null, mime: null };
}

async function removeUploadedFile(file) {
  if (!file) return;
  try {
    await fs.promises.unlink(file.path);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Failed to remove an unsaved support attachment:', error);
    }
  }
}

router.get('/media/:filename', async (req, res) => {
  const { filename } = req.params;
  if (!/^[0-9a-f-]{36}\.(jpg|jpeg|png|gif|webp|mp4|webm|mov)$/i.test(filename)) {
    return res.status(404).json({ error: 'Support attachment not found' });
  }

  try {
    const attachment = await query.get(
      `SELECT m.attachment_path, m.attachment_name, m.attachment_mime,
              t.user_id, t.admin_requested
       FROM support_messages m
       JOIN support_threads t ON t.id = m.thread_id
       WHERE m.attachment_path = ?`,
      [filename]
    );
    if (!attachment) return res.status(404).json({ error: 'Support attachment not found' });

    if (Number(attachment.user_id) !== Number(req.user.id)) {
      const currentUser = await query.get('SELECT role FROM users WHERE id = ?', [req.user.id]);
      if (currentUser?.role !== 'admin' || !attachment.admin_requested) {
        return res.status(404).json({ error: 'Support attachment not found' });
      }
    }

    const attachmentPath = path.resolve(supportUploadDir, filename);
    if (path.dirname(attachmentPath) !== supportUploadDir) {
      return res.status(404).json({ error: 'Support attachment not found' });
    }
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(attachment.attachment_mime);
    res.set('Content-Disposition', `inline; filename="${encodeURIComponent(attachment.attachment_name)}"`);
    return res.sendFile(attachmentPath);
  } catch (err) {
    console.error('Failed to load support attachment:', err);
    return res.status(500).json({ error: 'Unable to load this support attachment right now' });
  }
});

async function notifyAdmins(thread, title, message, uniqueBase, recipients) {
  const admins = recipients || await query.all("SELECT id FROM users WHERE role = 'admin'");
  if (!admins.length) {
    const error = new Error('There are no support administrators available right now.');
    error.status = 503;
    throw error;
  }

  for (const admin of admins) {
    await query.run(
      `INSERT OR IGNORE INTO notifications
        (user_id, listing_id, support_thread_id, type, title, message, unique_key)
       VALUES (?, ?, ?, 'support_request', ?, ?, ?)`,
      [
        admin.id,
        thread.listing_id,
        thread.id,
        title,
        message,
        `${uniqueBase}:admin:${admin.id}`,
      ]
    );
  }
}

router.get('/threads', async (req, res) => {
  try {
    const threads = await query.all(
      `SELECT t.id, t.listing_id, t.topic, t.status, t.admin_requested,
              t.created_at, t.updated_at,
              l.title AS listing_title,
              (SELECT COALESCE(NULLIF(content, ''), CASE
                 WHEN attachment_mime LIKE 'video/%' THEN 'Video attachment'
                 WHEN attachment_mime LIKE 'image/%' THEN 'Image attachment'
                 ELSE ''
               END) FROM support_messages m
               WHERE m.thread_id = t.id
               ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message,
              (SELECT COUNT(*) FROM support_messages m
               WHERE m.thread_id = t.id
                 AND m.sender_type IN ('admin', 'assistant')
                 AND m.user_read_at IS NULL) AS unread_count
       FROM support_threads t
       LEFT JOIN listings l ON l.id = t.listing_id
       WHERE t.user_id = ?
       ORDER BY t.updated_at DESC, t.id DESC`,
      [req.user.id]
    );
    return res.json({ threads });
  } catch (err) {
    console.error('Failed to load support threads:', err);
    return res.status(500).json({ error: 'Unable to load your support conversations right now' });
  }
});

router.post('/threads', uploadSupportAttachment, async (req, res) => {
  const topic = req.body.topic === 'ad' ? 'ad' : req.body.topic === 'general' ? 'general' : null;
  const listingId = req.body.listing_id == null || req.body.listing_id === ''
    ? null
    : validId(req.body.listing_id);
  const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';

  if (!topic || content.length > MAX_MESSAGE_LENGTH || (!content && !req.file)) {
    await removeUploadedFile(req.file);
    return res.status(400).json({ error: 'Choose a support topic and enter a message or attach an image or video' });
  }
  if ((topic === 'ad' && !listingId) || (topic === 'general' && req.body.listing_id != null)) {
    await removeUploadedFile(req.file);
    return res.status(400).json({ error: 'Choose one of your ads for ad-related support, or start a general support conversation' });
  }
  let attachmentSaved = false;
  try {
    const admins = await query.all("SELECT id FROM users WHERE role = 'admin'");
    if (!admins.length) {
      await removeUploadedFile(req.file);
      return res.status(503).json({ error: 'There are no support administrators available right now.' });
    }

    let listingTitle = null;
    if (listingId) {
      const listing = await query.get(
        'SELECT id, user_id, title FROM listings WHERE id = ?',
        [listingId]
      );
      if (!listing) {
        await removeUploadedFile(req.file);
        return res.status(404).json({ error: 'The selected ad was not found' });
      }
      if (Number(listing.user_id) !== Number(req.user.id)) {
        await removeUploadedFile(req.file);
        return res.status(403).json({ error: 'You can only request support about your own ads' });
      }
      listingTitle = listing.title;
    }

    const created = await query.run(
      `INSERT INTO support_threads (user_id, listing_id, topic, admin_requested, status)
       VALUES (?, ?, ?, 1, 'waiting_admin')`,
      [req.user.id, listingId, topic]
    );
    const attachment = getAttachmentFields(req.file);
    const userMessage = await query.run(
      `INSERT INTO support_messages
        (thread_id, sender_type, sender_id, content, attachment_path,
         attachment_name, attachment_mime, user_read_at, admin_read_at)
       VALUES (?, 'user', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, NULL)`,
      [created.id, req.user.id, content, attachment.path, attachment.name, attachment.mime]
    );
    attachmentSaved = true;
    await notifyAdmins(
      { id: created.id, listing_id: listingId },
      'Support agent requested',
      listingTitle
        ? `A user requested help with "${listingTitle}". Open Support Inbox to review the conversation.`
        : 'A user requested general support. Open Support Inbox to review the conversation.',
      `support-request:${created.id}`,
      admins
    );
    const message = await query.get(
      `SELECT id, sender_type, content, attachment_path, attachment_name,
              attachment_mime, created_at
       FROM support_messages WHERE id = ?`,
      [userMessage.id]
    );

    return res.status(201).json({
      thread: { id: created.id, listing_id: listingId, topic, status: 'waiting_admin', admin_requested: 1 },
      messages: [formatMessage(message)],
    });
  } catch (err) {
    if (!attachmentSaved) await removeUploadedFile(req.file);
    console.error('Failed to start support conversation:', err);
    return res.status(err.status || 500).json({
      error: err.status ? err.message : 'Unable to start a support conversation right now',
    });
  }
});

router.get('/threads/:threadId/messages', async (req, res) => {
  const threadId = validId(req.params.threadId);
  if (!threadId) return res.status(400).json({ error: 'Invalid support conversation id' });

  try {
    const thread = await query.get(
      `SELECT t.id, t.user_id, t.listing_id, t.topic, t.status, t.admin_requested,
              l.title AS listing_title
       FROM support_threads t
       LEFT JOIN listings l ON l.id = t.listing_id
       WHERE t.id = ? AND t.user_id = ?`,
      [threadId, req.user.id]
    );
    if (!thread) return res.status(404).json({ error: 'Support conversation not found' });
    await query.run(
      `UPDATE support_messages SET user_read_at = CURRENT_TIMESTAMP
       WHERE thread_id = ? AND sender_type IN ('admin', 'assistant')
         AND user_read_at IS NULL`,
      [threadId]
    );
    const messages = await query.all(
      `SELECT id, sender_type, content, created_at,
              attachment_path, attachment_name, attachment_mime
       FROM support_messages WHERE thread_id = ?
       ORDER BY created_at ASC, id ASC`,
      [threadId]
    );
    await query.run(
      `UPDATE notifications SET read_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND support_thread_id = ?
         AND type = 'support_reply' AND read_at IS NULL`,
      [req.user.id, threadId]
    );
    return res.json({ thread, messages: messages.map(formatMessage) });
  } catch (err) {
    console.error('Failed to load support messages:', err);
    return res.status(500).json({ error: 'Unable to load this support conversation right now' });
  }
});

router.post('/threads/:threadId/messages', uploadSupportAttachment, async (req, res) => {
  const threadId = validId(req.params.threadId);
  const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
  if (!threadId || content.length > MAX_MESSAGE_LENGTH || (!content && !req.file)) {
    await removeUploadedFile(req.file);
    return res.status(400).json({ error: 'Enter a message or attach an image or video' });
  }

  let attachmentSaved = false;
  try {
    const thread = await query.get(
      `SELECT id, user_id, admin_requested
       FROM support_threads
       WHERE id = ? AND user_id = ?`,
      [threadId, req.user.id]
    );
    if (!thread) {
      await removeUploadedFile(req.file);
      return res.status(404).json({ error: 'Support conversation not found' });
    }
    if (!thread.admin_requested) {
      await removeUploadedFile(req.file);
      return res.status(409).json({ error: 'Contact a human support agent before sending a message' });
    }

    const attachment = getAttachmentFields(req.file);
    const saved = await query.run(
      `INSERT INTO support_messages
        (thread_id, sender_type, sender_id, content, attachment_path,
         attachment_name, attachment_mime, user_read_at, admin_read_at)
       VALUES (?, 'user', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, NULL)`,
      [threadId, req.user.id, content, attachment.path, attachment.name, attachment.mime]
    );
    attachmentSaved = true;
    await query.run('UPDATE support_threads SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [threadId]);
    const message = await query.get(
      `SELECT id, sender_type, content, attachment_path, attachment_name,
              attachment_mime, created_at
       FROM support_messages WHERE id = ?`,
      [saved.id]
    );
    return res.status(201).json({ message: formatMessage(message), awaitingAdmin: true });
  } catch (err) {
    if (!attachmentSaved) await removeUploadedFile(req.file);
    console.error('Failed to reply in support conversation:', err);
    return res.status(err.status || 500).json({
      error: err.status ? err.message : 'Unable to reply in this support conversation right now',
    });
  }
});

router.post('/threads/:threadId/request-agent', async (req, res) => {
  const threadId = validId(req.params.threadId);
  if (!threadId) return res.status(400).json({ error: 'Invalid support conversation id' });

  try {
    const thread = await query.get(
      `SELECT t.id, t.user_id, t.listing_id, t.admin_requested, l.title AS listing_title
       FROM support_threads t
       LEFT JOIN listings l ON l.id = t.listing_id
       WHERE t.id = ? AND t.user_id = ?`,
      [threadId, req.user.id]
    );
    if (!thread) return res.status(404).json({ error: 'Support conversation not found' });

    if (!thread.admin_requested) {
      await notifyAdmins(
        thread,
        'Support agent requested',
        thread.listing_title
          ? `A user requested help with "${thread.listing_title}". Open Support Inbox to review the full conversation.`
          : 'A user requested general support. Open Support Inbox to review the full conversation.',
        `support-request:${thread.id}`
      );
      await query.run(
        `UPDATE support_threads
         SET admin_requested = 1, status = 'waiting_admin', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [threadId]
      );
    }

    return res.json({ message: 'Your conversation has been sent to the support team' });
  } catch (err) {
    console.error('Failed to request a support agent:', err);
    return res.status(err.status || 500).json({
      error: err.status ? err.message : 'Unable to contact support right now',
    });
  }
});

async function requireAdmin(req, res, next) {
  try {
    const user = await query.get('SELECT role FROM users WHERE id = ?', [req.user.id]);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return next();
  } catch (err) {
    console.error('Failed to verify support administrator:', err);
    return res.status(500).json({ error: 'Unable to verify administrator access' });
  }
}

router.get('/admin/threads', requireAdmin, async (req, res) => {
  try {
    const threads = await query.all(
      `SELECT t.id, t.user_id, t.listing_id, t.topic, t.status, t.updated_at,
              u.full_name AS user_name, u.email AS user_email,
              l.title AS listing_title,
              (SELECT COALESCE(NULLIF(content, ''), CASE
                 WHEN attachment_mime LIKE 'video/%' THEN 'Video attachment'
                 WHEN attachment_mime LIKE 'image/%' THEN 'Image attachment'
                 ELSE ''
               END) FROM support_messages m
               WHERE m.thread_id = t.id
               ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM support_messages m
               WHERE m.thread_id = t.id
               ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_time,
              (SELECT COUNT(*) FROM support_messages m
               WHERE m.thread_id = t.id AND m.sender_type = 'user'
                 AND m.admin_read_at IS NULL) AS unread_count
       FROM support_threads t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN listings l ON l.id = t.listing_id
       WHERE t.admin_requested = 1
       ORDER BY t.updated_at DESC, t.id DESC`
    );

    await query.run(
      `UPDATE notifications SET read_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND type = 'support_request' AND read_at IS NULL`,
      [req.user.id]
    );
    return res.json({ threads });
  } catch (err) {
    console.error('Failed to load admin support inbox:', err);
    return res.status(500).json({ error: 'Unable to load the support inbox right now' });
  }
});

router.get('/admin/threads/:threadId/messages', requireAdmin, async (req, res) => {
  const threadId = validId(req.params.threadId);
  if (!threadId) return res.status(400).json({ error: 'Invalid support conversation id' });

  try {
    const thread = await query.get(
      `SELECT t.id, t.user_id, t.listing_id, t.topic, t.status,
              u.full_name AS user_name, u.email AS user_email,
              l.title AS listing_title
       FROM support_threads t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN listings l ON l.id = t.listing_id
       WHERE t.id = ? AND t.admin_requested = 1`,
      [threadId]
    );
    if (!thread) return res.status(404).json({ error: 'Escalated support conversation not found' });

    await query.run(
      `UPDATE support_messages SET admin_read_at = CURRENT_TIMESTAMP
       WHERE thread_id = ? AND sender_type = 'user' AND admin_read_at IS NULL`,
      [threadId]
    );
    const messages = await query.all(
      `SELECT id, sender_type, sender_id, content, created_at,
              attachment_path, attachment_name, attachment_mime
       FROM support_messages WHERE thread_id = ?
       ORDER BY created_at ASC, id ASC`,
      [threadId]
    );
    return res.json({ thread, messages: messages.map(formatMessage) });
  } catch (err) {
    console.error('Failed to load admin support conversation:', err);
    return res.status(500).json({ error: 'Unable to load this support conversation right now' });
  }
});

router.post('/admin/threads/:threadId/messages', requireAdmin, async (req, res) => {
  const threadId = validId(req.params.threadId);
  const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
  if (!threadId || !content || content.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: 'Enter a message of up to 4,000 characters' });
  }

  try {
    const thread = await query.get(
      `SELECT t.id, t.user_id, t.listing_id
       FROM support_threads t WHERE t.id = ? AND t.admin_requested = 1`,
      [threadId]
    );
    if (!thread) return res.status(404).json({ error: 'Escalated support conversation not found' });

    const inserted = await query.run(
      `INSERT INTO support_messages
        (thread_id, sender_type, sender_id, content, user_read_at, admin_read_at)
       VALUES (?, 'admin', ?, ?, NULL, CURRENT_TIMESTAMP)`,
      [threadId, req.user.id, content]
    );
    await query.run(
      `UPDATE support_threads SET status = 'with_admin', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [threadId]
    );
    await query.run(
      `INSERT INTO notifications
        (user_id, listing_id, support_thread_id, type, title, message, unique_key)
       VALUES (?, ?, ?, 'support_reply', 'Support replied to you', ?, ?)`,
      [
        thread.user_id,
        thread.listing_id,
        thread.id,
        content.length > 180 ? `${content.slice(0, 177)}...` : content,
        `support-reply:${thread.id}:${inserted.id}`,
      ]
    );
    const message = await query.get(
      `SELECT id, sender_type, sender_id, content, created_at
       FROM support_messages WHERE id = ?`,
      [inserted.id]
    );
    return res.status(201).json({ message });
  } catch (err) {
    console.error('Failed to send admin support reply:', err);
    return res.status(500).json({ error: 'Unable to send the support reply right now' });
  }
});

export default router;
