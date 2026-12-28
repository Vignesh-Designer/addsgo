import Link from 'next/link';
import styles from './page.module.css';

export const metadata = {
  title: 'Terms of Use & Privacy Policy | Addsgo',
  description: 'Read the terms for using Addsgo and learn how account and listing information is handled.',
};

export default function LegalPage() {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.hero}>
          <span className={styles.eyebrow}>THE IMPORTANT DETAILS</span>
          <h1>Terms &amp; Privacy</h1>
          <p>
            These guidelines explain the basics of using Addsgo and how
            information is handled when you use the marketplace.
          </p>
          <p className={styles.notice}>
            Please read this page carefully. It is general product information,
            not legal advice. Have a qualified legal professional review it for
            your specific business and applicable requirements before relying
            on it as a final legal policy.
          </p>
          <nav className={styles.contents} aria-label="On this page">
            <a href="#terms-of-use">Terms of Use</a>
            <a href="#privacy-policy">Privacy Policy</a>
          </nav>
        </header>

        <article className={styles.document}>
          <section id="terms-of-use" className={styles.section}>
            <span className={styles.sectionNumber}>01</span>
            <div className={styles.sectionContent}>
              <h2>Terms of Use</h2>
              <p className={styles.updated}>Last updated: October 26, 2026</p>
              <p>
                Addsgo provides an online marketplace where people can browse
                and post listings, including property, vehicles, jobs,
                services, agriculture equipment, and other goods. By using the
                site, you agree to use it lawfully and follow these terms.
              </p>

              <h3>Accounts and eligibility</h3>
              <p>
                Keep your account information accurate and protect your sign-in
                credentials. You are responsible for activity carried out
                through your account. Contact Addsgo through the
                <Link href="/contact"> Contact Us page</Link> if you believe
                your account has been used without permission.
              </p>

              <h3>Listings and user content</h3>
              <ul>
                <li>Provide accurate, current details and use the correct category.</li>
                <li>Only post content and images you have the right to use.</li>
                <li>Do not post unlawful, deceptive, discriminatory, or materially misleading content.</li>
                <li>Do not list prohibited, stolen, counterfeit, or unsafe goods or services.</li>
                <li>Do not use Addsgo to spam, harass, impersonate, or defraud others.</li>
              </ul>
              <p>
                You retain rights to content you submit. You give Addsgo
                permission to host, display, and format that content as needed
                to operate and promote the listing and marketplace. Avoid
                putting sensitive personal information in a public listing.
              </p>

              <h3>Marketplace transactions</h3>
              <p>
                Addsgo provides listing and communication features; unless a
                specific feature says otherwise, buyers and sellers arrange
                transactions directly with each other. Check the item, service,
                seller, price, and terms before paying or sharing personal
                information. Addsgo does not guarantee the quality, safety,
                legality, availability, or accuracy of user listings or the
                completion of a transaction.
              </p>

              <h3>Review, availability, and account action</h3>
              <p>
                Listings may be reviewed before publication. Addsgo may
                restrict, remove, or decline content that violates these terms
                or creates risk for users or the service. The site and its
                features may change or be unavailable at times.
              </p>

              <h3>Questions and changes</h3>
              <p>
                We may update these terms as the service changes. The updated
                date above indicates the latest revision. Continued use of
                Addsgo after an update means you accept the revised terms,
                where permitted by applicable law. For questions, visit
                <Link href="/contact"> Contact Us</Link>.
              </p>
            </div>
          </section>

          <section id="privacy-policy" className={styles.section}>
            <span className={styles.sectionNumber}>02</span>
            <div className={styles.sectionContent}>
              <h2>Privacy Policy</h2>
              <p className={styles.updated}>Last updated: October 26, 2026</p>
              <p>
                This section describes the types of information that may be
                handled when you use Addsgo and why it is needed to provide
                marketplace features.
              </p>

              <h3>Information you provide</h3>
              <ul>
                <li>Account details such as your name, email address, and phone number.</li>
                <li>Listing information, descriptions, location, photos, and category-specific details.</li>
                <li>Messages and information you send to support or other users.</li>
                <li>Saved listings and account preferences, such as your selected location.</li>
              </ul>

              <h3>How information is used</h3>
              <p>
                Information is used to create and manage accounts, publish and
                display listings, enable user communication, provide support,
                protect the service, and meet applicable legal obligations.
                Some information in a listing is visible to other users. Your
                contact details may be displayed according to the visibility
                settings and features you choose.
              </p>

              <h3>Sharing and service providers</h3>
              <p>
                Information may be shared with other users when required to
                operate a listing or communication feature, with providers that
                help operate the service, or when disclosure is required to
                address safety, legal, or security obligations. Addsgo does not
                ask you to publish passwords, one-time passcodes, or payment
                card details in a listing or message.
              </p>

              <h3>Storage, security, and retention</h3>
              <p>
                Addsgo uses technical and organizational safeguards designed
                to protect information. No online service can promise absolute
                security. Information may be retained as needed to operate the
                service, resolve disputes, enforce these terms, and meet legal
                obligations.
              </p>

              <h3>Your choices</h3>
              <p>
                You can review and update account and listing details through
                the available profile and listing controls. You can also
                contact us with privacy questions or requests. Some information
                may need to be retained where required for legitimate
                operational or legal purposes.
              </p>

              <h3>Children and policy updates</h3>
              <p>
                Addsgo is a general marketplace and is not designed for
                children to create accounts or post listings. We may update
                this policy as the service changes; the date above reflects the
                latest revision. Questions can be sent through
                <Link href="/contact"> Contact Us</Link>.
              </p>
            </div>
          </section>
        </article>

        <footer className={styles.footer}>
          <span>Need help understanding these pages?</span>
          <Link href="/contact">Contact Addsgo support <span aria-hidden="true">→</span></Link>
        </footer>
      </div>
    </div>
  );
}
