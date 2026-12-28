import Link from 'next/link';
import styles from './page.module.css';

export const metadata = {
  title: 'Contact Addsgo | Help & Support',
  description: 'Find help with your Addsgo account, ads, and marketplace experience.',
};

const helpTopics = [
  {
    number: '01',
    title: 'Your account',
    description: 'Get help signing in, managing your profile, or updating your contact details.',
  },
  {
    number: '02',
    title: 'Your ads',
    description: 'Ask about posting, editing, review status, or an ad that needs attention.',
  },
  {
    number: '03',
    title: 'Using Addsgo',
    description: 'Get guidance on finding listings, contacting sellers, and using your favourites.',
  },
];

export default function ContactPage() {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.hero}>
          <span className={styles.eyebrow}>WE&apos;RE HERE TO HELP</span>
          <h1>Let&apos;s get you to the right place.</h1>
          <p>
            Have a question about an ad or your account? Start a support
            conversation and our team can help you from there.
          </p>
          <Link className={styles.primaryAction} href="/support">
            Go to support <span aria-hidden="true">→</span>
          </Link>
          <span className={styles.heroMark} aria-hidden="true">?</span>
        </section>

        <section className={styles.content} aria-labelledby="topics-title">
          <div className={styles.sectionIntro}>
            <span className={styles.eyebrow}>HOW CAN WE HELP?</span>
            <h2 id="topics-title">Choose a topic to get started.</h2>
            <p>
              Support conversations are connected to your Addsgo account, so
              please sign in before contacting the team. If you are signed out,
              we&apos;ll take you to login and bring you back to support.
            </p>
          </div>
          <div className={styles.topicList}>
            {helpTopics.map((topic) => (
              <article className={styles.topic} key={topic.number}>
                <span className={styles.topicNumber}>{topic.number}</span>
                <div>
                  <h3>{topic.title}</h3>
                  <p>{topic.description}</p>
                </div>
                <span className={styles.topicArrow} aria-hidden="true">↗</span>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.bottom}>
          <div>
            <h2>Looking for a quick answer?</h2>
            <p>Visit the support page to browse common questions or message the support team.</p>
          </div>
          <div className={styles.bottomActions}>
            <Link className={styles.secondaryAction} href="/support">Visit support</Link>
            <Link className={styles.textAction} href="/about">More about Addsgo</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
