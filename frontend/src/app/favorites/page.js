'use client';

import Link from 'next/link';

import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';

import ListingCard from '../../components/ListingCard';
import FavoriteButton from '../../components/FavoritesButton';

import styles from './page.module.css';

export default function FavoritesPage() {
  const { user } = useAuth();

  const {
    favorites,
    loading,
    error,
    refresh,
  } = useFavorites();

  const available = favorites.filter(
    (item) => item.available
  );

  const unavailable = favorites.filter(
    (item) => !item.available
  );

  return (
    <div className={styles.page}>
      <div className="container">
        <div className={styles.heading}>
          <div>
            <h1>Your favorites</h1>

            <p>
              Keep the ads you love together, ready when
              you need them.
            </p>
          </div>

          <Link href="/search" className={styles.browse}>
            Browse ads →
          </Link>
        </div>

        {loading ? (
          <div className={styles.state} role="status">
            Loading your saved ads…
          </div>
        ) : !user ? (
          <div className={styles.state}>
            <h2>Save your favorite ads</h2>

            <p>
              Sign in, then tap the heart on any ad.
              Your saved ads will appear here.
            </p>

            <Link
              className={styles.primary}
              href="/login?redirect=%2Ffavorites"
            >
              Sign in to view favorites
            </Link>
          </div>
        ) : error ? (
          <div className={styles.state} role="alert">
            <h2>Could not load your favorites</h2>

            <p>{error}</p>

            <button
              type="button"
              className={styles.primary}
              onClick={refresh}
            >
              Try again
            </button>
          </div>
        ) : !favorites.length ? (
          <div className={styles.state}>
            <span
              className={styles.heart}
              aria-hidden="true"
            >
              ♡
            </span>

            <h2>No favorites yet</h2>

            <p>
              Tap the heart on an ad to save it here.
            </p>

            <Link
              className={styles.primary}
              href="/search"
            >
              Explore ads
            </Link>
          </div>
        ) : (
          <>
            <p className={styles.count} role="status">
              {favorites.length} saved{' '}
              {favorites.length === 1 ? 'ad' : 'ads'}
            </p>

            <div className={styles.grid}>
              {available.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                />
              ))}
            </div>

            {unavailable.length > 0 && (
              <section className={styles.unavailable}>
                <h2>Unavailable ads</h2>

                <p>
                  These ads have expired or been removed.
                  You can remove them from your favorites.
                </p>

                <div className={styles.grid}>
                  {unavailable.map((listing) => (
                    <article
                      key={listing.id}
                      className={styles.unavailableCard}
                    >
                      <h3>{listing.title}</h3>

                      <p>
                        This ad can no longer be viewed.
                      </p>

                      <FavoriteButton listing={listing} />
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
