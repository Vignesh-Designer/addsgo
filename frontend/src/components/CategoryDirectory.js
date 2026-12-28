import Link from 'next/link';

import { CATEGORY_TREE } from '../data/categories';

import styles from './CategoryDirectory.module.css';

export default function CategoryDirectory() {
  return (
    <section
      className={styles.directory}
      aria-labelledby="all-categories-title"
    >
      <div className="container">
        <h2 id="all-categories-title">
          Browse all categories
        </h2>

        <p>
          Find exactly what you need. Choose a category
          to see all its subcategories.
        </p>

        <div className={styles.grid}>
          {[0, 1].map((column) => (
            <div
              key={column}
              className={styles.column}
            >
              {CATEGORY_TREE.filter(
                (_, index) => index % 2 === column
              ).map((category) => (
                <details
                  key={category.slug}
                  className={styles.group}
                >
                  <summary>
                    {category.name}

                    <span className={styles.count}>
                      {category.subcategories.length}
                    </span>
                  </summary>

                  <div className={styles.links}>
                    <Link
                      className={styles.allLink}
                      href={`/search?category=${category.slug}`}
                    >
                      View all {category.name} →
                    </Link>

                    {category.subcategories.map((child) =>
                      child.subcategories ? (
                        <div
                          key={child.slug}
                          className={styles.nestedGroup}
                        >
                          <Link
                            className={styles.allLink}
                            href={`/search?category=${child.slug}`}
                          >
                            {child.name} →
                          </Link>

                          <div className={styles.nestedLinks}>
                            {child.subcategories.map((type) => (
                              <Link
                                key={type.slug}
                                href={`/search?category=${type.slug}`}
                              >
                                {type.name}
                              </Link>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <Link
                          key={child.slug}
                          href={`/search?category=${child.slug}`}
                        >
                          {child.name}
                        </Link>
                      )
                    )}
                  </div>
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
