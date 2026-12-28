'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useAuth } from './AuthContext';
import { api } from '../utils/api';

const FavoritesContext = createContext(null);

export function FavoritesProvider({ children }) {
  const { user, loading: authLoading } = useAuth();

  const userId = user?.id || null;

  const [state, setState] = useState({
    ownerId: null,
    items: [],
    loading: false,
    error: '',
  });

  const [pending, setPending] = useState(new Set());
  const [revision, setRevision] = useState(0);

  const requests = useRef(new Set());

  const refresh = useCallback(() => {
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!userId) return;

    let active = true;

    async function loadFavorites() {
      setState((previous) => ({
        ownerId: userId,
        items:
          previous.ownerId === userId
            ? previous.items
            : [],
        loading: true,
        error: '',
      }));

      try {
        const items = await api.getFavorites();

        if (active) {
          setState({
            ownerId: userId,
            items,
            loading: false,
            error: '',
          });
        }
      } catch (error) {
        if (active) {
          setState((previous) => ({
            ...previous,
            ownerId: userId,
            loading: false,
            error:
              error.message ||
              'Could not load your favorites.',
          }));
        }
      }
    }

    loadFavorites();

    return () => {
      active = false;
    };
  }, [userId, revision]);

  const owned = Boolean(
    userId && state.ownerId === userId
  );

  const favorites = owned ? state.items : [];

  const loading =
    authLoading ||
    Boolean(userId && (!owned || state.loading));

  const error = owned ? state.error : '';

  async function toggleFavorite(listing) {
    if (!userId) {
      throw new Error('Please sign in to save ads.');
    }

    if (loading || error) {
      throw new Error(
        error || 'Your saved ads are still loading.'
      );
    }

    const id = Number(listing.id);
    const requestKey = `${userId}:${id}`;

    if (requests.current.has(requestKey)) return;

    requests.current.add(requestKey);

    setPending((previous) => {
      const next = new Set(previous);
      next.add(requestKey);
      return next;
    });

    const saved = favorites.some(
      (item) => Number(item.id) === id
    );

    try {
      let favorite;

      if (saved) {
        await api.removeFavorite(id);
      } else {
        const response = await api.addFavorite(id);
        favorite = response.favorite;
      }

      setState((previous) => {
        if (previous.ownerId !== userId) {
          return previous;
        }

        return {
          ...previous,
          items: saved
            ? previous.items.filter(
                (item) => Number(item.id) !== id
              )
            : [
                favorite,
                ...previous.items.filter(
                  (item) => Number(item.id) !== id
                ),
              ],
        };
      });
    } finally {
      requests.current.delete(requestKey);

      setPending((previous) => {
        const next = new Set(previous);
        next.delete(requestKey);
        return next;
      });
    }
  }

  function isFavorite(id) {
    return favorites.some(
      (item) => Number(item.id) === Number(id)
    );
  }

  function isPending(id) {
    return pending.has(`${userId}:${Number(id)}`);
  }

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        loading,
        error,
        refresh,
        toggleFavorite,
        isFavorite,
        isPending,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const context = useContext(FavoritesContext);

  if (!context) {
    throw new Error(
      'useFavorites must be used inside FavoritesProvider'
    );
  }

  return context;
}