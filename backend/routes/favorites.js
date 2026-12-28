import express from 'express';
import { query } from '../database.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticateToken);

router.use(async (req, res, next) => {
  try {
    const user = await query.get(
      'SELECT id, role FROM users WHERE id = ?',
      [req.user.id]
    );

    if (!user) {
      return res.status(401).json({
        error: 'Please sign in again.',
      });
    }

    if (user.role === 'banned') {
      return res.status(403).json({
        error: 'Your account has been suspended.',
      });
    }

    next();
  } catch (error) {
    next(error);
  }
});

const savedAdsSql = `
  SELECT
    f.listing_id AS favorite_listing_id,
    f.saved_at,
    l.*,
    c.name AS category_name,
    c.slug AS category_slug,
    COALESCE(parent.slug, c.slug) AS parent_category_slug,
    u.full_name AS seller_name,
    CASE
      WHEN l.id IS NOT NULL
        AND l.status = 'approved'
        AND (
          l.expires_at IS NULL
          OR l.expires_at > CURRENT_TIMESTAMP
        )
      THEN 1
      ELSE 0
    END AS available
  FROM favorites f
  LEFT JOIN listings l ON l.id = f.listing_id
  LEFT JOIN categories c ON c.id = l.category_id
  LEFT JOIN categories parent ON parent.id = c.parent_id
  LEFT JOIN users u ON u.id = l.user_id
  WHERE f.user_id = ?
`;

function serializeFavorite(row) {
  if (!row.available) {
    return {
      id: row.favorite_listing_id,
      title: 'This ad is no longer available',
      available: false,
      saved_at: row.saved_at,
    };
  }

  const { favorite_listing_id, ...listing } = row;

  let images = [];

  if (Array.isArray(listing.images_urls)) {
    images = listing.images_urls;
  } else if (typeof listing.images_urls === 'string') {
    try {
      const parsed = JSON.parse(listing.images_urls);

      images = Array.isArray(parsed)
        ? parsed
        : [listing.images_urls];
    } catch {
      images = [listing.images_urls];
    }
  }

  images = images.filter(
    (url) => typeof url === 'string' && url.trim()
  );

  if (!images.length) {
    images = ['/placeholder-classified.svg'];
  }

  return {
    ...listing,
    id: favorite_listing_id,
    available: true,
    images_urls: images,
    image_url: images[0],
  };
}

router.get('/', async (req, res, next) => {
  try {
    const rows = await query.all(
      `${savedAdsSql}
       ORDER BY f.saved_at DESC, f.listing_id DESC`,
      [req.user.id]
    );

    return res.json({
      favorites: rows.map(serializeFavorite),
    });
  } catch (error) {
    next(error);
  }
});

router.param('listingId', (req, res, next, raw) => {
  if (
    !/^[1-9][0-9]*$/.test(raw) ||
    !Number.isSafeInteger(Number(raw))
  ) {
    return res.status(400).json({
      error: 'Invalid ad id.',
    });
  }

  req.listingId = Number(raw);

  next();
});

router.put('/:listingId', async (req, res, next) => {
  try {
    const listing = await query.get(
      `SELECT id
       FROM listings
       WHERE id = ?
         AND status = 'approved'
         AND (
           expires_at IS NULL
           OR expires_at > CURRENT_TIMESTAMP
         )`,
      [req.listingId]
    );

    if (!listing) {
      return res.status(404).json({
        error: 'This ad is no longer available to save.',
      });
    }

    await query.run(
      `INSERT OR IGNORE INTO favorites
         (user_id, listing_id)
       VALUES (?, ?)`,
      [req.user.id, req.listingId]
    );

    const row = await query.get(
      `${savedAdsSql} AND f.listing_id = ?`,
      [req.user.id, req.listingId]
    );

    return res.json({
      favorite: serializeFavorite(row),
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/:listingId', async (req, res, next) => {
  try {
    await query.run(
      `DELETE FROM favorites
       WHERE user_id = ? AND listing_id = ?`,
      [req.user.id, req.listingId]
    );

    return res.json({
      removed: true,
      listingId: req.listingId,
    });
  } catch (error) {
    next(error);
  }
});

export default router;