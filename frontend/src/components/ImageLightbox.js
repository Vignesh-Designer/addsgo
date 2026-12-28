'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './ImageLightbox.module.css';

export default function ImageLightbox({
  images,
  initialIndex = 0,
  alt,
  triggerClassName,
  imageClassName,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const triggerRef = useRef(null);
  const closeRef = useRef(null);
  const safeImages = Array.isArray(images)
    ? images.filter((image) => typeof image === 'string' && image)
    : [];
  const selectedIndex = Math.max(0, Math.min(initialIndex, safeImages.length - 1));

  const closeViewer = () => setIsOpen(false);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const trigger = triggerRef.current;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
      if (safeImages.length > 1 && event.key === 'ArrowLeft') {
        setCurrentIndex((index) => (index === 0 ? safeImages.length - 1 : index - 1));
      }
      if (safeImages.length > 1 && event.key === 'ArrowRight') {
        setCurrentIndex((index) => (index === safeImages.length - 1 ? 0 : index + 1));
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [isOpen, safeImages.length]);

  if (!safeImages.length) return null;

  const handleImageError = (event) => {
    if (event.currentTarget.dataset.fallbackApplied === 'true') return;
    event.currentTarget.dataset.fallbackApplied = 'true';
    event.currentTarget.src = '/placeholder-classified.svg';
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-label={`View ${alt} image ${selectedIndex + 1} full screen`}
        onClick={() => {
          setCurrentIndex(selectedIndex);
          setIsOpen(true);
        }}
      >
        <img
          src={safeImages[selectedIndex]}
          alt={alt}
          className={imageClassName}
          loading="lazy"
          onError={handleImageError}
        />
      </button>

      {isOpen && (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label={`${alt} photo viewer`}
          onClick={closeViewer}
        >
          <button
            ref={closeRef}
            type="button"
            className={`${styles.control} ${styles.closeButton}`}
            onClick={closeViewer}
            aria-label="Close image viewer"
          >
            &times;
          </button>
          {safeImages.length > 1 && (
            <button
              type="button"
              className={`${styles.control} ${styles.previousButton}`}
              onClick={(event) => {
                event.stopPropagation();
                setCurrentIndex((index) => (index === 0 ? safeImages.length - 1 : index - 1));
              }}
              aria-label="Show previous image"
            >
              &#10094;
            </button>
          )}
          <img
            src={safeImages[currentIndex]}
            alt={`${alt}, photo ${currentIndex + 1} of ${safeImages.length}`}
            className={styles.viewerImage}
            onClick={(event) => event.stopPropagation()}
            onError={handleImageError}
          />
          {safeImages.length > 1 && (
            <>
              <button
                type="button"
                className={`${styles.control} ${styles.nextButton}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setCurrentIndex((index) => (index === safeImages.length - 1 ? 0 : index + 1));
                }}
                aria-label="Show next image"
              >
                &#10095;
              </button>
              <span className={styles.counter} aria-live="polite">
                {currentIndex + 1} / {safeImages.length}
              </span>
            </>
          )}
        </div>
      )}
    </>
  );
}
