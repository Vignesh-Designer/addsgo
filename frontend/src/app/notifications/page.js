'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import styles from './page.module.css';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function getNotificationIcon(type) {
  if (
    type === 'listing_expiring' ||
    type === 'listing_expired' ||
    type === 'listing_deletion_warning'
  ) return '!';
  if (type === 'listing_views') return '↗';
  if (type === 'listing_contact') return '☎';
  if (type === 'listing_rejected' || type === 'listing_deleted') return '×';
  if (type === 'listing_approved' || type === 'listing_renewed') return '✓';
  return '•';
}

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const userId = user?.id;
  const [notifications, setNotifications] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      const data = await api.getNotifications();
      setNotifications(data.notifications || []);
      setPerformance(data.performance || []);
      setUnreadCount(Number(data.unreadCount) || 0);
      window.dispatchEvent(new Event('addsgo-notifications-updated'));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?redirect=%2Fnotifications');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    const loadNotifications = async () => {
      try {
        const data = await api.getNotifications();
        if (!active) return;
        setNotifications(data.notifications || []);
        setPerformance(data.performance || []);
        setUnreadCount(Number(data.unreadCount) || 0);
        window.dispatchEvent(new Event('addsgo-notifications-updated'));
      } catch (requestError) {
        if (active) setError(requestError.message || 'Unable to load notifications.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadNotifications();
    return () => {
      active = false;
    };
  }, [userId]);

  const openNotification = async (notification) => {
    if (!notification.read_at) {
      try {
        await api.markNotificationRead(notification.id);
        setNotifications((current) => current.map((item) => (
          item.id === notification.id
            ? { ...item, read_at: new Date().toISOString() }
            : item
        )));
        setUnreadCount((count) => Math.max(0, count - 1));
        window.dispatchEvent(new Event('addsgo-notifications-updated'));
      } catch (requestError) {
        setError(requestError.message || 'Could not update this notification.');
      }
    }

    if (notification.support_thread_id) {
      router.push(user?.role === 'admin'
        ? `/admin-portal?tab=support&thread_id=${notification.support_thread_id}`
        : `/support?thread_id=${notification.support_thread_id}`);
    } else {
      router.push(notification.listing_id
        ? `/listing/${notification.listing_id}`
        : '/profile');
    }
  };

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((current) => current.map((item) => ({
        ...item,
        read_at: item.read_at || new Date().toISOString(),
      })));
      setUnreadCount(0);
      window.dispatchEvent(new Event('addsgo-notifications-updated'));
    } catch (requestError) {
      setError(requestError.message || 'Could not mark notifications as read.');
    }
  };

  const retry = () => {
    setLoading(true);
    refresh();
  };

  return (
    <div className={styles.page}>
      <div className="container">
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>YOUR ACCOUNT</span>
            <h1>Notifications</h1>
            <p>Stay on top of your ads, views, and important updates.</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" className={styles.markAll} onClick={markAllRead}>
              Mark all as read
            </button>
          )}
        </header>

        {error && (
          <div className={styles.error} role="alert">
            <span>{error}</span>
            {!loading && (
              <button type="button" onClick={retry}>Try again</button>
            )}
          </div>
        )}

        {!authLoading && !user ? (
          <div className={styles.state}>Taking you to sign in…</div>
        ) : loading ? (
          <div className={styles.state} role="status">Loading your notifications…</div>
        ) : (
          <>
            <section className={styles.performanceSection} aria-labelledby="performance-title">
              <div className={styles.sectionHeading}>
                <div>
                  <h2 id="performance-title">Ad performance</h2>
                  <p>View counts update as people open your ads.</p>
                </div>
                <Link href="/profile" className={styles.subtleLink}>Manage my ads</Link>
              </div>

              {performance.length ? (
                <div className={styles.performanceList}>
                  {performance.map((listing) => (
                    <Link
                      key={listing.listing_id}
                      href={`/listing/${listing.listing_id}`}
                      className={styles.performanceCard}
                    >
                      <div className={styles.performanceTitle}>
                        <div>
                          <h3>{listing.title}</h3>
                          <span className={styles.status}>
                            {String(listing.status || 'active').replace('_', ' ')}
                          </span>
                        </div>
                        <span className={styles.totalViews}>
                          {listing.total_views} total views
                        </span>
                      </div>
                      <div className={styles.metrics}>
                        <div><strong>{listing.views_24h}</strong><span>Last 24 hours</span></div>
                        <div><strong>{listing.views_7d}</strong><span>Last 7 days</span></div>
                        <div><strong>{listing.views_30d}</strong><span>Last 30 days</span></div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyPerformance}>
                  <h3>No ads to track yet</h3>
                  <p>Once you post an ad, you’ll find its view activity here.</p>
                  <Link href="/post-ad">Post an ad</Link>
                </div>
              )}
            </section>

            <section className={styles.activitySection} aria-labelledby="activity-title">
              <div className={styles.sectionHeading}>
                <div>
                  <h2 id="activity-title">Recent activity</h2>
                  <p>
                    {unreadCount
                      ? `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`
                      : 'You’re all caught up.'}
                  </p>
                </div>
              </div>

              {notifications.length ? (
                <div className={styles.notificationList}>
                  {notifications.map((notification) => (
                    <button
                      type="button"
                      key={notification.id}
                      className={`${styles.notification} ${notification.read_at ? '' : styles.unread} ${styles[notification.type] || ''}`}
                      onClick={() => openNotification(notification)}
                    >
                      <span
                        className={styles.notificationIcon}
                        aria-hidden="true"
                      >
                        {getNotificationIcon(notification.type)}
                      </span>
                      <span className={styles.notificationCopy}>
                        <strong>{notification.title}</strong>
                        <span>{notification.message}</span>
                        <small>{formatDate(notification.created_at)}</small>
                      </span>
                      {!notification.read_at && <span className={styles.unreadDot} aria-label="Unread" />}
                      <span className={styles.chevron} aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyNotifications}>
                  <span className={styles.emptyBell} aria-hidden="true">🔔</span>
                  <h3>No notifications yet</h3>
                  <p>We’ll let you know when something happens with your ads.</p>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
