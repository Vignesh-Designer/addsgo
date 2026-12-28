import fs from 'fs';
import { query, withTransaction } from './database.js';

export const taxonomy = JSON.parse(fs.readFileSync(new URL('../frontend/src/data/categories.json', import.meta.url), 'utf8'));
export const indianRegions = JSON.parse(fs.readFileSync(new URL('../frontend/src/data/indian-regions.json', import.meta.url), 'utf8'));
export const categoryAliases = { motor: 'motors', 'property-rent': 'property-for-rent', 'property-sale': 'property-for-sale', 'shared-room': 'private-room' };

// Idempotent and transactional: existing IDs, listings, accounts and messages survive.
export async function syncCategories() {
  await query.run('ALTER TABLE categories ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0');
  await query.run('ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1');
  await withTransaction(async () => {
    const desired = [];
    async function upsert(cat, parentId, order) {
      const existing = await query.get('SELECT id FROM categories WHERE slug = ?', [cat.slug]);
      let id = existing?.id;
      if (id) await query.run('UPDATE categories SET name=?, icon=?, parent_id=?, sort_order=?, is_active=1 WHERE id=?', [cat.name, cat.icon || null, parentId, order, id]);
      else id = (await query.run('INSERT INTO categories (name,slug,icon,parent_id,sort_order,is_active) VALUES (?,?,?,?,?,1)', [cat.name,cat.slug,cat.icon || null,parentId,order])).id;
      desired.push(cat.slug);
      for (const [j, child] of (cat.subcategories || []).entries()) await upsert(child, id, j);
      return id;
    }
    for (const [i, parent] of taxonomy.entries()) {
      await upsert(parent, null, i);
    }
    // Retire obsolete choices without deleting historical data. Move the old shared-room
    // seed into Private Room (the seed describes a private room in a shared flat).
    for (const [oldSlug, newSlug] of Object.entries(categoryAliases)) {
      const old = await query.get('SELECT id FROM categories WHERE slug=?', [oldSlug]);
      const target = await query.get('SELECT id FROM categories WHERE slug=?', [newSlug]);
      if (old && target && old.id !== target.id) await query.run('UPDATE listings SET category_id=? WHERE category_id=?', [target.id,old.id]);
    }
    await query.run(`UPDATE categories SET is_active=0 WHERE slug NOT IN (${desired.map(() => '?').join(',')})`, desired);
  });
}
