'use client';

import React from 'react';
import styles from './great-ui-diagonal-marquee-carousel.module.css';

const DEFAULT_CARDS = [
  {
    id: 'taj-mahal',
    url: '/images/landmarks/taj-mahal.jpg',
    title: 'Taj Mahal',
  },
  {
    id: 'karnataka-high-court',
    url: '/images/landmarks/karnataka-high-court.jpg',
    title: 'High Court of Karnataka',
  },
  {
    id: 'charminar',
    url: '/images/landmarks/charminar.jpg',
    title: 'Charminar, Hyderabad',
  },
  {
    id: 'india-gate',
    url: '/images/landmarks/india-gate.jpg',
    title: 'India Gate',
  },
  {
    id: 'chennai-central',
    url: '/images/landmarks/chennai-central.jpg',
    title: 'Chennai Central',
  },
];

const ROWS = [
  { direction: 'left', duration: 76, shift: -4, delay: -25 },
  { direction: 'right', duration: 91, shift: -12, delay: -39 },
  { direction: 'left', duration: 84, shift: -2, delay: -17 },
  { direction: 'right', duration: 97, shift: -15, delay: -52 },
  { direction: 'left', duration: 81, shift: -7, delay: -34 },
];

function LandmarkCard({ card }) {
  return (
    <div className={styles.imageCard}>
      <img
        src={card.url}
        alt=""
        aria-hidden="true"
        draggable="false"
      />
      <div className={styles.imageTint} />
    </div>
  );
}

function MarqueeRow({ cards, direction, duration, shift, delay }) {
  // A long group makes the diagonal scrolling seamless at wide screen sizes.
  const rowCards = [...cards, ...cards];

  const trackClassName = [
    styles.track,
    direction === 'right' ? styles.reverse : '',
  ]
    .filter(Boolean)
    .join(' ');

  const trackStyle = {
    '--row-duration': `${duration}s`,
    '--row-delay': `${delay}s`,
  };

  return (
    <div
      className={styles.row}
      style={{ '--row-shift': `${shift}vw` }}
    >
      <div className={trackClassName} style={trackStyle}>
        {[0, 1].map((copy) => (
          <div
            key={copy}
            className={styles.group}
            aria-hidden={copy === 1 ? 'true' : undefined}
          >
            {rowCards.map((card, index) => (
              <LandmarkCard
                key={`${copy}-${card.id}-${index}`}
                card={card}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DiagonalMarqueeCarousel({
  cards = DEFAULT_CARDS,
}) {
  return (
    <div className={styles.root} aria-hidden="true">
      <div className={styles.canvas}>
        {ROWS.map((row, index) => (
          <MarqueeRow
            key={index}
            cards={cards}
            direction={row.direction}
            duration={row.duration}
            shift={row.shift}
            delay={row.delay}
          />
        ))}
      </div>

      {/* Darkening layer keeps the headline and categories readable. */}
      <div className={styles.shade} />
    </div>
  );
}