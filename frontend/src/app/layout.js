import { Geist, Geist_Mono } from 'next/font/google';

import './globals.css';

import { AuthProvider } from '../context/AuthContext';
import { FavoritesProvider } from '../context/FavoritesContext';
import { LocationProvider } from '../context/LocationContext';

import Header from '../components/Header';
import Footer from '../components/Footer';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata = {
  title: 'Addsgo | Buy & Sell in India',
  description:
    "India's marketplace for classifieds, properties, jobs, and vehicles.",
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body>
        <AuthProvider>
          <LocationProvider>
            <FavoritesProvider>
              <Header />

              <main
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {children}
              </main>

              <Footer />
            </FavoritesProvider>
          </LocationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}