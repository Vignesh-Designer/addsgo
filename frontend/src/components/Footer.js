
import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './Footer.module.css';
import { MAIN_CATEGORIES } from '../data/categories';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          {/* Fixed: Added ${} around styles.logoColumn so the CSS module applies */}
          <div className={`${styles.column} ${styles.logoColumn}`}>
            <div className={styles.logo}>
              <Image
                src="/images/brand/addsgo-footer-logo.png"
                alt="Addsgo logo"
                width={444}
                height={150}
                className={styles.logoImage}
              />
            </div>
            <p className={styles.tagline}>
              India&apos;s favorite classifieds platform. Sell, buy, rent, and find jobs in minutes.
            </p>
          </div>

          <div className={styles.column}>
            <h4>Popular Categories</h4>
            <ul>
              {MAIN_CATEGORIES.map(category => (
                <li key={category.slug}>
                  <Link href={`/search?category=${category.slug}`}>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.column}>
            <h4>Company</h4>
            <ul>
              {/* Updated to use Next.js Link and point to /about */}
              <li><Link href="/about">About Us</Link></li>
              <li><Link href="/contact">Contact Us</Link></li>
              <li><Link href="/legal#terms-of-use">Terms of Use</Link></li>
              <li><Link href="/legal#privacy-policy">Privacy Policy</Link></li>
            </ul>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <div className={styles.copyright}>
            &copy; {new Date().getFullYear()} Addsgo. All rights reserved.
          </div>
          <div className={styles.socials}>
            <a href="#" className={styles.socialLink}>𝕏</a>
            <a href="#" className={styles.socialLink}>ⓕ</a>
            <a href="#" className={styles.socialLink}>ⓘ</a>
            <a href="#" className={styles.socialLink}>Ⓨ</a>
          </div>
        </div>
      </div>
    </footer>
  );
}