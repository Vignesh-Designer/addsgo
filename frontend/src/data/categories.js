import taxonomy from './categories.json';
export const MAIN_CATEGORIES = taxonomy.map(({ subcategories, ...category }) => category);
export const CATEGORY_TREE = taxonomy;
export const PROPERTY_TYPES = ['Apartment', 'House', 'Hotel Apartment', 'Residential Building', 'Bachelor Rooms'];
export const CATEGORY_ALIASES = { motor: 'motors', 'property-rent': 'property-for-rent', 'property-sale': 'property-for-sale', 'shared-room': 'private-room' };
export function canonicalCategorySlug(slug) { return CATEGORY_ALIASES[slug] || slug; }
