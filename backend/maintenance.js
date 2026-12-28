import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query } from './database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, 'uploads');
let maintenanceRunning = false;

function getListingImages(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [value];
  } catch {
    return [value];
  }
}

async function removeListingImages(value) {
  for (const image of getListingImages(value)) {
    if (typeof image !== 'string' || !image.startsWith('/uploads/')) continue;
    const filename = path.basename(image);
    const imagePath = path.resolve(uploadDir, filename);
    if (path.dirname(imagePath) !== uploadDir) continue;

    try {
      await fs.unlink(imagePath);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error(`[Maintenance] Could not remove listing image ${filename}:`, error);
      }
    }
  }
}

async function permanentlyDeleteListing(listing) {
  await query.run('DELETE FROM favorites WHERE listing_id = ?', [listing.id]);
  await query.run('DELETE FROM listing_views WHERE listing_id = ?', [listing.id]);
  await query.run('DELETE FROM messages WHERE listing_id = ?', [listing.id]);
  await query.run('UPDATE support_threads SET listing_id = NULL WHERE listing_id = ?', [listing.id]);
  await query.run('UPDATE notifications SET listing_id = NULL WHERE listing_id = ?', [listing.id]);
  await query.run(
    `INSERT OR IGNORE INTO notifications
      (user_id, type, title, message, unique_key)
     VALUES (?, 'listing_deleted', 'Your expired ad was deleted', ?, ?)`,
    [
      listing.user_id,
      `"${listing.title}" was permanently deleted because it was not renewed within 7 days of expiry.`,
      `listing-deleted:${listing.id}`,
    ]
  );
  const result = await query.run(
    "DELETE FROM listings WHERE id = ? AND status = 'deleting'",
    [listing.id]
  );
  if (!result.changes) return;
  await removeListingImages(listing.images_urls);
}

export async function runMaintenance() {
  if (maintenanceRunning) return;
  maintenanceRunning = true;

  try {
    const expirationExpression =
      "COALESCE(expires_at, created_at + (COALESCE(duration_days, 15) * INTERVAL '1 day'))";

    const newlyExpired = await query.all(
      `SELECT id, user_id, title
       FROM listings
       WHERE status = 'approved' AND ${expirationExpression} <= CURRENT_TIMESTAMP`
    );

    for (const listing of newlyExpired) {
      const result = await query.run(
        `UPDATE listings SET status = 'expired'
         WHERE id = ? AND status = 'approved'`,
        [listing.id]
      );
      if (!result.changes) continue;

      await query.run(
        `INSERT OR IGNORE INTO notifications
          (user_id, listing_id, type, title, message, unique_key)
         VALUES (?, ?, 'listing_expired', 'Your ad has expired', ?, ?)`,
        [
          listing.user_id,
          listing.id,
          `"${listing.title}" has expired. Renew it within 7 days to keep your ad.`,
          `listing-expired:${listing.id}`,
        ]
      );
    }

    if (newlyExpired.length > 0) {
      console.log(`[Maintenance] Marked ${newlyExpired.length} ads as expired.`);
    }

    const adsToWarn = await query.all(
      `SELECT id, user_id, title
       FROM listings
       WHERE status = 'expired'
         AND ${expirationExpression} <= CURRENT_TIMESTAMP - INTERVAL '6 days'
         AND ${expirationExpression} > CURRENT_TIMESTAMP - INTERVAL '7 days'`
    );

    for (const ad of adsToWarn) {
      await query.run(
        `INSERT OR IGNORE INTO notifications
          (user_id, listing_id, type, title, message, unique_key)
         VALUES (?, ?, 'listing_deletion_warning', 'Your ad will be deleted tomorrow', ?, ?)`,
        [
          ad.user_id,
          ad.id,
          `"${ad.title}" will be permanently deleted tomorrow. Please renew it now if you want to keep it live.`,
          `listing-deletion-warning:${ad.id}`,
        ]
      );
    }

    if (adsToWarn.length > 0) {
      console.log(`[Maintenance] Sent ${adsToWarn.length} deletion warning notifications.`);
    }

    const adsToDelete = await query.all(
      `SELECT id, user_id, title, images_urls
       FROM listings
       WHERE status IN ('expired', 'deleting')
         AND ${expirationExpression} <= CURRENT_TIMESTAMP - INTERVAL '7 days'`
    );

    for (const listing of adsToDelete) {
      await query.run(
        `UPDATE listings SET status = 'deleting'
         WHERE id = ? AND status = 'expired'
           AND ${expirationExpression} <= CURRENT_TIMESTAMP - INTERVAL '7 days'`,
        [listing.id]
      );
      const currentListing = await query.get(
        "SELECT id, status FROM listings WHERE id = ?",
        [listing.id]
      );
      if (currentListing?.status !== 'deleting') continue;
      await permanentlyDeleteListing(listing);
    }

    if (adsToDelete.length > 0) {
      console.log(`[Maintenance] Permanently deleted ${adsToDelete.length} expired ads.`);
    }
  } finally {
    maintenanceRunning = false;
  }
}
