'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { api, getListingImageUrl } from '../utils/api';
import styles from '../app/listing/[id]/page.module.css';
import FavoriteButton from './FavoritesButton';
import ImageLightbox from './ImageLightbox';
import { getListingFields } from '../data/listing-fields';
export default function ListingDetailClient({ initialListing }) {
  const { user } = useAuth();
  
  const [listing] = useState(initialListing);
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const viewRecorded = useRef(false);
  const categoryGroupSlug = listing.parent_category_slug || listing.category_slug;
  const isJobListing =
    categoryGroupSlug === 'jobs' ||
    String(listing.category_slug || '').startsWith('jobs-');

  useEffect(() => {
    if (viewRecorded.current) return;
    viewRecorded.current = true;
    api.recordListingView(listing.id).catch((error) => {
      console.error('Failed to record ad view:', error);
    });
  }, [listing.id]);

  const images = isJobListing
    ? []
    : listing.images_urls && listing.images_urls.length > 0
      ? listing.images_urls
      : [listing.image_url || '/placeholder_classifieds.jpg'];

  const prevImage = (e) => {
    e.preventDefault();
    setCurrentImgIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const nextImage = (e) => {
    e.preventDefault();
    setCurrentImgIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };
  
  // Parse specifications
  let specs = {};
  if (listing.category_fields) {
    try {
      specs = typeof listing.category_fields === 'string'
        ? JSON.parse(listing.category_fields)
        : listing.category_fields;
    } catch (e) {
      console.error(e);
    }
  }

  const isOwner = Boolean(user && Number(user.id) === Number(listing.user_id));
  const communityMobile = categoryGroupSlug === 'community' && Number(listing.phone_visible) === 1
    ? specs.mobile
    : '';
  const sellerPhone = String(communityMobile || listing.seller_phone || '');
  const dialablePhone = sellerPhone.replace(/[^\d+]/g, '');
  const sellerWhatsappPhone = String(communityMobile || listing.seller_whatsapp_phone || '');
  const whatsappDigits = sellerWhatsappPhone.replace(/\D/g, '');
  const whatsappDialCode = whatsappDigits.startsWith('00')
    ? whatsappDigits.slice(2)
    : whatsappDigits.length === 10
      ? `91${whatsappDigits}`
      : whatsappDigits.length === 11 && whatsappDigits.startsWith('0')
        ? `91${whatsappDigits.slice(1)}`
        : whatsappDigits;

  const reportContactAttempt = (channel) => {
    if (!user || isOwner) return;
    api.recordListingContact(listing.id, channel).catch((error) => {
      console.error('Failed to notify seller about contact attempt:', error);
    });
  };

  // Specs rendering helper
  const renderSpecsList = () => {
    const slug = categoryGroupSlug;
    let items = [];

    if (slug === 'community') {
      if (specs.provider_name) items.push({ label: 'Provider', val: specs.provider_name });
      if (specs.service_name) items.push({ label: 'Work / Service', val: specs.service_name });
      if (specs.speciality) items.push({ label: 'Speciality', val: specs.speciality });
      if (specs.services_offered) items.push({ label: 'Services Offered', val: specs.services_offered });
      if (Number(listing.phone_visible) === 1 && specs.mobile) {
        items.push({ label: 'Mobile', val: specs.mobile });
      }
    } else {
      const schemaParent = slug === 'motors' ? 'classifieds' : slug;
      const schemaSubcategory = slug === 'motors' ? 'motors' : listing.category_slug;
      items = getListingFields(schemaParent, schemaSubcategory, listing.category_slug)
        .filter((field) => specs[field.key] !== undefined && specs[field.key] !== null && specs[field.key] !== '')
        .map((field) => ({
          label: field.label,
          val: `${specs[field.key]}${field.unit ? ` ${field.unit}` : ''}`,
        }));
    }

    if (items.length === 0) return null;

    return (
      <div className={styles.infoCard}>
        <h3 className={styles.specsTitle}>
          {slug === 'community' ? 'Service Provider Details' : 'Specifications'}
        </h3>
        <div className={styles.specsGrid}>
          {items.map((it, idx) => (
            <div key={idx} className={styles.specItem}>
              <span className={styles.specLabel}>{it.label}</span>
              <span className={styles.specValue}>{it.val}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <div className={styles.container}>
      <div className="container">
        <Link href="/search" className={styles.backLink}>
          &larr; Back to Listings
        </Link>

        <div className={`${styles.layout} ${isJobListing ? styles.jobLayout : ''}`}>
          {/* Main Info Column */}
          <div>
            {/* Image Box */}
            {!isJobListing && (
              <div className={styles.mainImageWrapper} style={{ position: 'relative' }}>
              <FavoriteButton listing={listing} />
              <ImageLightbox
                images={images.map(getListingImageUrl)}
                initialIndex={currentImgIndex}
                alt={listing.title}
                triggerClassName={styles.mainImageTrigger}
                imageClassName={styles.mainImage}
              />
              {images.length > 1 && (
                <>
                  <button 
                    onClick={prevImage}
                    style={{
                      position: 'absolute',
                      left: '16px',
                      backgroundColor: 'rgba(0, 0, 0, 0.45)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '50%',
                      width: '40px',
                      height: '40px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      fontWeight: 'bold',
                      zIndex: 5,
                      outline: 'none',
                      transition: 'background-color 0.2s'
                    }}
                  >
                    &#10094;
                  </button>
                  <button 
                    onClick={nextImage}
                    style={{
                      position: 'absolute',
                      right: '16px',
                      backgroundColor: 'rgba(0, 0, 0, 0.45)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '50%',
                      width: '40px',
                      height: '40px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      fontWeight: 'bold',
                      zIndex: 5,
                      outline: 'none',
                      transition: 'background-color 0.2s'
                    }}
                  >
                    &#10095;
                  </button>
                  <div style={{
                    position: 'absolute',
                    bottom: '16px',
                    backgroundColor: 'rgba(15, 23, 42, 0.75)',
                    color: 'white',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    zIndex: 5
                  }}>
                    {currentImgIndex + 1} / {images.length}
                  </div>
                </>
              )}
              </div>
            )}

            {/* Price & Title Card */}
            <div className={styles.infoCard}>
              <div className={styles.headerRow}>
                <div className={styles.price}>
                  {isJobListing && Number.isFinite(Number(specs.salary_max))
                    ? `Rs. ${Number(listing.price || 0).toLocaleString('en-IN')} - Rs. ${Number(specs.salary_max).toLocaleString('en-IN')}`
                    : `Rs. ${Number(listing.price || 0).toLocaleString('en-IN')}`}
                  {isJobListing && <span style={{ fontSize: '1rem', color: 'var(--text-light)', fontWeight: 'normal' }}> / month</span>}
                  {categoryGroupSlug === 'community' && <span style={{ fontSize: '1rem', color: 'var(--text-light)', fontWeight: 'normal' }}> starting service charge</span>}
                </div>
                <div className={styles.viewsBadge}>
                  👁️ {listing.views} views
                </div>
              </div>
              <h1 className={styles.title}>{listing.title}</h1>
              
              <div className={styles.meta}>
                <span>📍 {[listing.location, listing.location_state].filter(Boolean).join(', ')}</span>
                <span>📅 Listed: {formatDate(listing.created_at)}</span>
                <span>🏷️ Category: {listing.category_name}</span>
              </div>
            </div>

            {/* Spec Card */}
            {renderSpecsList()}

            {/* Description Card */}
            <div className={styles.infoCard}>
              <h3 className={styles.specsTitle}>
                {categoryGroupSlug === 'community' ? 'About the Work' : 'Description'}
              </h3>
              <p className={styles.descriptionText}>{listing.description}</p>
            </div>
          </div>

          {/* Seller / Sidebar Column */}
          <aside>
            <div className={styles.sellerCard}>
              <h3 className={styles.sellerTitle}>Seller Information</h3>
              
              <div className={styles.sellerProfile}>
                <div className={styles.avatar}>
                  {(specs.provider_name || listing.seller_name)
                    ? (specs.provider_name || listing.seller_name)[0].toUpperCase()
                    : 'S'}
                </div>
                <div>
                  <div className={styles.sellerName}>{specs.provider_name || listing.seller_name}</div>
                  <div className={styles.sellerMeta}>
                    {categoryGroupSlug === 'community' ? 'Community service provider' : 'Verified Addsgo Seller'}
                  </div>
                </div>
              </div>

              {/* Phone Button */}
              {Number(listing.phone_visible) === 1 && dialablePhone ? (
                <>
                  <a
                    href={`tel:${dialablePhone}`}
                    className={`${styles.actionBtn} ${styles.phoneBtn}`}
                    aria-label={`Call seller at ${sellerPhone}`}
                    onClick={() => reportContactAttempt('call')}
                  >
                    📞 Call Seller: {sellerPhone}
                  </a>
                  {whatsappDialCode && (
                    <a
                      href={`https://wa.me/${whatsappDialCode}`}
                      className={`${styles.actionBtn} ${styles.whatsappBtn}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Message seller on WhatsApp at ${sellerWhatsappPhone}`}
                      onClick={() => reportContactAttempt('whatsapp')}
                    >
                      WhatsApp: {sellerWhatsappPhone}
                    </a>
                  )}
                </>
              ) : Number(listing.phone_visible) === 1 ? (
                <button className={styles.actionBtn} disabled style={{ backgroundColor: 'var(--border-color)', color: 'var(--text-light)', cursor: 'not-allowed' }}>
                  Phone Number Unavailable
                </button>
              ) : (
                <button className={styles.actionBtn} disabled style={{ backgroundColor: 'var(--border-color)', color: 'var(--text-light)', cursor: 'not-allowed' }}>
                  🚫 Phone Number Hidden
                </button>
              )}

              {isOwner && (
                <div className={styles.myAdNotice}>
                  <Link href="/profile" className={styles.manageAdLink}>
                    Manage this ad
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
