'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import styles from './page.module.css';
import { getListingContent, getListingFields } from '../../data/listing-fields';
import indianRegions from '../../data/indian-regions.json';

function PostAdForm() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const editingListingId = searchParams.get('edit') || '';
  const editMode = searchParams.has('edit');
  const [editLoading, setEditLoading] = useState(false);
  const [editLoadFailed, setEditLoadFailed] = useState(false);
  const [editReady, setEditReady] = useState(false);

  // Categories list
  const [categories, setCategories] = useState([]);

  // Common Form States
  const [parentCategorySlug, setParentCategorySlug] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [subCategorySlug, setSubCategorySlug] = useState('');
  const isCommunityCategory = parentCategorySlug === 'community';
  const isJobCategory = parentCategorySlug === 'jobs';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [location, setLocation] = useState('');
  const [locationState, setLocationState] = useState('');
  const [phoneVisible, setPhoneVisible] = useState(true);
  const [durationDays, setDurationDays] = useState('15');
  const [imageFiles, setImageFiles] = useState([]);
  const [imageNames, setImageNames] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);

  const [listingFields, setListingFields] = useState({});

  // Community service provider details
  const [providerName, setProviderName] = useState('');
  const [providerMobile, setProviderMobile] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [speciality, setSpeciality] = useState('');
  const [servicesOffered, setServicesOffered] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Authenticate user check
  useEffect(() => {
    if (!loading && !user) {
      const redirectPath = editingListingId
        ? `/post-ad?edit=${encodeURIComponent(editingListingId)}`
        : '/post-ad';
      router.push(`/login?redirect=${encodeURIComponent(redirectPath)}`);
    }
  }, [user, loading, editingListingId, router]);

  // Load categories
  useEffect(() => {
    api.getCategories()
      .then(setCategories)
      .catch(err => {
        console.error('Error loading categories', err);
        setError('Could not load categories. Please refresh and try again.');
        setEditLoadFailed(true);
      });
  }, []);

  useEffect(() => {
    if (!editMode || !user || !categories.length) return;

    async function loadListingForEdit() {
      setEditLoading(true);
      setEditLoadFailed(false);
      try {
        if (!/^\d+$/.test(editingListingId)) {
          throw new Error('Invalid ad identifier.');
        }

        const listings = await api.getListings({ user_id: user.id });
        const listing = listings.find((item) => String(item.id) === editingListingId);
        if (!listing) throw new Error('This ad could not be found in your account.');

        const selectedCategory = categories.find(
          (category) => category.slug === listing.category_slug
        );
        if (!selectedCategory) throw new Error('This ad has an unavailable category.');

        let rootCategory = selectedCategory;
        while (rootCategory.parent_id != null) {
          const parent = categories.find(
            (category) => Number(category.id) === Number(rootCategory.parent_id)
          );
          if (!parent) throw new Error('This ad has an incomplete category path.');
          rootCategory = parent;
        }

        let subCategory = selectedCategory;
        while (Number(subCategory.parent_id) !== Number(rootCategory.id)) {
          const parent = categories.find(
            (category) => Number(category.id) === Number(subCategory.parent_id)
          );
          if (!parent) throw new Error('This ad has an incomplete category path.');
          subCategory = parent;
        }

        let fields = listing.category_fields || {};
        if (typeof fields === 'string') fields = JSON.parse(fields);
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
          throw new Error('This ad has invalid specifications. Please contact support.');
        }

        setParentCategorySlug(rootCategory.slug);
        setSubCategorySlug(subCategory.slug);
        setCategorySlug(selectedCategory.slug);
        setTitle(listing.title || '');
        setDescription(listing.description || '');
        setPrice(String(listing.price ?? ''));
        setSalaryMax(String(fields.salary_max ?? ''));
        setLocation(listing.location || '');
        setLocationState(listing.location_state || '');
        setPhoneVisible(listing.phone_visible !== 0 && listing.phone_visible !== false);

        setListingFields(fields);
        setProviderName(fields.provider_name || listing.seller_name || '');
        setProviderMobile(fields.mobile || '');
        setServiceName(fields.service_name || (rootCategory.slug === 'community' ? listing.title : '') || '');
        setSpeciality(fields.speciality || '');
        setServicesOffered(fields.services_offered || '');
        setError('');
        setEditReady(true);
      } catch (err) {
        console.error('Error loading ad for editing:', err);
        setError(err.message || 'Could not load this ad. Please try again.');
        setEditLoadFailed(true);
        setEditReady(false);
      } finally {
        setEditLoading(false);
      }
    }

    loadListingForEdit();
  }, [categories, editMode, editingListingId, user]);

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files).slice(0, 5); // Support up to 5 images
    setImageFiles(files);
    if (files.length > 0) {
      setImageNames(files.map(f => f.name).join(', '));
    } else {
      setImageNames('');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const communityFieldsValid =
      !isCommunityCategory ||
      (providerName.trim() && providerMobile.trim() && serviceName.trim() && speciality.trim() && servicesOffered.trim());
    if (
      isJobCategory &&
      (!salaryMax || !Number.isFinite(Number(salaryMax)) || Number(salaryMax) < Number(price))
    ) {
      setError('Enter a valid salary range with the maximum at least equal to the minimum.');
      return;
    }
    if ((!isCommunityCategory && !title) || !communityFieldsValid || (!isCommunityCategory && !description) || !price || !location || !locationState || !categorySlug || categorySlug === 'motors') {
      setError('Please fill in all required listing details');
      return;
    }

    if (!editMode && !isJobCategory && imageFiles.length === 0) {
      setError('Please upload at least one photo for your ad.');
      return;
    }

    if (!editMode) {
      setShowPublishConfirm(true);
      return;
    }

    submitListing();
  };

  const submitListing = async () => {
    try {
      setError('');
      setSubmitting(true);

      const activeFields = getListingFields(parentCategorySlug, subCategorySlug, categorySlug);
      const specFields = Object.fromEntries(
        activeFields
          .map(({ key, type }) => {
            const value = listingFields[key] ??
              (key === 'type' && activeFields.find((field) => field.key === key)?.options?.includes(selectedCategoryName)
                ? selectedCategoryName
                : '');
            if (value === '') return null;
            return [key, type === 'number' ? Number(value) : String(value).trim()];
          })
          .filter(Boolean)
      );
      if (isCommunityCategory) {
        Object.assign(specFields, {
          provider_name: providerName.trim(),
          mobile: providerMobile.trim(),
          service_name: serviceName.trim(),
          speciality: speciality.trim(),
          services_offered: servicesOffered.trim(),
        });
      }
      if (isJobCategory) {
        specFields.salary_max = Number(salaryMax);
      }

      const listingTitle = isCommunityCategory
        ? `${serviceName.trim()} - ${providerName.trim()}`
        : title.trim();

      // Build Multipart Form Data
      const formData = new FormData();
      formData.append('title', listingTitle);
      formData.append('description', description);
      formData.append('price', price);
      formData.append('location', location);
      formData.append('location_state', locationState);
      formData.append('category_slug', categorySlug);
      formData.append('phone_visible', phoneVisible ? '1' : '0');
      formData.append('duration_days', durationDays);
      formData.append('category_fields', JSON.stringify(specFields));

      if (!isJobCategory && imageFiles.length > 0) {
        imageFiles.forEach(file => {
          formData.append('images', file);
        });
      }

      const result = editingListingId
        ? await api.updateListing(editingListingId, formData)
        : await api.createListing(formData);
      setSuccessMessage(
        result.message || (editingListingId
          ? 'Your ad has been updated successfully.'
          : 'Your ad has been created successfully.')
      );
      setShowSuccessModal(true);
    } catch (err) {
      console.error(err);
      if (!editingListingId && (err.message.includes('/pricing-plans') || err.message.includes('pricing') || err.message.includes('quota'))) {
        router.push('/pricing-plans');
      } else {
        setError(err.message || (editingListingId
          ? 'Failed to save your changes. Please try again.'
          : 'Failed to post listing. Please try again.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !user) {
    return (
      <div className={styles.container}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: '100px 0' }}>
          <div style={{ border: '4px solid var(--border-color)', borderTop: '4px solid var(--primary)', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite' }}></div>
        </div>
      </div>
    );
  }

  // Inline styles for Modal to respect guardrails
  const modalOverlayStyle = {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex',
    justifyContent: 'center', alignItems: 'center', zIndex: 10000,
    backdropFilter: 'blur(4px)'
  };

  const modalContentStyle = {
    backgroundColor: 'white', padding: '40px', borderRadius: 'var(--radius-lg)',
    maxWidth: '480px', width: '90%', textAlign: 'center',
    boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border-color)'
  };

  const modalIconStyle = { fontSize: '3rem', color: '#10b981', marginBottom: '20px' };
  const modalTitleStyle = { fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-dark)', marginBottom: '10px' };
  const modalMessageStyle = { fontSize: '0.95rem', color: 'var(--text-light)', marginBottom: '30px', lineHeight: '1.5' };
  const modalBtnStyle = {
    backgroundColor: 'var(--primary)', color: 'white', border: 'none',
    padding: '12px 24px', borderRadius: 'var(--radius-md)', fontWeight: 'bold',
    cursor: 'pointer', fontSize: '1rem', boxShadow: '0 4px 10px rgba(0, 75, 191, 0.25)'
  };
  const activeFields = getListingFields(parentCategorySlug, subCategorySlug, categorySlug);
  const selectedCategoryName = categories.find((category) => category.slug === categorySlug)?.name;
  const listingContent = getListingContent(
    parentCategorySlug,
    categorySlug,
    subCategorySlug,
    selectedCategoryName
  );

  return (
    <div className={styles.container}>
      <div className={styles.formCard}>
        <h2 className={styles.title}>{editMode ? 'Edit Your Ad' : 'Place An Ad'}</h2>
        <p className={styles.subtitle}>
          {editMode
            ? 'Update your listing details and save your changes.'
            : 'List a property, room, vehicle, job, item, service, or agricultural equipment in India'}
        </p>

        {error && <div className={styles.errorAlert}>{error}</div>}

        {editMode && editLoadFailed && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => router.push('/profile')}
          >
            Back to My Ads
          </button>
        )}

        {editLoading && (
          <p role="status">Loading your ad details...</p>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          {/* 1. Parent Category Selection */}
          <div className={styles.formGroup}>
            <label className={styles.label}>Choose a Category <span className={styles.required}>*</span></label>
            <select
              value={parentCategorySlug}
              onChange={(e) => {
                const nextParentCategory = e.target.value;
                setParentCategorySlug(nextParentCategory);
                setCategorySlug('');
                setSubCategorySlug('');
                setListingFields({});
                setSalaryMax('');
                if (nextParentCategory === 'jobs') {
                  setImageFiles([]);
                  setImageNames('');
                }
              }}
              className={styles.select}
              required
            >
              <option value="">Select Category</option>
              {categories.filter(cat => !cat.parent_id).map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.icon} {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Sub-Category Selection */}
          {parentCategorySlug && (
            <div className={styles.formGroup}>
              <label className={styles.label}>Choose a Sub-category <span className={styles.required}>*</span></label>
              <select
                value={subCategorySlug}
                onChange={(e) => {
                  const selectedSlug = e.target.value;
                  setSubCategorySlug(selectedSlug);
                  setCategorySlug(selectedSlug);
                  setListingFields({});
                }}
                className={styles.select}
                required
              >
                <option value="">Select Sub-category</option>
                {categories
                  .filter(cat => {
                    const parent = categories.find(p => p.slug === parentCategorySlug);
                    return parent && cat.parent_id === parent.id;
                  })
                  .map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))
                }
              </select>
            </div>
          )}

          {subCategorySlug === 'motors' && (
            <div className={styles.formGroup}>
              <label className={styles.label}>Choose a Motor Type <span className={styles.required}>*</span></label>
              <select value={categorySlug === 'motors' ? '' : categorySlug}
                onChange={event => {
                  setCategorySlug(event.target.value);
                  setListingFields({});
                }} className={styles.select} required>
                <option value="">Select Motor Type</option>
                {categories.filter(cat => cat.parent_slug === 'motors').map(cat => (
                  <option key={cat.id} value={cat.slug}>{cat.name}</option>
                ))}
              </select>
            </div>
          )}

          {activeFields.length > 0 && (
            <>
              <h3 className={styles.sectionTitle}>
                {categories.find((category) => category.slug === categorySlug)?.name || 'Ad'} Specifications
              </h3>
              <div className={styles.grid}>
                {activeFields.map((field) => {
                  const fieldValue = listingFields[field.key] ??
                    (field.key === 'type' && field.options?.includes(selectedCategoryName)
                      ? selectedCategoryName
                      : '');
                  return (
                  <div className={styles.formGroup} key={field.key}>
                    <label className={styles.label} htmlFor={`listing-field-${field.key}`}>
                      {field.label}{field.required && <> <span className={styles.required}>*</span></>}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        id={`listing-field-${field.key}`}
                        className={styles.select}
                        value={fieldValue}
                        onChange={(event) => setListingFields((current) => ({
                          ...current,
                          [field.key]: event.target.value,
                        }))}
                        required={field.required}
                      >
                        <option value="">Select {field.label.toLowerCase()}</option>
                        {field.options.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <div className={`${styles.specInputWrapper} ${field.unit ? styles.hasUnit : ''}`}>
                        <input
                          id={`listing-field-${field.key}`}
                          type={field.type || 'text'}
                          min={field.min}
                          max={field.max}
                          step={field.type === 'number' ? 'any' : undefined}
                          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                          value={fieldValue}
                          onChange={(event) => setListingFields((current) => ({
                            ...current,
                            [field.key]: event.target.value,
                          }))}
                          className={styles.input}
                          required={field.required}
                        />
                        {field.unit && <span className={styles.fieldUnit}>{field.unit}</span>}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            </>
          )}

          {/* 3. General Information */}
          <h3 className={styles.sectionTitle}>
            {isCommunityCategory ? 'Your Community Service Profile' : 'Listing Information'}
          </h3>

          {isCommunityCategory ? (
            <>
              <div className={styles.grid}>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="community-provider-name">Your Name <span className={styles.required}>*</span></label>
                  <input
                    id="community-provider-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Name customers will recognize"
                    value={providerName}
                    onChange={(event) => setProviderName(event.target.value)}
                    className={styles.input}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="community-provider-mobile">Mobile Number <span className={styles.required}>*</span></label>
                  <input
                    id="community-provider-mobile"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="98765 43210 or +91 98765 43210"
                    pattern={'(?:\\+91[ -]?)?[6-9][0-9]{4}[ -]?[0-9]{5}'}
                    maxLength={16}
                    value={providerMobile}
                    onChange={(event) => setProviderMobile(event.target.value)}
                    className={styles.input}
                    required
                  />
                </div>
              </div>

              <div className={styles.grid}>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="community-service-name">Work / Service <span className={styles.required}>*</span></label>
                  <input
                    id="community-service-name"
                    type="text"
                    placeholder={listingContent.servicePlaceholder}
                    value={serviceName}
                    onChange={(event) => setServiceName(event.target.value)}
                    className={styles.input}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="community-speciality">Speciality <span className={styles.required}>*</span></label>
                  <input
                    id="community-speciality"
                    type="text"
                    placeholder={listingContent.specialityPlaceholder}
                    value={speciality}
                    onChange={(event) => setSpeciality(event.target.value)}
                    className={styles.input}
                    required
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.label} htmlFor="community-services-offered">Services You Offer <span className={styles.required}>*</span></label>
                <textarea
                  id="community-services-offered"
                  placeholder="List the work you take on, such as installation, repairs, maintenance, or consultations."
                  value={servicesOffered}
                  onChange={(event) => setServicesOffered(event.target.value)}
                  className={styles.textarea}
                  required
                />
              </div>
            </>
          ) : (
            <div className={styles.formGroup}>
              <label className={styles.label}>Listing Title <span className={styles.required}>*</span></label>
              <input type="text" placeholder={listingContent.titlePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} className={styles.input} required />
            </div>
          )}

          <div className={styles.formGroup}>
            <label className={styles.label}>
              {isCommunityCategory
                ? 'About Your Work'
                : <>Description <span className={styles.required}>*</span></>}
            </label>
            <textarea
              placeholder={isCommunityCategory
                ? 'Share your experience, how you work, and what customers can expect.'
                : listingContent.descriptionPlaceholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={styles.textarea}
              required={!isCommunityCategory}
            />
          </div>

          <div className={styles.grid}>
            <div className={styles.formGroup}>
              <label className={styles.label}>
                {listingContent.priceLabel} <span className={styles.required}>*</span>
              </label>
              {isJobCategory ? (
                <div className={styles.salaryRangeInputs}>
                  <input
                    type="number"
                    min="0"
                    placeholder="Min salary"
                    aria-label="Minimum salary per month"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={styles.input}
                    required
                  />
                  <input
                    type="number"
                    min={price || '0'}
                    placeholder="Max salary"
                    aria-label="Maximum salary per month"
                    value={salaryMax}
                    onChange={(e) => setSalaryMax(e.target.value)}
                    className={styles.input}
                    required
                  />
                </div>
              ) : (
                <input
                  type="number"
                  placeholder={isCommunityCategory ? 'e.g. 500' : 'e.g. 500000'}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={styles.input}
                  required
                />
              )}
            </div>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="listing-state">State / Union Territory <span className={styles.required}>*</span></label>
              <select
                id="listing-state"
                value={locationState}
                onChange={(e) => setLocationState(e.target.value)}
                className={styles.select}
                required
              >
                <option value="">Select a state or union territory</option>
                {indianRegions.map((region) => (
                  <option key={region} value={region}>{region}</option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label}>City, Area, or Locality <span className={styles.required}>*</span></label>
            <input
              type="text"
              placeholder="e.g. Bandra West, Mumbai"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={styles.input}
              required
            />
          </div>

          {!editMode && (
            <>
              <fieldset className={styles.durationFieldset}>
                <legend className={styles.durationLegend}>Duration of ad</legend>
                <div className={styles.durationOptions}>
                  <label className={`${styles.durationOption} ${styles.durationSelected}`}>
                    <input
                      type="radio"
                      name="duration_days"
                      value="15"
                      checked={durationDays === '15'}
                      onChange={(event) => setDurationDays(event.target.value)}
                    />
                    <span>
                      <strong>15 days</strong>
                      <small>Your ad stays live for 15 days after approval.</small>
                    </span>
                  </label>
                  <label className={`${styles.durationOption} ${styles.durationDisabled}`}>
                    <input type="radio" name="duration_days" value="30" disabled />
                    <span>
                      <strong>30 days</strong>
                      <small>Temporarily unavailable</small>
                    </span>
                  </label>
                </div>
              </fieldset>
              <div className={styles.lifecycleInfo}>
                <span className={styles.infoIcon} aria-hidden="true">i</span>
                <div>
                  <strong>How ad expiry works</strong>
                  <ul>
                    <li>Your ad runs for 15 days from approval (or immediately if no approval is required).</li>
                    <li>After expiry, it is hidden and you have 7 days to renew it for another 15 days.</li>
                    <li>You’ll get an in-app reminder on day 6. If you don’t renew by the end of day 7, the ad and its photos are permanently deleted.</li>
                  </ul>
                </div>
              </div>
            </>
          )}

          {!isJobCategory && (
            <div className={styles.formGroup}>
              <label className={styles.label}>
                Upload Listing Images (Max 5){!editMode && <> <span className={styles.required}>*</span></>}
              </label>
              <div className={styles.fileInputWrapper}>
                <span className={styles.fileInputText}>
                  {imageNames ? (
                    <>Selected: <strong>{imageNames}</strong></>
                  ) : editMode ? (
                    <>Current photos will be kept. <strong>Select new photos to replace them</strong> (up to 5)</>
                  ) : (
                    <>Photo required. Drag & drop or <strong>click to upload</strong> (Select 1–5 images)</>
                  )}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  required={!editMode}
                  onChange={handleImageChange}
                  className={styles.fileInput}
                />
              </div>
            </div>
          )}

          {/* 5. Contact Options */}
          <div className={styles.contactIndicator} aria-live="polite">
            <Link
              href="/legal#privacy-policy"
              className={styles.contactIndicatorIcon}
              aria-label="Read the privacy policy for phone visibility"
              title="Read the privacy policy"
            >
              i
            </Link>
            <span>
              {isCommunityCategory
                ? 'Your mobile number will be visible on the ad and available for calls or WhatsApp.'
                : 'Your phone number will be visible on the ad details page.'}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || (editMode && (editLoading || editLoadFailed || !editReady))}
            className={styles.submitBtn}
          >
            {submitting
              ? (editMode ? 'Saving Changes...' : 'Creating Ad...')
              : (editMode ? 'Save Changes' : 'Publish Your Ad')}
          </button>
        </form>
      </div>

      {showPublishConfirm && (
        <div className={styles.confirmOverlay}>
          <section
            className={styles.confirmDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="publish-confirm-title"
            aria-describedby="publish-confirm-description"
          >
            <span className={styles.infoIcon} aria-hidden="true">i</span>
            <h3 id="publish-confirm-title">Confirm ad publishing</h3>
            <p id="publish-confirm-description">
              Your ad will run for 15 days from approval (or immediately if approval is not required).
              After it expires, you have 7 days to renew it. We’ll remind you in the app on day 6;
              if it isn’t renewed by the end of day 7, the ad and its photos will be permanently deleted.
            </p>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.cancelConfirmBtn}
                onClick={() => setShowPublishConfirm(false)}
                disabled={submitting}
              >
                Go back
              </button>
              <button
                type="button"
                className={styles.confirmPublishBtn}
                onClick={() => {
                  setShowPublishConfirm(false);
                  submitListing();
                }}
                disabled={submitting}
              >
                {submitting ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div style={modalOverlayStyle}>
          <div style={modalContentStyle}>
            <div style={modalIconStyle}>✓</div>
            <h3 style={modalTitleStyle}>{editMode ? 'Ad Updated!' : 'Ad Submitted!'}</h3>
            <p style={modalMessageStyle}>{successMessage}</p>
            <button
              onClick={() => {
                setShowSuccessModal(false);
                router.push('/profile');
              }}
              style={modalBtnStyle}
            >
              Go to My Ads
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PostAd() {
  return (
    <Suspense fallback={
      <div className={styles.container}>
        <div role="status">Loading ad form...</div>
      </div>
    }>
      <PostAdForm />
    </Suspense>
  );
}