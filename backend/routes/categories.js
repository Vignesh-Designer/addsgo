import express from 'express';
import { query } from '../database.js';

const router = express.Router();

router.get('/', async (_req, res) => {
  try {
    const categories = await query.all(
      `SELECT c.*, parent.slug AS parent_slug
       FROM categories c
       LEFT JOIN categories parent ON parent.id = c.parent_id
       LEFT JOIN categories grandparent ON grandparent.id = parent.parent_id
       WHERE c.is_active = 1
       ORDER BY COALESCE(grandparent.sort_order, parent.sort_order, c.sort_order),
       CASE WHEN c.parent_id IS NULL THEN 0 WHEN parent.parent_id IS NULL THEN 1 ELSE 2 END,
       COALESCE(parent.sort_order, c.sort_order), c.sort_order`
    );
    return res.json({ categories });
  } catch (err) {
    console.error('Failed to load categories:', err);
    return res.status(500).json({ error: 'Unable to load categories right now' });
  }
});

export default router;
