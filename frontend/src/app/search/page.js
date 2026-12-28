// Path: frontend/src/app/search/page.js
'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { api } from '../../utils/api';
import { useLocation } from '../../context/LocationContext';
import ListingCard from '../../components/ListingCard';
import styles from './page.module.css';
import { canonicalCategorySlug } from '../../data/categories';

function SearchResults() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { location: preferredLocation } = useLocation();

  const [listings, setListings] = useState([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Extract filters from the URL
  const category = canonicalCategorySlug(searchParams.get('category') || '');
  
  // NEW: Check if the current category is for Jobs
  const isJobCategory = category === 'jobs' || category.startsWith('jobs-');
  
  const query = searchParams.get('q') || '';
  const location = searchParams.has('location')
    ? searchParams.get('location') || ''
    : preferredLocation;
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const pageValue = Number(searchParams.get('page') || 1);
  const page = Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const pageSize = 24;

  const updateFilter = (key, value) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete('page');
    router.push(`/search?${params.toString()}`);
  };

  // Fetch categories once on component mount for the sidebar dropdown
  useEffect(() => {
    api.getCategories()
      .then(setCategories)
      .catch(err => console.error("Error loading categories:", err));
  }, []);

  // Fetch listings whenever any filter in the URL changes
  useEffect(() => {
    async function fetchResults() {
      setLoading(true);
      setError(null);
      try {
        const params = {};
        if (category) params.category = category;
        if (query) params.q = query;
        if (location) params.location = location;
        if (minPrice) params.minPrice = minPrice;
        if (maxPrice) params.maxPrice = maxPrice;
        params.page = page;
        params.limit = pageSize;

        const data = await api.searchListings(params);
        setListings(data.listings);
        setTotal(data.total);
      } catch (err) {
        console.error("Error fetching listings:", err);
        setError('Failed to load listings. Make sure the backend is active.');
      } finally {
        setLoading(false);
      }
    }
    fetchResults();
  }, [category, query, location, minPrice, maxPrice, page]);

  // Get only parent categories for the sidebar dropdown
  const parentCategories = categories.filter(c => !c.parent_id);

  return (
    <div className={styles.container}>
      <div className="container">
        {/* Search Header */}
        <div className={styles.searchHeader}>
          <h1>
            Search Results{location ? ` near ${location}` : ''}
          </h1>
          {query && <p>Showing results for &quot;{query}&quot;</p>}
        </div>

        <div className={styles.layout}>
          {/* Sidebar Filters */}
          <aside className={styles.sidebar}>
            <h3>Filter Results</h3>
            
            {/* Category Filter */}
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Category</label>
              <select
                className={styles.select}
                value={category} 
                onChange={(e) => updateFilter('category', e.target.value)}
              >
                <option value="">All Categories</option>
                {parentCategories.map(cat => (
                  <optgroup key={cat.id} label={cat.name}>
                    <option value={cat.slug}>All {cat.name}</option>
                    {categories.filter(child => child.parent_id === cat.id).flatMap(child => [
                      <option key={child.id} value={child.slug}>{child.name}</option>,
                      ...categories.filter(grandchild => grandchild.parent_id === child.id).map(grandchild => (
                        <option key={grandchild.id} value={grandchild.slug}>— {child.name}: {grandchild.name}</option>
                      )),
                    ])}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Price / Salary Filter */}
            <div className={styles.filterGroup}>
              {/* NEW: Dynamic Label based on Category */}
              <label className={styles.filterLabel}>
                {isJobCategory ? 'Salary (INR)' : 'Price (INR)'}
              </label>
              <div className={styles.rangeInputs}>
                <input
                  className={styles.rangeInput}
                  type="number" 
                  placeholder="Min" 
                  value={minPrice}
                  onChange={(e) => updateFilter('minPrice', e.target.value)}
                />
                <input
                  className={styles.rangeInput}
                  type="number"
                  placeholder="Max" 
                  value={maxPrice}
                  onChange={(e) => updateFilter('maxPrice', e.target.value)}
                />
              </div>
            </div>

            {/* Clear Filters Button */}
            <button 
              className={styles.clearBtn}
              onClick={() => router.push('/search')}
            >
              Clear All Filters
            </button>
          </aside>

          {/* Results Grid */}
          <main className={styles.results}>
            <div className={styles.resultsHeader}>
              <span>
                Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}
                {total > 0 ? `–${Math.min(page * pageSize, total)}` : ''} of {total} listings
              </span>
            </div>

            {loading ? (
              <div className={styles.loading}>Loading listings...</div>
            ) : error ? (
              <div className={styles.error} style={{ color: 'red', textAlign: 'center', marginTop: '20px' }}>
                {error}
              </div>
            ) : listings.length === 0 ? (
              <div className={styles.noResults}>
                <p>No listings found matching your criteria.</p>
                <button onClick={() => router.push('/search')}>Clear Filters</button>
              </div>
            ) : (
              <div className={`${styles.grid} ${isJobCategory ? styles.jobStack : ''}`}>
                {listings.map((item) => (
                  <ListingCard key={item.id} listing={item} />
                ))}
              </div>
            )}

            {!loading && !error && total > pageSize && (
              <nav className={styles.pagination} aria-label="Search result pages">
                <button
                  type="button"
                  className={styles.pageButton}
                  disabled={page <= 1}
                  onClick={() => {
                    const params = new URLSearchParams(searchParams);
                    params.set('page', String(page - 1));
                    router.push(`/search?${params.toString()}`);
                  }}
                >
                  Previous
                </button>
                <span aria-live="polite">
                  Page {page} of {Math.ceil(total / pageSize)}
                </span>
                <button
                  type="button"
                  className={styles.pageButton}
                  disabled={page >= Math.ceil(total / pageSize)}
                  onClick={() => {
                    const params = new URLSearchParams(searchParams);
                    params.set('page', String(page + 1));
                    router.push(`/search?${params.toString()}`);
                  }}
                >
                  Next
                </button>
              </nav>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center' }}>Loading search...</div>}>
      <SearchResults />
    </Suspense>
  );
}