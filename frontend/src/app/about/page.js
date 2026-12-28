import Image from 'next/image';
import Link from 'next/link';
import AboutCarousel from './AboutCarousel';
import styles from './page.module.css';

export const metadata = {
  title: 'About Addsgo | Local Finds, New Possibilities',
  description:
    'Learn about Addsgo, a marketplace for discovering and sharing listings across India.',
};

const discoveryCategories = [
  { title: 'Find a place to call home', description: 'Explore homes, apartments, and rooms for rent or sale.', image: '/images/categories/house.jpg', slug: 'property-for-rent', label: 'Homes & rooms' },
  { title: 'Find your next ride', description: 'Browse cars, bikes, boats, and useful vehicle accessories.', image: '/images/categories/boat.jpg', slug: 'classifieds', label: 'Vehicles' },
  { title: 'Take your next career step', description: 'Discover roles across industries, skills, and experience levels.', image: '/images/categories/chef.jpg', slug: 'jobs', label: 'Jobs & careers' },
  { title: 'Give good things a new home', description: 'Find everyday essentials, electronics, furniture, and more.', image: '/images/categories/phone.jpg', slug: 'classifieds', label: 'Everyday finds' },
  { title: 'Find help close to home', description: 'Connect with tutors, tradespeople, and independent providers.', image: '/images/categories/repair.jpg', slug: 'community', label: 'Local services' },
  { title: 'Get ready for the growing season', description: 'Explore equipment and tools for farms of every size.', image: '/images/categories/tractor.jpg', slug: 'agriculture-items', label: 'Agriculture' },
];

const principles = [
  {
    number: '01',
    title: 'Discovery should feel simple',
    description: 'Clear categories help you get from a broad search to the kind of listing you actually need.',
  },
  {
    number: '02',
    title: 'Every listing has a next step',
    description: 'Whether you are looking or posting, Addsgo helps bring people and useful opportunities together.',
  },
  {
    number: '03',
    title: 'Local connections matter',
    description: 'A nearby find, a new home, or a promising role can make a real difference in everyday life.',
  },
  {
    number: '04',
    title: 'Every community has its own story',
    description: 'From a first job to a trusted local service, the most useful opportunities are the ones that fit real lives.',
  },
];

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}><span className={styles.eyebrowSpark} aria-hidden="true">✦</span> ABOUT ADDSGO</span>
          <h1>Big possibilities can start with a simple find.</h1>
          <p>
            A new home. A better ride. Work you love. Or that one thing you
            didn&apos;t know you needed. Addsgo brings the people, listings, and
            opportunities of everyday life together in one place.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryAction} href="/search">
              Explore listings <span aria-hidden="true">&rarr;</span>
            </Link>
            <Link className={styles.secondaryAction} href="/post-ad">
              Post an ad
            </Link>
          </div>
        </div>

        <div className={styles.imageComposition}>
          <AboutCarousel />
        </div>
      </section>

      <section className={styles.intro}>
        <div className={styles.introLabel}>A MARKETPLACE WITH ROOM FOR MORE</div>
        <div className={styles.introBody}>
          <h2>Life doesn&apos;t fit in one category. Neither should your search.</h2>
          <p>
            The things we look for change from one day to the next. Addsgo
            makes it easier to explore a wide range of listings, compare what
            matters, and take the next step when something feels right.
          </p>
          <div className={styles.introHighlights}>
            <span><b aria-hidden="true">↗</b> Discover something useful</span>
            <span><b aria-hidden="true">♡</b> Save what catches your eye</span>
            <span><b aria-hidden="true">＋</b> Share what you have</span>
          </div>
        </div>
      </section>

      <section className={styles.discover} aria-labelledby="discover-title">
        <div className={styles.discoverHeading}>
          <div>
            <span className={styles.eyebrow}>A WORLD OF LOCAL FINDS</span>
            <h2 id="discover-title">Whatever you&apos;re looking for, start here.</h2>
          </div>
          <Link href="/search" className={styles.textLink}>Explore everything <span aria-hidden="true">↗</span></Link>
        </div>
        <div className={styles.discoveryGrid}>
          {discoveryCategories.map((category, index) => (
            <Link
              className={styles.discoveryCard}
              href={`/search?category=${encodeURIComponent(category.slug)}`}
              key={category.title}
              style={{ '--card-index': index }}
            >
              <div className={styles.discoveryImage}>
                <Image src={category.image} alt="" fill sizes="(max-width: 650px) 100vw, (max-width: 1000px) 50vw, 33vw" />
                <span className={styles.discoveryLabel}>{category.label}</span>
              </div>
              <div className={styles.discoveryCopy}>
                <h3>{category.title}</h3>
                <p>{category.description}</p>
                <span className={styles.cardArrow} aria-hidden="true">↗</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.steps} aria-labelledby="steps-title">
        <div className={styles.stepsIntro}>
          <span className={styles.eyebrow}>THOUGHTFULLY SIMPLE</span>
          <h2 id="steps-title">From “just looking” to “found it.”</h2>
          <p>Getting started is easy. The next step is yours.</p>
        </div>
        <div className={styles.stepsGrid}>
          <article className={styles.stepCard}>
            <span className={styles.stepNumber}>01</span>
            <span className={styles.stepIcon} aria-hidden="true">⌕</span>
            <h3>Explore</h3>
            <p>Search by what you need, browse categories, and narrow down the possibilities.</p>
          </article>
          <article className={styles.stepCard}>
            <span className={styles.stepNumber}>02</span>
            <span className={styles.stepIcon} aria-hidden="true">✦</span>
            <h3>Find your fit</h3>
            <p>Compare the details, save your favourites, and find the listing that feels right.</p>
          </article>
          <article className={styles.stepCard}>
            <span className={styles.stepNumber}>03</span>
            <span className={styles.stepIcon} aria-hidden="true">↗</span>
            <h3>Make a connection</h3>
            <p>Reach out about a listing, or share your own with people looking for it.</p>
          </article>
        </div>
      </section>

      <section className={styles.principles} aria-labelledby="principles-title">
        <div className={styles.sectionHeading}>
          <span className={styles.eyebrow}>WHAT WE BELIEVE</span>
          <h2 id="principles-title">A better marketplace feels human.</h2>
          <p className={styles.principlesIntro}>Good experiences come from making the useful things easy to find—and giving people a clear way to move forward.</p>
        </div>
        <div className={styles.principleList}>
          {principles.map((principle) => (
            <article className={styles.principle} key={principle.number}>
              <span className={styles.principleNumber}>{principle.number}</span>
              <div>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </div>
              <span className={styles.principleArrow} aria-hidden="true">&#8599;</span>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.closing}>
        <div>
          <span className={styles.eyebrow}>YOUR NEXT CHAPTER COULD BE ONE CLICK AWAY</span>
          <h2>Go on. See what you find.</h2>
          <p>Explore what&apos;s nearby—or post something and let the right people find you.</p>
        </div>
        <div className={styles.closingActions}>
          <Link className={styles.closingAction} href="/search">
            Start exploring <span aria-hidden="true">&rarr;</span>
          </Link>
          <Link className={styles.closingSecondary} href="/post-ad">Share a listing</Link>
        </div>
      </section>
    </div>
  );
}