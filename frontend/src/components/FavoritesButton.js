'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';

import styles from './FavouriteButton.module.css';

export default function FavoriteButton({ listing }) {
  const { user } = useAuth();

  const {
    isFavorite,
    isPending,
    toggleFavorite,
    loading,
    error: loadError,
    refresh,
  } = useFavorites();

  const router = useRouter();
  const pathname = usePathname();

  const [error, setError] = useState('');

  const saved = isFavorite(listing.id);
  const busy = isPending(listing.id);

  const label = saved
    ? 'Remove from favorites'
    : 'Add to favorites';

  async function handleClick(event) {
    event.preventDefault();
    event.stopPropagation();

    setError('');

    if (!user) {
      const currentPage =
        pathname + window.location.search;

      router.push(
        `/login?redirect=${encodeURIComponent(currentPage)}`
      );

      return;
    }

    if (loadError) {
      refresh();
      return;
    }

    try {
      await toggleFavorite(listing);
    } catch (failure) {
      setError(
        failure.message ||
          'Could not update favorites. Please try again.'
      );
    }
  }

  return (
    <div className={styles.control}>
      <button
        type="button"
        className={`${styles.button} ${
          saved ? styles.saved : ''
        }`}
        onClick={handleClick}
        disabled={loading || busy}
        aria-pressed={saved}
        aria-busy={busy}
        aria-label={`${label}: ${listing.title}`}
        title={
          loadError
            ? 'Unable to load favorites. Click to retry.'
            : label
        }
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z"
          />
        </svg>
      </button>

      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}