
'use client';

import React, { useRef, useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { useLocation } from '../context/LocationContext';
import styles from './Header.module.css';
import { MAIN_CATEGORIES } from '../data/categories';
import indianRegions from '../data/indian-regions.json';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { location, setLocation } = useLocation();
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationDraft, setLocationDraft] = useState('');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationUserId, setNotificationUserId] = useState(null);
  const locationWrapperRef = useRef(null);
  const userMenuRef = useRef(null);
  const userMenuTriggerRef = useRef(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    const refreshUnreadCount = async () => {
      try {
        const count = await api.getNotificationUnreadCount();
        if (active) {
          setUnreadNotifications(count);
          setNotificationUserId(userId);
        }
      } catch (error) {
        console.error('Error loading notification count:', error);
      }
    };

    window.addEventListener('addsgo-notifications-updated', refreshUnreadCount);
    refreshUnreadCount();
    const intervalId = window.setInterval(refreshUnreadCount, 60000);
    return () => {
      active = false;
      window.removeEventListener('addsgo-notifications-updated', refreshUnreadCount);
      window.clearInterval(intervalId);
    };
  }, [userId, pathname]);
  const visibleUnreadNotifications = notificationUserId === userId
    ? unreadNotifications
    : 0;

  useEffect(() => {
    if (!locationPickerOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!locationWrapperRef.current?.contains(event.target)) {
        setLocationPickerOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setLocationPickerOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [locationPickerOpen]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!userMenuRef.current?.contains(event.target)) {
        setUserMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
        userMenuTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [userMenuOpen]);

  const applyLocation = (value) => {
    const nextLocation = value.trim();
    setLocation(nextLocation);
    setLocationDraft(nextLocation);
    setLocationPickerOpen(false);

    if (pathname === '/search') {
      const params = new URLSearchParams(window.location.search);
      if (nextLocation) {
        params.set('location', nextLocation);
      } else {
        params.delete('location');
      }
      const query = params.toString();
      router.push(`/search${query ? `?${query}` : ''}`);
    }
  };

  const handlePostAdClick = () => {
    if (!user) {
      router.push('/login?redirect=/post-ad');
    } else {
      router.push('/post-ad');
    }
  };

  const [categories, setCategories] = useState(MAIN_CATEGORIES);

  // Load categories from the backend.
  useEffect(() => {
    let isMounted = true;

    async function loadCategories() {
      try {
        const data = await api.getCategories();

        if (!isMounted || !Array.isArray(data)) {
          return;
        }

        const parents = data.filter(
          (category) => !category.parent_id
        );

        if (parents.length > 0) {
          const mapped = parents.map((category) => ({
            ...category,
            showBadge: category.slug === 'property-for-rent',
          }));

          setCategories(mapped);
        }
      } catch (error) {
        console.error(
          'Error loading sub-navbar categories:',
          error
        );
      }
    }

    loadCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <header className={styles.header}>
      {/* Main navbar */}
      <div className={styles.navBar}>
        {/* LEFT: Logo and location */}
        <div className={styles.leftSection}>
          <Link href="/" className={styles.logo} aria-label="Addsgo home">
            <Image
              src="/images/brand/addsgo-logo-header-aligned-footer-green.png"
              alt="Addsgo"
              width={3084}
              height={768}
              priority
              className={styles.logoImage}
            />
          </Link>

          <div className={styles.locationWrapper} ref={locationWrapperRef}>
            <button
              type="button"
              className={styles.locationTrigger}
              aria-expanded={locationPickerOpen}
              aria-haspopup="dialog"
              aria-label={`Browsing location: ${location || 'All India'}`}
              onClick={() => {
                setLocationDraft(location);
                setLocationPickerOpen((open) => !open);
              }}
            >
              <svg
                className={styles.locationIcon}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"
                />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span className={styles.locationText}>
                {location || 'All India'}
              </span>
              <span className={styles.locationChevron} aria-hidden="true" />
            </button>

            {locationPickerOpen && (
              <div
                className={styles.locationPopover}
                role="dialog"
                aria-label="Choose browsing location"
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    applyLocation(locationDraft);
                  }}
                >
                  <label
                    className={styles.locationPrompt}
                    htmlFor="header-location-search"
                  >
                    Choose a state or union territory
                  </label>
                  <input
                    id="header-location-search"
                    type="search"
                    list="addsgo-location-suggestions"
                    className={styles.locationInput}
                    placeholder="Select a state or type a city/locality"
                    value={locationDraft}
                    onChange={(event) => setLocationDraft(event.target.value)}
                    autoFocus
                  />
                  <datalist id="addsgo-location-suggestions">
                    {indianRegions.map((region) => (
                      <option key={region} value={region} />
                    ))}
                  </datalist>
                  <button
                    type="submit"
                    className={styles.applyLocationBtn}
                    disabled={!locationDraft.trim()}
                  >
                    Apply location
                  </button>
                </form>
                <button
                  type="button"
                  className={styles.allIndiaBtn}
                  onClick={() => applyLocation('')}
                >
                  Browse all India
                </button>
                <p className={styles.locationHint}>
                  Your browsing location filters listings. It does not change
                  the location on any ad.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CENTER: Account shortcuts */}
        <nav
          className={styles.centerSection}
          aria-label="Account shortcuts"
        >
          <Link
  href="/"
  className={styles.iconLink}
  aria-label="Home"
  aria-current={pathname === '/' ? 'page' : undefined}
>
  <svg
    className={styles.iconSvg}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 10.5 12 3l9 7.5M5.25 9v11.25h4.5V15h4.5v5.25h4.5V9"
    />
  </svg>
  <span>Home</span>
</Link>
          {/* Notifications */}
          <Link
            href={user ? '/notifications' : '/login?redirect=/notifications'}
            className={styles.iconLink}
            aria-label={`Notifications${visibleUnreadNotifications ? `, ${visibleUnreadNotifications} unread` : ''}`}
            aria-current={pathname === '/notifications' ? 'page' : undefined}
          >
            <svg
              className={styles.iconSvg}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
              />
            </svg>
            <span>Notifications</span>
            {visibleUnreadNotifications > 0 && (
              <span className={styles.notificationBadge}>
                {visibleUnreadNotifications > 99 ? '99+' : visibleUnreadNotifications}
              </span>
            )}
          </Link>

          {/* Favorites */}
          <Link
            href="/favorites"
            className={styles.iconLink}
            aria-label="Favorites"
          >
            <svg
              className={styles.iconSvg}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
              />
            </svg>
            <span>Favorites</span>
          </Link>

          {/* Support */}
          <Link
            href={user ? '/support' : '/login?redirect=/support'}
            className={styles.iconLink}
            aria-label="Support"
            aria-current={pathname === '/support' ? 'page' : undefined}
          >
            <svg
              className={styles.iconSvg}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M20.25 8.511c.084.29.125.597.125.908v3.067c0 1.693-.972 3.223-2.508 3.96l-.827.397L17 20.25l-3.411-1.365-.827-.397a6.223 6.223 0 0 1-2.508-3.96v-3.067c0-.311.042-.619.125-.908m9.176 0A8.967 8.967 0 0 0 12 3.75a8.967 8.967 0 0 0-8.25 4.761m16.5 0A8.966 8.966 0 0 1 12 13.25a8.966 8.966 0 0 1-8.25-4.989m0 0A8.967 8.967 0 0 1 12 3.75a8.967 8.967 0 0 1 8.25 4.761"
              />
            </svg>
            <span>Support</span>
          </Link>

          {/* My Ads */}
          <Link
            href="/profile"
            className={styles.iconLink}
          >
            <svg
              className={styles.iconSvg}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm0 5.25h.007v.008H3.75V12Zm0 5.25h.007v.008H3.75v-.008Z"
              />
            </svg>
            <span>My Ads</span>
          </Link>
        </nav>

        {/* RIGHT: Login/Profile and Place Your Ad */}
        <div className={styles.rightSection}>
          {loading ? (
            <span
              className={styles.profileLoading}
              aria-label="Loading account"
            />
          ) : user ? (
            <div className={styles.userMenu} ref={userMenuRef}>
              <button
                ref={userMenuTriggerRef}
                type="button"
                className={styles.userProfile}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-controls="account-menu"
                onClick={() => setUserMenuOpen((open) => !open)}
              >
                <span
                  className={styles.avatar}
                  aria-hidden="true"
                >
                  {(user.full_name || user.name || 'User')
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0] || '')
                    .join('')
                    .toUpperCase() || 'U'}
                </span>

                <span className={styles.profileName}>
                  {(user.full_name || user.name || 'User')
                    .trim()
                    .split(/\s+/)[0]}
                  {(user.full_name || user.name || '')
                    .trim()
                    .split(/\s+/).length > 1
                    ? '...'
                    : ''}
                </span>

                <svg
                  className={styles.profileChevron}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m19.5 8.25-7.5 7.5-7.5-7.5"
                  />
                </svg>
              </button>

              <div
                id="account-menu"
                className={`${styles.dropdown} ${userMenuOpen ? styles.dropdownOpen : ''}`}
                role="menu"
                aria-label="Account menu"
                aria-hidden={!userMenuOpen}
              >
                {user.role === 'admin' && (
                  <Link
                    href="/admin-portal"
                    className={styles.dropdownItem}
                    role="menuitem"
                    tabIndex={userMenuOpen ? 0 : -1}
                    onClick={() => setUserMenuOpen(false)}
                    style={{
                      fontWeight: 'bold',
                      color: 'var(--primary)',
                    }}
                  >
                    Admin Portal
                  </Link>
                )}

                <Link
                  href="/profile"
                  className={styles.dropdownItem}
                  role="menuitem"
                  tabIndex={userMenuOpen ? 0 : -1}
                  onClick={() => setUserMenuOpen(false)}
                >
                  My Ads
                </Link>

                <div className={styles.divider} />

                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    logout();
                  }}
                  className={styles.dropdownItem}
                  role="menuitem"
                  tabIndex={userMenuOpen ? 0 : -1}
                  style={{ color: 'var(--error)' }}
                >
                  Logout
                </button>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className={styles.loginLink}
            >
              Login
            </Link>
          )}

          <button
            type="button"
            onClick={handlePostAdClick}
            className={styles.postAdBtn}
          >
            Place Your Ad
          </button>
        </div>
      </div>

      {/* Original secondary category navbar: hidden on homepage */}
      {pathname !== '/' && (
        <nav
          className={styles.subNavbar}
          aria-label="Browse categories"
        >
          <div className={styles.subNavbarContent}>
            {categories.map((category) => (
              <Link
                href={`/search?category=${category.slug}`}
                key={category.slug}
                className={styles.subLink}
              >
                {category.name}

                {category.showBadge && (
                  <span className={styles.newBadge}>
                    NEW
                  </span>
                )}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
