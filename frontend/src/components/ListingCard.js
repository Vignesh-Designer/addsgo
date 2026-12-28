'use client';
import React from 'react';
import Link from 'next/link';
import styles from './ListingCard.module.css';
import { getListingImageUrl } from '../utils/api';
import FavoriteButton from './FavoritesButton';
import { getListingFields } from '../data/listing-fields';
export default function ListingCard({ listing }) {
  const listingHref = `/listing/${listing.id}`;
  const listingCategorySlug = listing.category_slug || '';
  const isJobListing =
    listing.parent_category_slug === 'jobs' ||
    listingCategorySlug === 'jobs' ||
    listingCategorySlug.startsWith('jobs-');

  // Safe JSON parse for category fields
  let specs = {};
  if (listing.category_fields) {
    try {
      specs = typeof listing.category_fields === 'string' 
        ? JSON.parse(listing.category_fields) 
        : listing.category_fields;
    } catch (e) {
      console.error('Failed to parse listing specs', e);
    }
  }

  // Format price
  const formatPrice = (val, catSlug, categoryFields) => {
    if ((listing.parent_category_slug || catSlug) === 'jobs' || isJobListing) {
      const minimum = Number(val || 0).toLocaleString('en-IN');
      const maximum = Number(categoryFields.salary_max);
      return Number.isFinite(maximum) && maximum >= Number(val || 0)
        ? `Rs. ${minimum} - Rs. ${maximum.toLocaleString('en-IN')}/mo`
        : `Rs. ${minimum}/mo`;
    }
    return `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;
  };

  const handleImageError = (event) => {
    if (event.currentTarget.dataset.fallbackApplied === 'true') return;
    event.currentTarget.dataset.fallbackApplied = 'true';
    event.currentTarget.src = '/placeholder-classified.svg';
  };

  // Render spec tags based on category
  const renderSpecs = () => {
    const slug = listing.parent_category_slug || listing.category_slug;
    if (slug === 'community') {
      return (
        <>
          {specs.service_name && <span className={styles.specBadge}>{specs.service_name}</span>}
          {specs.speciality && <span className={styles.specBadge}>{specs.speciality}</span>}
        </>
      );
    }

    const schemaParent = slug === 'motors' ? 'classifieds' : slug;
    const schemaSubcategory = slug === 'motors' ? 'motors' : listing.category_slug;
    const badges = getListingFields(schemaParent, schemaSubcategory, listing.category_slug)
      .filter((field) => specs[field.key] !== undefined && specs[field.key] !== null && specs[field.key] !== '')
      .slice(0, 3)
      .map((field) => `${field.label}: ${specs[field.key]}${field.unit ? ` ${field.unit}` : ''}`);

    return badges.map((badge) => (
      <span key={badge} className={styles.specBadge}>{badge}</span>
    ));
  };

  // Format date
  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };
  const listingLocation = [
    String(listing.location || 'India').split(',')[0],
    listing.location_state,
  ].filter(Boolean).join(', ');

  return (
    <article className={`${styles.card} ${isJobListing ? styles.jobCard : ''}`}>
  <FavoriteButton listing={listing} />

      <Link href={listingHref} className={styles.cardMain} aria-label={`View ${listing.title}`}>
        {!isJobListing && (
          <div className={styles.imageWrapper}>
            <img
              src={getListingImageUrl(listing.image_url || listing.images_urls?.[0])}
              alt={listing.title}
              className={styles.image}
              loading="lazy"
              onError={handleImageError}
            />
            <span className={styles.categoryBadge}>
              {listing.category_name}
            </span>
          </div>
        )}

        <div className={styles.content}>
          <div className={styles.price}>
            {formatPrice(listing.price, listing.category_slug, specs)}
          </div>
          <h3 className={styles.title} title={listing.title}>
            {listing.title}
          </h3>

          <div className={styles.specs}>
            {renderSpecs()}
          </div>

          <div className={styles.footer}>
            <span className={styles.location} title={listingLocation}>
              📍 {listingLocation}
            </span>
            <span className={styles.date}>
              {formatDate(listing.created_at)}
            </span>
          </div>
        </div>
      </Link>

    </article>
  );
}
