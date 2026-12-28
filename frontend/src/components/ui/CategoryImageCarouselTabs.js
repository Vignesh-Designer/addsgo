import Link from 'next/link';
import styles from './CategoryImageCarouselTabs.module.css';

const CATEGORY_ART = {
  'property-for-rent': {
    image: '/images/categories/property-for-rent.png',
    theme: 'rent',
    alt: '3D apartment building with a for-rent sign',
  },
  'property-for-sale': {
    image: '/images/categories/property-for-sale.png',
    theme: 'sale',
    alt: '3D house with a for-sale sign',
  },
  'rooms-for-rent': {
    image: '/images/categories/rooms-for-rent.png',
    theme: 'rooms',
    alt: '3D furnished bedroom',
  },
  jobs: {
    image: '/images/categories/jobs.png',
    theme: 'jobs',
    alt: '3D briefcase and candidate profile',
  },
  classifieds: {
    image: '/images/categories/classifieds-lifestyle-tech.png',
    theme: 'classifieds',
    alt: 'Isometric collection of marketplace electronics, vehicles, furniture, and entertainment items',
  },
  community: {
    image: '/images/categories/community.png',
    theme: 'community',
    alt: '3D community members with chat bubbles',
  },
  'agriculture-items': {
    image: '/images/categories/agriculture-items.png',
    theme: 'agriculture',
    alt: '3D farm tractor with crops and produce',
  },
};

function CategoryIconCard({ category }) {
  const art = CATEGORY_ART[category.slug];
  const isCommunity = category.slug === 'community';

  return (
    <div
      className={`${styles.iconCard} ${styles.heroIconCard} ${
        isCommunity ? styles.communityCard : ''
      }`}
    >
      <Link
        href={`/search?category=${encodeURIComponent(category.slug)}`}
        className={styles.categoryMainLink}
        aria-label={`Browse all ${category.name}`}
      >
        <span
          className={`${styles.iconStage} ${art ? styles[art.theme] : ''}`}
          aria-hidden="true"
        >
          {art ? (
            <img
              src={art.image}
              alt=""
              className={styles.categoryIllustration}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          ) : (
            <span className={styles.categoryEmoji}>✨</span>
          )}
        </span>
        <span className={styles.categoryName}>{category.name}</span>
      </Link>
      {isCommunity && (
        <span className={styles.subcategoryLabel}>
          Freelancers
        </span>
      )}
    </div>
  );
}

export default function CategoryImageCarouselTabs({
  categories = [],
  variant = 'default',
}) {
  return (
    <nav
      className={`${styles.nav} ${variant === 'hero' ? styles.heroNav : ''}`}
      aria-label="Browse categories"
    >
      <div
        className={`${styles.tabList} ${variant === 'hero' ? styles.heroTabList : ''}`}
      >
        {categories.map((category) => (
          <CategoryIconCard key={category.slug} category={category} />
        ))}
      </div>
    </nav>
  );
}
