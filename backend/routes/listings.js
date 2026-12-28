import express from 'express';
import { randomUUID } from 'crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { query } from '../database.js';
import { categoryAliases, indianRegions } from '../taxonomy.js';
import { authenticateToken } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();
const DEFAULT_LISTING_IMAGE = '/placeholder-classified.svg';

// Ensure uploaded images have a predictable, durable path.
const uploadDir = path.resolve(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '';
    cb(null, `listing-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
  else cb(new Error('Only image files are allowed'), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
});

function normaliseListingImages(item) {
  let urls = [];
  if (Array.isArray(item.images_urls)) {
    urls = item.images_urls;
  } else if (typeof item.images_urls === 'string' && item.images_urls.trim()) {
    try {
      const parsed = JSON.parse(item.images_urls);
      urls = Array.isArray(parsed) ? parsed : [item.images_urls];
    } catch {
      urls = [item.images_urls];
    }
  }

  urls = urls.filter((url) => typeof url === 'string' && url.trim());
  item.images_urls = urls.length ? urls : [DEFAULT_LISTING_IMAGE];
  item.image_url = item.images_urls[0];
  return item;
}

function parseCategoryFields(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const result = JSON.parse(raw);
    return result && typeof result === 'object' && !Array.isArray(result) ? result : {};
  } catch {
    return {};
  }
}

function redactHiddenCommunityMobile(item) {
  if (item.parent_category_slug !== 'community' || Number(item.phone_visible) === 1) {
    return item;
  }

  const fields = parseCategoryFields(item.category_fields);
  delete fields.mobile;
  item.category_fields = fields;
  return item;
}

function hasValidCommunityProfile(fields) {
  const mobile = String(fields.mobile || '').trim();
  return Boolean(
    String(fields.provider_name || '').trim() &&
    /^(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}$/.test(mobile) &&
    String(fields.service_name || '').trim() &&
    String(fields.speciality || '').trim() &&
    String(fields.services_offered || '').trim()
  );
}

function hasValidSalaryRange(fields, minimum) {
  const maximum = fields.salary_max;
  return (
    maximum !== undefined &&
    maximum !== null &&
    String(maximum).trim() !== '' &&
    Number.isFinite(Number(maximum)) &&
    Number(maximum) >= minimum
  );
}

// GET /api/listings - Search/filter public listings, or fetch the signed-in user's own ads.
router.get(
  '/',
  (req, res, next) => (req.query.user_id ? authenticateToken(req, res, next) : next()),
  async (req, res) => {
    try {
      // Expire ads only when an expiry date exists.
      await query.run(
        "UPDATE listings SET status = 'expired' WHERE status = 'approved' AND expires_at IS NOT NULL AND expires_at < CURRENT_TIMESTAMP"
      );

      const {
        q, category, minPrice, maxPrice, location, user_id,
        make, yearMin, yearMax, mileageMax, bedrooms, bathrooms, propType, jobType,
        page: requestedPage, limit: requestedLimit,
      } = req.query;
      const paginationRequested = requestedPage !== undefined || requestedLimit !== undefined;
      const page = requestedPage === undefined ? 1 : Number(requestedPage);
      const limit = requestedLimit === undefined ? 24 : Number(requestedLimit);

      if (
        paginationRequested &&
        (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50)
      ) {
        return res.status(400).json({ error: 'Page must be positive and limit must be between 1 and 50' });
      }

      if (user_id) {
        const requestedUserId = Number(user_id);
        if (!Number.isInteger(requestedUserId) || requestedUserId < 1) {
          return res.status(400).json({ error: 'Invalid user id' });
        }
        if (requestedUserId !== Number(req.user.id) && req.user.role !== 'admin') {
          return res.status(403).json({ error: 'You can only view your own listings' });
        }
      }

      let sql = `
        SELECT l.*, c.name AS category_name, c.slug AS category_slug,
               COALESCE(parent.slug, c.slug) AS parent_category_slug,
               u.full_name AS seller_name
        FROM listings l
        JOIN categories c ON l.category_id = c.id
        LEFT JOIN categories parent ON parent.id = c.parent_id
        JOIN users u ON l.user_id = u.id
        WHERE 1 = 1
      `;
      const params = [];

      if (q && String(q).trim()) {
        const searchQuery = String(q).trim();
        const searchTerms = [...new Set(searchQuery.split(/\s+/).filter(Boolean))].slice(0, 8);
        sql += ` AND (${searchTerms.map(() => '(l.title LIKE ? OR l.description LIKE ? OR c.name LIKE ? OR l.category_fields LIKE ?)').join(' OR ')})`;
        for (const term of searchTerms) {
          const pattern = `%${term}%`;
          params.push(pattern, pattern, pattern, pattern);
        }
      }

      if (category) {
        const slug = String(category).trim().toLowerCase();
        const normalisedSlug = categoryAliases[slug] || slug;
        const selected = await query.get(
          'SELECT id FROM categories WHERE lower(slug) = ?',
          [normalisedSlug]
        );

        if (!selected) return res.json({ listings: [] });

        // CTE covers the parent and all nested sub-categories, not just one level.
        const tree = await query.all(
          `WITH RECURSIVE category_tree(id) AS (
             SELECT id FROM categories WHERE id = ?
             UNION ALL
             SELECT child.id FROM categories child
             JOIN category_tree parent ON child.parent_id = parent.id
           )
           SELECT id FROM category_tree`,
          [selected.id]
        );
        const categoryIds = tree.map((row) => row.id);
        if (!categoryIds.length) return res.json({ listings: [] });
        sql += ` AND l.category_id IN (${categoryIds.map(() => '?').join(',')})`;
        params.push(...categoryIds);
      }

      if (minPrice !== undefined && minPrice !== '') {
        const value = Number(minPrice);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ error: 'Minimum price must be a valid non-negative number' });
        }
        sql += ` AND l.price >= ?`;
        params.push(value);
      }

      if (maxPrice !== undefined && maxPrice !== '') {
        const value = Number(maxPrice);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ error: 'Maximum price must be a valid non-negative number' });
        }
        sql += ` AND l.price <= ?`;
        params.push(value);
      }

      if (location && String(location).trim()) {
        const requestedLocation = String(location).trim();
        sql += ` AND (lower(l.location_state) = lower(?) OR l.location LIKE ?)`;
        params.push(requestedLocation, `%${requestedLocation}%`);
      }

      if (user_id) {
        sql += ` AND l.user_id = ?`;
        params.push(Number(user_id));
      } else {
        sql += ` AND l.status = 'approved' AND (l.expires_at IS NULL OR l.expires_at > CURRENT_TIMESTAMP)`;
      }

      const hasSpecialtyFilters = Boolean(
        make || yearMin || yearMax || mileageMax || bedrooms || bathrooms || propType || jobType
      );
      const countSql = sql.replace(
        /^\s*SELECT[\s\S]*?FROM listings l/i,
        'SELECT COUNT(*) AS total FROM listings l'
      );
      const orderSql = q && String(q).trim()
        ? ` ORDER BY
             CASE
               WHEN lower(l.title) = lower(?) THEN 0
               WHEN lower(l.title) LIKE lower(?) THEN 1
               WHEN lower(l.description) LIKE lower(?) THEN 2
               WHEN lower(c.name) LIKE lower(?) THEN 3
               WHEN lower(l.category_fields) LIKE lower(?) THEN 4
               ELSE 4
             END,
             l.is_featured DESC,
             l.created_at DESC`
        : ' ORDER BY l.is_featured DESC, l.created_at DESC';
      const orderParams = q && String(q).trim()
        ? [
            String(q).trim(),
            `${String(q).trim()}%`,
            `%${String(q).trim()}%`,
            `%${String(q).trim()}%`,
            `%${String(q).trim()}%`,
          ]
        : [];

      let listings;
      let total;
      if (paginationRequested && !hasSpecialtyFilters) {
        const count = await query.get(countSql, params);
        total = Number(count?.total || 0);
        listings = await query.all(
          `${sql}${orderSql} LIMIT ? OFFSET ?`,
          [...params, ...orderParams, limit, (page - 1) * limit]
        );
      } else {
        listings = await query.all(`${sql}${orderSql}`, [...params, ...orderParams]);
      }

      if (hasSpecialtyFilters) {
        listings = listings.filter((item) => {
          const fields = parseCategoryFields(item.category_fields);
          if (make && String(fields.make || '').toLowerCase() !== String(make).toLowerCase()) return false;
          if (yearMin && Number(fields.year || 0) < Number(yearMin)) return false;
          if (yearMax && Number(fields.year || 0) > Number(yearMax)) return false;
          if (mileageMax && Number(fields.mileage || 0) > Number(mileageMax)) return false;
          if (bedrooms && Number(fields.bedrooms || 0) !== Number(bedrooms)) return false;
          if (bathrooms && Number(fields.bathrooms || 0) !== Number(bathrooms)) return false;
          if (propType && String(fields.type || '').toLowerCase() !== String(propType).toLowerCase()) return false;
          if (jobType && String(fields.job_type || '').toLowerCase() !== String(jobType).toLowerCase()) return false;
          return true;
        });
      }

      if (paginationRequested && hasSpecialtyFilters) {
        total = listings.length;
        listings = listings.slice((page - 1) * limit, page * limit);
      } else if (!paginationRequested) {
        total = listings.length;
      }

      listings = listings.map(normaliseListingImages);
      if (!user_id) listings = listings.map(redactHiddenCommunityMobile);
      return res.json({
        listings,
        total,
        page: paginationRequested ? page : 1,
        limit: paginationRequested ? limit : total,
        totalPages: paginationRequested ? Math.ceil(total / limit) : 1,
      });
    } catch (err) {
      console.error('Failed to retrieve listings:', err);
      return res.status(500).json({ error: 'Unable to load listings right now' });
    }
  }
);

router.post('/:id/contact', authenticateToken, async (req, res) => {
  const listingId = Number(req.params.id);
  const channel = req.body.channel;
  if (!Number.isInteger(listingId) || listingId < 1) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }
  if (channel !== 'call' && channel !== 'whatsapp') {
    return res.status(400).json({ error: 'Choose a valid contact method' });
  }

  try {
    const listing = await query.get(
      `SELECT l.id, l.user_id, l.title, l.phone_visible, l.category_fields,
              u.phone AS seller_phone,
              COALESCE(parent.slug, c.slug) AS parent_category_slug
       FROM listings l
       JOIN categories c ON c.id = l.category_id
       LEFT JOIN categories parent ON parent.id = c.parent_id
       JOIN users u ON u.id = l.user_id
       WHERE l.id = ? AND l.status = 'approved'
         AND l.phone_visible = 1
         AND (l.expires_at IS NULL OR l.expires_at > CURRENT_TIMESTAMP)`,
      [listingId]
    );
    if (!listing) return res.status(404).json({ error: 'Listing contact is unavailable' });
    if (Number(listing.user_id) === Number(req.user.id)) {
      return res.status(400).json({ error: 'You cannot contact yourself about your own listing' });
    }
    const listingFields = parseCategoryFields(listing.category_fields);
    const sellerPhone = listing.parent_category_slug === 'community'
      ? listingFields.mobile
      : listing.seller_phone;
    if (!String(sellerPhone || '').trim()) {
      return res.status(404).json({ error: 'Listing contact is unavailable' });
    }

    const buyer = await query.get(
      'SELECT full_name, phone FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!buyer) return res.status(401).json({ error: 'Buyer account not found' });

    const contactMethod = channel === 'call' ? 'call' : 'contact you on WhatsApp';
    const buyerPhone = String(buyer.phone || '').trim() || 'not provided';
    await query.run(
      `INSERT INTO notifications
        (user_id, listing_id, type, title, message, unique_key)
       VALUES (?, ?, 'listing_contact', ?, ?, ?)`,
      [
        listing.user_id,
        listing.id,
        channel === 'call' ? 'Buyer tried to call you' : 'Buyer tried to contact you on WhatsApp',
        `${buyer.full_name} (mobile: ${buyerPhone}) tried to ${contactMethod} about "${listing.title}".`,
        `listing-contact:${randomUUID()}`,
      ]
    );

    return res.status(201).json({ message: 'Seller notified' });
  } catch (err) {
    console.error('Failed to notify seller about listing contact:', err);
    return res.status(500).json({ error: 'Unable to notify the seller right now' });
  }
});

// GET /api/listings/:id - Get one listing and seller contact information.
router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  try {
    const listing = await query.get(
      `SELECT l.*, c.name AS category_name, c.slug AS category_slug,
              COALESCE(parent.slug, c.slug) AS parent_category_slug,
              u.full_name AS seller_name,
              CASE WHEN l.phone_visible = 1 THEN u.phone ELSE NULL END
                AS seller_phone,
              u.email AS seller_email,
              CASE
                WHEN l.phone_visible != 1 THEN NULL
                WHEN u.whatsapp_same_as_phone = 1 THEN u.phone
                ELSE u.whatsapp_phone
              END AS seller_whatsapp_phone
       FROM listings l
       JOIN categories c ON l.category_id = c.id
       LEFT JOIN categories parent ON parent.id = c.parent_id
       JOIN users u ON l.user_id = u.id
       WHERE l.id = ?`,
      [id]
    );

    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    normaliseListingImages(listing);
    redactHiddenCommunityMobile(listing);
    return res.json({ listing });
  } catch (err) {
    console.error('Failed to retrieve listing:', err);
    return res.status(500).json({ error: 'Unable to load this listing right now' });
  }
});

// POST /api/listings/:id/view - Record a real ad detail page visit.
router.post('/:id/view', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  try {
    const listing = await query.get(
      'SELECT id FROM listings WHERE id = ?',
      [id]
    );
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    await query.run(
      'UPDATE listings SET views = COALESCE(views, 0) + 1 WHERE id = ?',
      [id]
    );
    await query.run('INSERT INTO listing_views (listing_id) VALUES (?)', [id]);
    return res.json({ message: 'Ad view recorded' });
  } catch (err) {
    console.error('Failed to record listing view:', err);
    return res.status(500).json({ error: 'Unable to record this ad view right now' });
  }
});

// POST /api/listings - Create a listing.
router.post('/', authenticateToken, upload.array('images', 5), async (req, res) => {
  const {
    title, description, price, location, location_state, category_slug,
    phone_visible, category_fields, duration_days,
  } = req.body;
  const numericPrice = Number(price);
  const durationDays = Number(duration_days);

  if (
    !String(title || '').trim() ||
    !String(description || '').trim() ||
    price === undefined || price === '' ||
    !Number.isFinite(numericPrice) || numericPrice < 0 ||
    !String(location || '').trim() ||
    !indianRegions.includes(String(location_state || '').trim()) ||
    !String(category_slug || '').trim() ||
    durationDays !== 15
  ) {
    return res.status(400).json({
      error: 'Please provide a title, description, valid price, city/locality, state, category, and an available 15-day ad duration',
    });
  }

  try {
    const userDetails = await query.get(
      'SELECT role FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!userDetails) return res.status(404).json({ error: 'User not found' });
    if (userDetails.role === 'banned') {
      return res.status(403).json({ error: 'Your account has been suspended.' });
    }

    const rawSlug = String(category_slug).trim().toLowerCase();
    const slug = categoryAliases[rawSlug] || rawSlug;
    const categoryRow = await query.get(
      `SELECT category.id, category.slug,
              COALESCE(parent.slug, category.slug) AS parent_slug
       FROM categories category
       LEFT JOIN categories parent ON parent.id = category.parent_id
       WHERE lower(category.slug) = ? AND category.is_active = 1
         AND category.parent_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM categories child
           WHERE child.parent_id = category.id AND child.is_active = 1
         )`,
      [slug]
    );
    if (!categoryRow) {
      return res.status(400).json({ error: 'Invalid category. Please choose a category from the list.' });
    }

    if (categoryRow.parent_slug !== 'jobs' && !req.files?.length) {
      return res.status(400).json({ error: 'Please upload at least one photo for your ad.' });
    }

    const images = req.files.map((file) => `/uploads/${file.filename}`);

    let categoryFields = {};
    if (category_fields) {
      try {
        const parsed = typeof category_fields === 'string' ? JSON.parse(category_fields) : category_fields;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return res.status(400).json({ error: 'Invalid category specifications' });
        }
        categoryFields = parsed;
      } catch {
        return res.status(400).json({ error: 'Invalid category specifications JSON' });
      }
    }

    if (categoryRow.parent_slug === 'jobs' && !hasValidSalaryRange(categoryFields, numericPrice)) {
      return res.status(400).json({ error: 'Please provide a valid salary range.' });
    }

    if (categoryRow.parent_slug === 'community' && !hasValidCommunityProfile(categoryFields)) {
      return res.status(400).json({
        error: 'Community ads require a provider name, valid mobile number, work, speciality, and services offered.',
      });
    }

    const categoryFieldsJson = JSON.stringify(categoryFields);
    const phoneIsVisible = phone_visible === 'true' || phone_visible === '1' ? 1 : 0;
    
    const status = 'pending';

    const result = await query.run(
      `INSERT INTO listings
        (user_id, category_id, title, description, price, location, location_state, images_urls,
         phone_visible, status, expires_at, duration_days, category_fields)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
         CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP + (? * INTERVAL '1 day') ELSE NULL END,
         ?, ?)`,
      [
        req.user.id,
        categoryRow.id,
        String(title).trim(),
        String(description).trim(),
        numericPrice,
        String(location).trim(),
        String(location_state).trim(),
        JSON.stringify(images),
        phoneIsVisible,
        status,
        status,
        durationDays,
        durationDays,
        categoryFieldsJson,
      ]
    );
    const listingId = result.id;

    await query.run(
      `INSERT OR IGNORE INTO notifications
        (user_id, listing_id, type, title, message, unique_key)
       VALUES (?, ?, 'listing_submitted', ?, ?, ?)`,
      [
        req.user.id,
        listingId,
        status === 'approved' ? 'Your ad is live' : 'Your ad was submitted',
        status === 'approved'
          ? `"${String(title).trim()}" is now live and will run for ${durationDays} days.`
          : `"${String(title).trim()}" is awaiting review. Its ${durationDays}-day duration starts after approval.`,
        `listing-created:${listingId}`,
      ]
    );

    return res.status(201).json({
      message: status === 'approved'
        ? 'Your ad is live and visible in its category.'
        : 'Your ad was submitted successfully and is awaiting administrator approval.',
      listingId,
      status,
    });
  } catch (err) {
    console.error('Failed to create listing:', err);
    return res.status(500).json({ error: 'Unable to publish this ad right now' });
  }
});

// PUT /api/listings/:id - Update one of the current user's listings.
router.put(
  '/:id',
  authenticateToken,
  async (req, res, next) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid listing id' });
    }

    try {
      const listing = await query.get(
        'SELECT id, user_id, images_urls, status, rejection_reason FROM listings WHERE id = ?',
        [id]
      );
      if (!listing) return res.status(404).json({ error: 'Listing not found' });
      if (Number(listing.user_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'You can only edit your own listing' });
      }

      req.listing = listing;
      return next();
    } catch (err) {
      console.error('Failed to authorize listing update:', err);
      return res.status(500).json({ error: 'Unable to update this ad right now' });
    }
  },
  upload.array('images', 5),
  async (req, res) => {
    const {
      title, description, price, location, location_state, category_slug,
      phone_visible, category_fields,
    } = req.body;
    const numericPrice = Number(price);

    if (
      !String(title || '').trim() ||
      !String(description || '').trim() ||
      price === undefined || price === '' ||
      !Number.isFinite(numericPrice) || numericPrice < 0 ||
      !String(location || '').trim() ||
      !indianRegions.includes(String(location_state || '').trim()) ||
      !String(category_slug || '').trim()
    ) {
      return res.status(400).json({
        error: 'Please provide a title, description, valid price, city/locality, state, and category',
      });
    }

    let categoryFields = {};
    if (category_fields) {
      try {
        const parsed = typeof category_fields === 'string' ? JSON.parse(category_fields) : category_fields;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return res.status(400).json({ error: 'Invalid category specifications' });
        }
        categoryFields = parsed;
      } catch {
        return res.status(400).json({ error: 'Invalid category specifications JSON' });
      }
    }

    try {
      const rawSlug = String(category_slug).trim().toLowerCase();
      const slug = categoryAliases[rawSlug] || rawSlug;
      const categoryRow = await query.get(
        `SELECT category.id,
                COALESCE(parent.slug, category.slug) AS parent_slug
         FROM categories category
         LEFT JOIN categories parent ON parent.id = category.parent_id
         WHERE lower(category.slug) = ? AND category.is_active = 1
           AND category.parent_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM categories child
             WHERE child.parent_id = category.id AND child.is_active = 1
           )`,
        [slug]
      );
      if (!categoryRow) {
        return res.status(400).json({ error: 'Invalid category. Please choose a category from the list.' });
      }

      if (categoryRow.parent_slug === 'jobs' && !hasValidSalaryRange(categoryFields, numericPrice)) {
        return res.status(400).json({ error: 'Please provide a valid salary range.' });
      }

      if (categoryRow.parent_slug === 'community' && !hasValidCommunityProfile(categoryFields)) {
        return res.status(400).json({
          error: 'Community ads require a provider name, valid mobile number, work, speciality, and services offered.',
        });
      }

      const categoryFieldsJson = JSON.stringify(categoryFields);

      let images = [];
      if (Array.isArray(req.listing.images_urls)) {
        images = req.listing.images_urls;
      } else if (typeof req.listing.images_urls === 'string') {
        try {
          const parsed = JSON.parse(req.listing.images_urls);
          images = Array.isArray(parsed) ? parsed : [req.listing.images_urls];
        } catch {
          images = [req.listing.images_urls];
        }
      }
      images = images.filter((url) => typeof url === 'string' && url.trim());
      const uploadedImages = (req.files || []).map((file) => `/uploads/${file.filename}`);
      if (uploadedImages.length) images = uploadedImages;
      if (!images.length) images = [DEFAULT_LISTING_IMAGE];

      const phoneIsVisible = phone_visible === 'true' || phone_visible === '1' ? 1 : 0;
      const nextStatus = req.listing.status === 'rejected' ? 'pending' : req.listing.status;
      const rejectionReason = req.listing.status === 'rejected'
        ? null
        : req.listing.rejection_reason;

      await query.run(
        `UPDATE listings
         SET category_id = ?, title = ?, description = ?, price = ?, location = ?,
             location_state = ?, images_urls = ?, phone_visible = ?, category_fields = ?,
             status = ?, rejection_reason = ?
         WHERE id = ?`,
        [
          categoryRow.id,
          String(title).trim(),
          String(description).trim(),
          numericPrice,
          String(location).trim(),
          String(location_state).trim(),
          JSON.stringify(images),
          phoneIsVisible,
          categoryFieldsJson,
          nextStatus,
          rejectionReason,
          req.listing.id,
        ]
      );

      return res.json({
        message: nextStatus === 'pending' && req.listing.status === 'rejected'
          ? 'Your ad was updated and submitted for review.'
          : 'Your ad was updated successfully.',
        status: nextStatus,
      });
    } catch (err) {
      console.error('Failed to update listing:', err);
      return res.status(500).json({ error: 'Unable to update this ad right now' });
    }
  }
);

// POST /api/listings/:id/renew - Renew an expired listing during its 7-day grace period.
router.post('/:id/renew', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  try {
    const listing = await query.get(
      'SELECT id, user_id, title FROM listings WHERE id = ?',
      [id]
    );
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (Number(listing.user_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'You can only renew your own listing' });
    }

    const result = await query.run(
      `UPDATE listings
       SET status = 'approved', duration_days = 15,
           expires_at = CURRENT_TIMESTAMP + INTERVAL '15 days',
           renewed_at = CURRENT_TIMESTAMP,
           rejection_reason = NULL
       WHERE id = ? AND status = 'expired'
         AND COALESCE(expires_at, created_at + (COALESCE(duration_days, 15) * INTERVAL '1 day'))
             > CURRENT_TIMESTAMP - INTERVAL '7 days'`,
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
       VALUES (?, ?, 'listing_renewed', 'Your ad has been renewed', ?, ?)`,
      [
        listing.user_id,
        listing.id,
        `"${listing.title}" is live again for 15 days.`,
        `listing-renewed:${listing.id}:${Date.now()}`,
      ]
    );

    const renewedListing = await query.get(
      'SELECT expires_at, renewed_at FROM listings WHERE id = ?',
      [id]
    );
    return res.json({
      message: 'Your ad has been renewed for 15 days.',
      expiresAt: renewedListing.expires_at,
      renewedAt: renewedListing.renewed_at,
    });
  } catch (err) {
    console.error('Failed to renew listing:', err);
    return res.status(500).json({ error: 'Unable to renew this ad right now' });
  }
});

// DELETE /api/listings/:id - Delete one of the current user's listings.
router.delete('/:id', authenticateToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  try {
    const listing = await query.get('SELECT user_id FROM listings WHERE id = ?', [id]);
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (Number(listing.user_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'You can only delete your own listing' });
    }

    await query.run('DELETE FROM messages WHERE listing_id = ?', [id]);
    await query.run('DELETE FROM listings WHERE id = ?', [id]);
    return res.json({ message: 'Listing deleted successfully' });
  } catch (err) {
    console.error('Failed to delete listing:', err);
    return res.status(500).json({ error: 'Unable to delete this listing right now' });
  }
});

export default router;