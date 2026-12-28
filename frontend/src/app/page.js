
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { api } from '../utils/api';
import { useLocation } from '../context/LocationContext';
import ListingCard from '../components/ListingCard';
import CategoryImageCarouselTabs from '../components/ui/CategoryImageCarouselTabs';
import styles from './page.module.css';
import { MAIN_CATEGORIES } from '../data/categories';
import CategoryDirectory from '../components/CategoryDirectory';

const SHOW_HOME_PROMOTIONS =
  process.env.NEXT_PUBLIC_SHOW_HOME_PROMOTIONS === 'true';

function SearchIcon() {
  return (
    <Image
      src="/images/brand/addsgo-search-icon.png"
      alt=""
      width={22}
      height={22}
      className={styles.beamSearchIcon}
    />
  );
}

export default function Home() {
  const router = useRouter();
  const { location } = useLocation();

  const [listings, setListings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchingListings, setMatchingListings] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [dashboardTab, setDashboardTab] = useState('classifieds');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const searchTabs = MAIN_CATEGORIES;

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        setError(null);

        const catsData = await api.getCategories();

        if (!isMounted) return;

        setCategories(
          Array.isArray(catsData) ? catsData : []
        );

        const listingsData = await api.getListings({
          category: dashboardTab,
          ...(location ? { location } : {}),
        });

        if (!isMounted) return;

        setListings(
          Array.isArray(listingsData)
            ? listingsData.slice(0, 8)
            : []
        );
      } catch (err) {
        if (!isMounted) return;

        console.error('Error fetching home data:', err);

        setError(
          'Could not load content. Please make sure the backend is running.'
        );
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [dashboardTab, location]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      return undefined;
    }

    let isCurrent = true;
    const timeout = setTimeout(async () => {
      setSuggestionsLoading(true);
      try {
        const results = await api.getListings({ q: query, limit: 5 });
        if (isCurrent) setMatchingListings(results.slice(0, 5));
      } catch (err) {
        if (isCurrent) {
          console.error('Could not load search suggestions:', err);
          setMatchingListings([]);
        }
      } finally {
        if (isCurrent) setSuggestionsLoading(false);
      }
    }, 200);

    return () => {
      isCurrent = false;
      clearTimeout(timeout);
    };
  }, [searchQuery]);

  const matchingCategories = categories
    .filter((category) =>
      category.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    )
    .slice(0, 4);

  const suggestions = [
    ...matchingCategories.map((category) => ({
      type: 'category',
      label: category.name,
      category,
    })),
    ...matchingListings.map((listing) => ({
      type: 'listing',
      label: listing.title,
      listing,
    })),
  ].slice(0, 7);

  const navigateToSuggestion = (suggestion) => {
    const params = new URLSearchParams();
    if (suggestion.type === 'category') {
      params.set('category', suggestion.category.slug);
    } else {
      params.set('q', suggestion.listing.title);
    }
    if (location) params.set('location', location);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
    router.push(`/search?${params.toString()}`);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();

    const textQuery = searchQuery.trim()
      ? `q=${encodeURIComponent(searchQuery.trim())}`
      : '';

    const categoryQuery = ''; 
    const locationQuery = location
      ? `location=${encodeURIComponent(location)}`
      : '';

    const queries = [
      categoryQuery,
      textQuery,
      locationQuery,
    ]
      .filter(Boolean)
      .join('&');

    router.push(`/search?${queries}`);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestion(-1);
      return;
    }

    if (!suggestions.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSuggestionsOpen(true);
      setActiveSuggestion((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1
      );
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      event.preventDefault();
      navigateToSuggestion(suggestions[activeSuggestion]);
    }
  };

  // Show only parent categories in the homepage cards.
  const homepageCategories = categories.filter(
    (category) => !category.parent_id
  );

  return (
    <div className={styles.mainContainer}>
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            The best place to buy your house, sell your car or find a job in
            India
          </h1>

          {/* Browse category cards */}
          <div
            className={styles.heroCategories}
            aria-label="Explore categories"
          >
            <p className={styles.heroCategoriesTitle}>
              Explore categories
            </p>

            <CategoryImageCarouselTabs
              categories={homepageCategories.length ? homepageCategories : MAIN_CATEGORIES}
              variant="hero"
            />
          </div>

          {/* Existing animated search bar */}
          <div
            className={styles['rg-search-container']}
            onFocus={() => setSuggestionsOpen(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setSuggestionsOpen(false);
                setActiveSuggestion(-1);
              }
            }}
          >
            <div className={styles['rg-search']}>
              <form
                onSubmit={handleSearchSubmit}
                className={`${styles.beamSearchBar} ${styles['rg-search-bar']}`}
                role="search"
              >
                <SearchIcon />

                <input
                  type="text"
                  placeholder="Try “Honda City” or “2 BHK”"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setMatchingListings([]);
                    setActiveSuggestion(-1);
                    setSuggestionsOpen(true);
                    setSuggestionsLoading(false);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  className={styles.beamSearchInput}
                  aria-label="Search classifieds"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={suggestionsOpen && suggestions.length > 0}
                  aria-controls="home-search-suggestions"
                  aria-activedescendant={
                    activeSuggestion >= 0
                      ? `home-search-suggestion-${activeSuggestion}`
                      : undefined
                  }
                />

                {searchQuery && (
                  <button
                    type="button"
                    className={styles.clearSearchButton}
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setMatchingListings([]);
                      setActiveSuggestion(-1);
                    }}
                  >
                    ×
                  </button>
                )}

                <button
                  type="submit"
                  className={styles.beamSearchButton}
                >
                  Search
                </button>
              </form>
            </div>

            {suggestionsOpen && searchQuery.trim().length >= 2 && (
              <div
                className={styles.searchSuggestions}
                id="home-search-suggestions"
                role="listbox"
                aria-label="Search suggestions"
              >
                {suggestions.map((suggestion, index) => (
                  <button
                    key={`${suggestion.type}-${suggestion.label}`}
                    id={`home-search-suggestion-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    className={`${styles.searchSuggestion} ${
                      activeSuggestion === index ? styles.activeSuggestion : ''
                    }`}
                    onMouseEnter={() => setActiveSuggestion(index)}
                    onClick={() => navigateToSuggestion(suggestion)}
                  >
                    <span className={styles.suggestionType}>
                      {suggestion.type === 'category' ? 'Category' : 'Ad'}
                    </span>
                    <span>{suggestion.label}</span>
                  </button>
                ))}
                {suggestionsLoading && (
                  <p className={styles.suggestionsStatus}>Finding more matches…</p>
                )}
                {!suggestions.length && !suggestionsLoading && (
                  <p className={styles.suggestionsStatus}>
                    No suggestions yet. Press Search to see all results.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <CategoryDirectory />

      {/* Promotional banners */}
      {SHOW_HOME_PROMOTIONS && (
        <section className={styles.promoSection}>
          <div className={`container ${styles.promoItems}`}>
            {/* Banner 1 */}
            <div className={styles.wideBanner}>
              <div className={styles.bannerContent}>
                <img
                  src="/images/categories/building.jpg"
                  alt="Property value"
                  className={styles.bannerImage}
                />

                <div className={styles.bannerText}>
                  <h3>
                    Know Your Property Value Instantly with TruEstimate™
                  </h3>

                  <p>
                    Generate a TruEstimate™ report with reliable property
                    valuations and insights.
                  </p>
                </div>
              </div>

              <button className={styles.bannerBtn}>
                Get Your TruEstimate™ &rarr;
              </button>
            </div>

            {/* Banner 2 */}
            <div
              className={`${styles.wideBanner} ${styles.sellRentBanner}`}
            >
              <div className={styles.bannerContent}>
                <img
                  src="/images/categories/house.jpg"
                  alt="Sell your home"
                  className={styles.bannerImage}
                />

                <div className={styles.bannerText}>
                  <h3>Looking to sell or rent your home?</h3>

                  <p>
                    Reach more buyers or renters through an expert agent.
                  </p>
                </div>
              </div>

              <button className={styles.bannerBtnOutline}>
                Get started now &rarr;
              </button>
            </div>

            {/* Banner 3 */}
            <div className={styles.gridPromo}>
              <div className={styles.promoCard}>
                <div className={styles.promoCardContent}>
                  <div>
                    <h3>Book your perfect stay on Addsgo</h3>
                    <p>Introducing Holiday Homes!</p>
                  </div>

                  <button className={styles.promoCardBtn}>
                    Explore Now &rsaquo;
                  </button>
                </div>

                <img
                  src="/images/categories/bedroom.jpg"
                  alt="Holiday Homes"
                  className={styles.promoCardImage}
                />
              </div>

              <div className={styles.promoCard}>
                <div className={styles.promoCardContent}>
                  <div>
                    <h3>Discover Agents and Agencies!</h3>

                    <p>
                      Connect with our partners to find your ideal home!
                    </p>
                  </div>

                  <button className={styles.promoCardBtn}>
                    Browse Now &rsaquo;
                  </button>
                </div>

                <img
                  src="/images/categories/office.jpg"
                  alt="Agents"
                  className={styles.promoCardImage}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Trending Ads */}
      <section className={styles.listingsSection}>
        <div className="container">
          <div className={styles.sectionHeader}>
            <div>
              <h2 className={styles.sectionTitle}>
                Trending Ads
                {location && ` near ${location}`}
              </h2>
            </div>

            <Link
              href="/search"
              className={styles.viewAllLink}
            >
              View All Ads &rarr;
            </Link>
          </div>

          {/* Existing dashboard tabs */}
          <div
            style={{
              display: 'flex',
              gap: '10px',
              marginBottom: '20px',
              overflowX: 'auto',
              paddingBottom: '10px',
            }}
          >
            {searchTabs.map((tab) => (
              <button
                key={tab.slug}
                type="button"
                onClick={() => setDashboardTab(tab.slug)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '20px',
                  border: '1px solid var(--border-color)',
                  backgroundColor:
                    dashboardTab === tab.slug
                      ? 'var(--primary)'
                      : 'white',
                  color:
                    dashboardTab === tab.slug
                      ? 'white'
                      : 'var(--text-dark)',
                  cursor: 'pointer',
                  fontWeight: '600',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s ease',
                }}
              >
                {tab.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className={styles.loadingState}>
              <div className={styles.spinner}></div>
              <p>
                Loading {dashboardTab} listings...
              </p>
            </div>
          ) : error ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px',
                color: 'var(--error)',
                fontWeight: 'bold',
              }}
            >
              {error}
            </div>
          ) : listings.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px',
                color: 'var(--text-light)',
              }}
            >
              No listings found in this category. Be the first to place an ad!
            </div>
          ) : (
            <div className={styles.listingsGrid}>
              {listings.map((item) => (
                <div
                  key={item.id}
                  className="animate-fade-in"
                >
                  <ListingCard listing={item} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
