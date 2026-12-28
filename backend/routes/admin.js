// Path: backend/routes/admin.js
import express from 'express';
import { query } from '../database.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Middleware to verify admin role
async function requireAdmin(req, res, next) {
  try {
    const user = await query.get('SELECT role FROM users WHERE id = ?', [req.user.id]);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: Admin role required' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Server error during authorization' });
  }
}

// All admin routes require token authentication and admin check
router.use(authenticateToken);
router.use(requireAdmin);

function mapAdminListing(item) {
  let images = [];
  if (Array.isArray(item.images_urls)) {
    images = item.images_urls;
  } else if (typeof item.images_urls === 'string' && item.images_urls.trim()) {
    try {
      const parsed = JSON.parse(item.images_urls);
      images = Array.isArray(parsed) ? parsed : [item.images_urls];
    } catch {
      images = [item.images_urls];
    }
  }
  item.images_urls = images;
  item.image_url = images[0] || '/placeholder-classified.svg';
  return item;
}

// GET /api/admin/listings/pending - List all pending listings
router.get('/listings/pending', async (req, res) => {
  try {
    const listings = await query.all(
      `SELECT l.*, c.name AS category_name, c.slug AS category_slug,
              u.id AS seller_id, u.full_name AS seller_name, u.email AS seller_email,
              u.phone AS seller_phone, u.whatsapp_phone AS seller_whatsapp_phone,
              u.whatsapp_same_as_phone AS seller_whatsapp_same_as_phone,
              u.created_at AS seller_created_at
       FROM listings l
       JOIN categories c ON l.category_id = c.id
       JOIN users u ON l.user_id = u.id
       WHERE l.status = 'pending'
       ORDER BY l.created_at DESC`
    );

    res.json({ listings: listings.map(mapAdminListing) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/listings/expired - List all expired listings
router.get('/listings/expired', async (req, res) => {
  try {
    const listings = await query.all(
      `SELECT l.*, c.name AS category_name, c.slug AS category_slug,
              u.id AS seller_id, u.full_name AS seller_name, u.email AS seller_email,
              u.phone AS seller_phone, u.whatsapp_phone AS seller_whatsapp_phone,
              u.whatsapp_same_as_phone AS seller_whatsapp_same_as_phone,
              u.created_at AS seller_created_at
       FROM listings l
       JOIN categories c ON l.category_id = c.id
       JOIN users u ON l.user_id = u.id
       WHERE l.status = 'expired'
       ORDER BY l.expires_at DESC`
    );

    res.json({ listings: listings.map(mapAdminListing) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/listings/all - Get all listings for history
router.get('/listings/all', async (req, res) => {
  try {
    const listings = await query.all(
      `SELECT l.*, c.name AS category_name, c.slug AS category_slug,
              u.id AS seller_id, u.full_name AS seller_name, u.email AS seller_email,
              u.phone AS seller_phone, u.whatsapp_phone AS seller_whatsapp_phone,
              u.whatsapp_same_as_phone AS seller_whatsapp_same_as_phone,
              u.created_at AS seller_created_at
       FROM listings l
       JOIN categories c ON l.category_id = c.id
       JOIN users u ON l.user_id = u.id
       ORDER BY l.created_at DESC`
    );

    res.json({ listings: listings.map(mapAdminListing) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/listings/active - List all currently active listings.
router.get('/listings/active', async (_req, res) => {
  try {
    const listings = await query.all(
      `SELECT l.*, c.name AS category_name, c.slug AS category_slug,
              u.id AS seller_id, u.full_name AS seller_name, u.email AS seller_email,
              u.phone AS seller_phone, u.whatsapp_phone AS seller_whatsapp_phone,
              u.whatsapp_same_as_phone AS seller_whatsapp_same_as_phone,
              u.created_at AS seller_created_at
       FROM listings l
       JOIN categories c ON l.category_id = c.id
       JOIN users u ON l.user_id = u.id
       WHERE l.status = 'approved'
         AND (l.expires_at IS NULL OR l.expires_at > CURRENT_TIMESTAMP)
       ORDER BY l.created_at DESC`
    );
    res.json({ listings: listings.map(mapAdminListing) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PATCH /api/admin/listings/:id/approve - Approve or Repost a listing
router.patch('/listings/:id/approve', async (req, res) => {
  const { id } = req.params;
  try {
    const listing = await query.get('SELECT id, user_id, title, status FROM listings WHERE id = ?', [id]);
    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const wasExpired = listing.status === 'expired';
    const result = await query.run(
      `UPDATE listings 
       SET status = 'approved',
           duration_days = 15,
           expires_at = CURRENT_TIMESTAMP + INTERVAL '15 days',
           renewed_at = CASE WHEN status = 'expired' THEN CURRENT_TIMESTAMP ELSE renewed_at END,
           rejection_reason = NULL
       WHERE id = ? AND status <> 'deleting'
         AND (
           status <> 'expired'
           OR COALESCE(expires_at, created_at + (COALESCE(duration_days, 15) * INTERVAL '1 day'))
             > CURRENT_TIMESTAMP - INTERVAL '7 days'
         )`,
      [id]
    );
    if (!result.changes) {
      return res.status(409).json({
        error: 'This ad can no longer be renewed. It may have been deleted after the 7-day renewal period.',
      });
    }

    await query.run(
      `INSERT OR IGNORE INTO notifications
        (user_id, listing_id, type, title, message, unique_key)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        listing.user_id,
        listing.id,
        wasExpired ? 'listing_renewed' : 'listing_approved',
        wasExpired ? 'Your ad has been renewed' : 'Your ad is approved',
        wasExpired
          ? `"${listing.title}" is live again for 15 days.`
          : `"${listing.title}" is now live for 15 days.`,
        `${wasExpired ? 'listing-renewed' : 'listing-approved'}:${listing.id}:${Date.now()}`,
      ]
    );

    res.json({
      message: wasExpired
        ? 'Listing renewed and is now live'
        : 'Listing approved and is now live',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PATCH /api/admin/listings/:id/reject - Reject a listing with reason
router.patch('/listings/:id/reject', async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  if (!reason) {
    return res.status(400).json({ error: 'Rejection reason is required' });
  }

  try {
    const listing = await query.get('SELECT id, user_id, title FROM listings WHERE id = ?', [id]);
    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    await query.run(
      `UPDATE listings 
       SET status = 'rejected', rejection_reason = ? 
       WHERE id = ?`,
      [reason, id]
    );
    await query.run(
      `INSERT OR IGNORE INTO notifications
        (user_id, listing_id, type, title, message, unique_key)
       VALUES (?, ?, 'listing_rejected', 'Your ad needs changes', ?, ?)`,
      [
        listing.user_id,
        listing.id,
        `"${listing.title}" was not approved. ${String(reason).trim()}`,
        `listing-rejected:${listing.id}:${Date.now()}`,
      ]
    );

    res.json({ message: 'Listing rejected successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/users - Get all users registry
router.get('/users', async (req, res) => {
  try {
    const users = await query.all(
      `SELECT id, email, full_name, phone, role,
              subscription_end_date, created_at
       FROM users
       ORDER BY created_at DESC`
    );
    res.json({ users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PATCH /api/admin/users/:id/toggle-ban - Toggle user ban status
router.patch('/users/:id/toggle-ban', async (req, res) => {
  const { id } = req.params;
  try {
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: 'You cannot ban or suspend your own admin account.' });
    }

    const user = await query.get('SELECT role FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const newRole = user.role === 'banned' ? 'user' : 'banned';
    await query.run('UPDATE users SET role = ? WHERE id = ?', [newRole, id]);

    res.json({ message: `User status updated to ${newRole}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/listings/:id/takedown - Emergency takedown / deletion
router.delete('/listings/:id/takedown', async (req, res) => {
  const { id } = req.params;
  try {
    const listing = await query.get('SELECT id FROM listings WHERE id = ?', [id]);
    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    await query.run('DELETE FROM messages WHERE listing_id = ?', [id]);
    await query.run('DELETE FROM listings WHERE id = ?', [id]);
    res.json({ message: 'Listing removed successfully by admin' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/chats - Get all buyer-seller conversations
router.get('/chats', async (req, res) => {
  try {
    const chats = await query.all(`
      SELECT
        m.listing_id,
        l.title AS listing_title,
        l.user_id AS seller_id,
        seller.full_name AS seller_name,
        CASE WHEN m.sender_id = l.user_id THEN m.receiver_id ELSE m.sender_id END AS buyer_id,
        buyer.full_name AS buyer_name,
        MAX(m.created_at) AS last_message_time
      FROM messages m
      JOIN listings l ON m.listing_id = l.id
      JOIN users seller ON l.user_id = seller.id
      JOIN users buyer ON buyer.id = CASE WHEN m.sender_id = l.user_id THEN m.receiver_id ELSE m.sender_id END
      GROUP BY m.listing_id, l.user_id, buyer_id
      ORDER BY last_message_time DESC
    `);

    const detailedChats = await Promise.all(chats.map(async (chat) => {
      const lastMsg = await query.get(
        `SELECT content FROM messages
         WHERE listing_id = ?
           AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
         ORDER BY created_at DESC, id DESC LIMIT 1`,
        [chat.listing_id, chat.buyer_id, chat.seller_id, chat.seller_id, chat.buyer_id]
      );
      return { ...chat, last_message: lastMsg ? lastMsg.content : '' };
    }));

    res.json({ chats: detailedChats });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/admin/chats/:listingId/:buyerId - Get messages for a specific conversation
router.get('/chats/:listingId/:buyerId', async (req, res) => {
  const { listingId, buyerId } = req.params;
  try {
    const listing = await query.get('SELECT user_id FROM listings WHERE id = ?', [listingId]);
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    const sellerId = listing.user_id;

    const messages = await query.all(
      `SELECT m.*, u.full_name AS sender_name
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.listing_id = ?
         AND ((m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?))
       ORDER BY m.created_at ASC, m.id ASC`,
      [listingId, buyerId, sellerId, sellerId, buyerId]
    );
    res.json({ messages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;