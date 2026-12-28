'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import styles from './AboutCarousel.module.css';

const slides = [
  {
    image: '/images/categories/building.jpg',
    alt: 'Building available in the property listings',
    label: 'Find your next chapter',
    title: 'A place to call home.',
    category: 'Homes & rooms',
    color: 'saffron',
  },
  {
    image: '/images/categories/motorcycle.jpg',
    alt: 'Motorcycle available in the vehicle listings',
    label: 'Make every mile count',
    title: 'Your next ride is out there.',
    category: 'Cars & vehicles',
    color: 'blue',
  },
  {
    image: '/images/categories/engineer.jpg',
    alt: 'Professional representing career opportunities',
    label: 'Open a new door',
    title: 'Bring your next big idea to life.',
    category: 'Jobs & careers',
    color: 'green',
  },
  {
    image: '/images/categories/tutor.jpg',
    alt: 'Tutor offering learning support',
    label: 'Good things grow together',
    title: 'Meet the people who make it happen.',
    category: 'Local services',
    color: 'violet',
  },
  {
    image: '/images/categories/combine-harvester.jpg',
    alt: 'Combine harvester available in the agriculture listings',
    label: 'Made for the work ahead',
    title: 'Find the right tools for the land.',
    category: 'Agriculture',
    color: 'orange',
  },
];

export default function AboutCarousel() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return undefined;

    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [paused]);

  const showSlide = (index) => {
    setActiveSlide((index + slides.length) % slides.length);
  };

  const slide = slides[activeSlide];

  return (
    <section
      className={`${styles.carousel} ${styles[slide.color]}`}
      aria-label="Discover what you can find on Addsgo"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className={styles.imageLayer} key={slide.image}>
        <Image
          src={slide.image}
          alt={slide.alt}
          fill
          priority
          sizes="(max-width: 760px) 100vw, 52vw"
        />
      </div>
      <div className={styles.scrim} />
      <div className={styles.content} aria-live="polite" aria-atomic="true">
        <span className={styles.kicker}>
          <span className={styles.pulse} aria-hidden="true" />
          {slide.label}
        </span>
        <h2>{slide.title}</h2>
        <span className={styles.category}>{slide.category}</span>
      </div>

      <div className={styles.controls}>
        <button
          className={styles.arrow}
          type="button"
          aria-label="Previous slide"
          onClick={() => showSlide(activeSlide - 1)}
        >
          <span aria-hidden="true">←</span>
        </button>
        <div className={styles.dots} role="group" aria-label="Choose a slide">
          {slides.map((item, index) => (
            <button
              key={item.category}
              className={`${styles.dot} ${index === activeSlide ? styles.selectedDot : ''}`}
              type="button"
              aria-label={`Show slide ${index + 1}: ${item.category}`}
              aria-current={index === activeSlide ? 'true' : undefined}
              onClick={() => showSlide(index)}
            />
          ))}
        </div>
        <button
          className={styles.arrow}
          type="button"
          aria-label="Next slide"
          onClick={() => showSlide(activeSlide + 1)}
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
