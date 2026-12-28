'use client';

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from 'react';

const LOCATION_STORAGE_KEY = 'addsgo-browsing-location';
const LOCATION_EVENT = 'addsgo-location-change';
const LocationContext = createContext(null);

function subscribeToLocation(callback) {
  window.addEventListener(LOCATION_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(LOCATION_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getStoredLocation() {
  return window.localStorage.getItem(LOCATION_STORAGE_KEY) || '';
}

function getServerLocation() {
  return '';
}

export function LocationProvider({ children }) {
  const location = useSyncExternalStore(
    subscribeToLocation,
    getStoredLocation,
    getServerLocation
  );

  const setLocation = useCallback((value) => {
    const nextLocation = value.trim();
    window.localStorage.setItem(LOCATION_STORAGE_KEY, nextLocation);
    window.dispatchEvent(new Event(LOCATION_EVENT));
  }, []);

  return (
    <LocationContext.Provider value={{ location, setLocation }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
}
