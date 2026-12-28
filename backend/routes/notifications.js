import express from 'express';
import { query } from '../database.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

async function addNotification(userId, listingId, type, title, message, uniqueKey) {
  await query.run(
    `INSERT OR IGNORE INTO notifications
      (user_id, listing_id, type, title, message, unique_key)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, listingId, type, title, message, uniqueKey]
  );
}

router.get('/unread-count', async (req, res) => {
  try {
    const result = await query.get(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );
    return res.json({ count: Number(result.count) });
  } catch (err) {
    console.error('Failed to retrieve notification count:', err);
    return res.status(500).json({ error: 'Unable to load notification count right now' });
  }
});

router.get('/', async (req, res) => {
  try {
    const expiredListings = await query.all(
      `SELECT id, user_id, title
       FROM listings
       WHERE user_id = ? AND expires_at IS NOT NULL
         AND expires_at <= CURRENT_TIMESTAMP AND status IN ('approved', 'expired')`,
      [req.user.id]
    );

    await query.run(
      `UPDATE listings
       SET status = 'expired'
       WHERE user_id = ? AND status = 'approved'
         AND expires_at IS NOT NULL AND expires_at <= CURRENT_TIMESTAMP`,
      [req.user.id]
    );

    for (const listing of expiredListings) {
      await addNotification(
        req.user.id,
        listing.id,
        'listing_expired',
        'Your ad has expired',
        `"${listing.title}" has expired. Visit My Ads to review your listing.`,
        `listing-expired:${listing.id}`
      );
    }

    const expiringListings = await query.all(
      `SELECT id, title, expires_at,
              CEIL(EXTRACT(EPOCH FROM (expires_at - CURRENT_TIMESTAMP)) / 86400.0)::INTEGER AS days_left
       FROM listings
       WHERE user_id = ? AND status = 'approved'
         AND expires_at > CURRENT_TIMESTAMP
         AND expires_at <= CURRENT_TIMESTAMP + INTERVAL '7 days'`,
      [req.user.id]
    );

    for (const listing of expiringListings) {
      const daysLeft = Math.max(1, Number(listing.days_left));
      const level = daysLeft <= 1 ? 1 : daysLeft <= 3 ? 3 : 7;
      await addNotification(
        req.user.id,
        listing.id,
        'listing_expiring',
        'Your ad is expiring soon',
        `"${listing.title}" expires in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}.`,
        `listing-expiring:${listing.id}:${level}`
      );
    }

    const performance = await query.all(
      `SELECT l.id AS listing_id, l.title, l.status, l.expires_at,
              COALESCE(l.views, 0) AS total_views,
              SUM(CASE WHEN v.viewed_at >= CURRENT_TIMESTAMP - INTERVAL '1 day' THEN 1 ELSE 0 END) AS views_24h,
              SUM(CASE WHEN v.viewed_at >= CURRENT_TIMESTAMP - INTERVAL '7 days' THEN 1 ELSE 0 END) AS views_7d,
              SUM(CASE WHEN v.viewed_at >= CURRENT_TIMESTAMP - INTERVAL '30 days' THEN 1 ELSE 0 END) AS views_30d
       FROM listings l
       LEFT JOIN listing_views v ON v.listing_id = l.id
       WHERE l.user_id = ?
       GROUP BY l.id
       ORDER BY l.created_at DESC`,
      [req.user.id]
    );

    for (const listing of performance) {
      if (Number(listing.views_7d) > 0) {
        await addNotification(
          req.user.id,
          listing.listing_id,
          'listing_views',
          'Your ad is getting views',
          `"${listing.title}" received ${listing.views_7d} views in the last 7 days.`,
          `listing-views:${listing.listing_id}:${new Date().toISOString().slice(0, 10)}`
        );
      }
    }

    const notifications = await query.all(
      `SELECT id, listing_id, support_thread_id, type, title, message, created_at, read_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [req.user.id]
    );
    const unread = await query.get(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );

    return res.json({
      notifications,
      unreadCount: Number(unread.count),
      performance: performance.map((listing) => ({
        ...listing,
        total_views: Number(listing.total_views) || 0,
        views_24h: Number(listing.views_24h) || 0,
        views_7d: Number(listing.views_7d) || 0,
        views_30d: Number(listing.views_30d) || 0,
      })),
    });
  } catch (err) {
    console.error('Failed to retrieve notifications:', err);
    return res.status(500).json({ error: 'Unable to load your notifications right now' });
  }
});

router.patch('/read-all', async (req, res) => {
  try {
    await query.run(
      'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );
    return res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    console.error('Failed to mark notifications as read:', err);
    return res.status(500).json({ error: 'Unable to update notifications right now' });
  }
});

router.patch('/:id/read', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid notification id' });
  }

  try {
    const result = await query.run(
      'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND read_at IS NULL',
      [id, req.user.id]
    );
    if (!result.changes) {
      const notification = await query.get(
        'SELECT id FROM notifications WHERE id = ? AND user_id = ?',
        [id, req.user.id]
      );
      if (!notification) return res.status(404).json({ error: 'Notification not found' });
    }
    return res.json({ message: 'Notification marked as read' });
  } catch (err) {
    console.error('Failed to mark notification as read:', err);
    return res.status(500).json({ error: 'Unable to update this notification right now' });
  }
});

export default router;
