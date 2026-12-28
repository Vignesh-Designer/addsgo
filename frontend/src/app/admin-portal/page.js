// Path: frontend/src/app/admin-portal/page.js
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api, getListingImageUrl } from '../../utils/api';
import SupportAttachment from '../../components/SupportAttachment';
import ImageLightbox from '../../components/ImageLightbox';
import supportStyles from './support.module.css';
import responsiveStyles from './responsive.module.css';

function parseDetailsObject(value) {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function formatDetailLabel(value) {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDetailValue(value) {
  if (value === null || value === undefined || value === '') return 'Not provided';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

function ListingFullDetails({ item }) {
  const imageUrls = Array.isArray(item.images_urls) ? item.images_urls : [];
  const resolvedImageUrls = imageUrls.map(getListingImageUrl);
  const listingFields = parseDetailsObject(item.category_fields);
  const detailEntries = Object.entries(item).filter(
    ([key]) => !['images_urls', 'image_url', 'category_fields'].includes(key)
  );

  return (
    <details style={{ marginTop: '14px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
      <summary style={{ color: 'var(--primary)', cursor: 'pointer', fontWeight: 700 }}>
        View complete ad details and all photos ({imageUrls.length})
      </summary>
      <div style={{ paddingTop: '14px' }}>
        <h4 style={{ margin: '0 0 10px', color: 'var(--text-dark)' }}>Ad photos</h4>
        {imageUrls.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '10px' }}>
            {resolvedImageUrls.map((image, index) => (
              <ImageLightbox
                key={`${image}-${index}`}
                images={resolvedImageUrls}
                initialIndex={index}
                alt={`${item.title} photo ${index + 1}`}
                triggerClassName={responsiveStyles.photoTrigger}
                imageClassName={responsiveStyles.photoImage}
              />
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, color: 'var(--text-light)' }}>No uploaded photos.</p>
        )}

        <h4 style={{ margin: '18px 0 10px', color: 'var(--text-dark)' }}>Ad and seller information</h4>
        <dl style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          gap: '10px 16px',
          margin: 0,
        }}>
          {detailEntries.map(([key, value]) => (
            <div key={key} style={{ minWidth: 0, padding: '9px 10px', background: '#f8fafc', borderRadius: '6px' }}>
              <dt style={{ color: 'var(--text-light)', fontSize: '0.72rem', fontWeight: 700 }}>
                {formatDetailLabel(key)}
              </dt>
              <dd style={{
                margin: '4px 0 0',
                color: 'var(--text-dark)',
                fontSize: '0.82rem',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
              }}>
                {formatDetailValue(value)}
              </dd>
            </div>
          ))}
        </dl>

        <h4 style={{ margin: '18px 0 10px', color: 'var(--text-dark)' }}>Category-specific details</h4>
        {Object.keys(listingFields).length ? (
          <dl style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: '10px 16px',
            margin: 0,
          }}>
            {Object.entries(listingFields).map(([key, value]) => (
              <div key={key} style={{ minWidth: 0, padding: '9px 10px', background: '#f8fafc', borderRadius: '6px' }}>
                <dt style={{ color: 'var(--text-light)', fontSize: '0.72rem', fontWeight: 700 }}>
                  {formatDetailLabel(key)}
                </dt>
                <dd style={{ margin: '4px 0 0', color: 'var(--text-dark)', fontSize: '0.82rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {formatDetailValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p style={{ margin: 0, color: 'var(--text-light)' }}>No additional category details.</p>
        )}
      </div>
    </details>
  );
}

export default function AdminPortal() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState('pending'); // pending, active, expired, users, history, support
  const [pendingListings, setPendingListings] = useState([]);
  const [activeListings, setActiveListings] = useState([]);
  const [expiredListings, setExpiredListings] = useState([]);
  const [allAds, setAllAds] = useState([]);
  const [users, setUsers] = useState([]);
  const [supportThreads, setSupportThreads] = useState([]);
  const [selectedSupportThread, setSelectedSupportThread] = useState(null);
  const selectedSupportThreadId = selectedSupportThread?.id;
  const selectedSupportThreadIdRef = useRef(null);
  const supportMessageRequestId = useRef(0);
  const openedRequestedSupportThreadId = useRef(null);
  const [supportMessages, setSupportMessages] = useState([]);
  const [supportReply, setSupportReply] = useState('');
  
  const [fetchingPending, setFetchingPending] = useState(true);
  const [fetchingActive, setFetchingActive] = useState(false);
  const [fetchingExpired, setFetchingExpired] = useState(false);
  const [fetchingAllAds, setFetchingAllAds] = useState(false);
  const [fetchingUsers, setFetchingUsers] = useState(false);
  const [fetchingSupport, setFetchingSupport] = useState(false);
  const [fetchingSupportMessages, setFetchingSupportMessages] = useState(false);
  const [sendingSupportReply, setSendingSupportReply] = useState(false);

  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');

  // Protect route
  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login?redirect=/admin-portal');
      }
    }
  }, [user, loading, router]);

  const loadPending = async () => {
    try {
      setFetchingPending(true);
      setError('');
      const data = await api.getPendingListings();
      setPendingListings(data);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch pending moderation queue.');
    } finally {
      setFetchingPending(false);
    }
  };

  const loadActive = async () => {
    try {
      setFetchingActive(true);
      setError('');
      const data = await api.getAdminActiveListings();
      setActiveListings(data);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch active listings.');
    } finally {
      setFetchingActive(false);
    }
  };

  const loadExpired = async () => {
    try {
      setFetchingExpired(true);
      setError('');
      const data = await api.getExpiredListings();
      setExpiredListings(data);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch expired listings.');
    } finally {
      setFetchingExpired(false);
    }
  };

  const loadAllAds = async () => {
    try {
      setFetchingAllAds(true);
      setError('');
      const data = await api.getAllAds();
      setAllAds(data);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch ads history.');
    } finally {
      setFetchingAllAds(false);
    }
  };

  const loadUsers = async () => {
    try {
      setFetchingUsers(true);
      setError('');
      const data = await api.getAdminUsers();
      setUsers(data);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch users list.');
    } finally {
      setFetchingUsers(false);
    }
  };

  const loadSupportMessages = async (thread) => {
    const requestId = ++supportMessageRequestId.current;
    selectedSupportThreadIdRef.current = thread.id;
    try {
      setFetchingSupportMessages(true);
      setError('');
      setSelectedSupportThread(thread);
      setSupportMessages([]);
      const data = await api.getAdminSupportMessages(thread.id);
      if (requestId !== supportMessageRequestId.current) return;
      setSupportMessages(data.messages || []);
      setSelectedSupportThread(data.thread || thread);
      setSupportThreads((current) => current.map((item) => (
        item.id === thread.id ? { ...item, unread_count: 0 } : item
      )));
    } catch (err) {
      console.error(err);
      if (requestId === supportMessageRequestId.current) {
        setError(err.message || 'Failed to fetch support conversation.');
      }
    } finally {
      if (requestId === supportMessageRequestId.current) {
        setFetchingSupportMessages(false);
      }
    }
  };

  const loadSupportThreads = async () => {
    try {
      setFetchingSupport(true);
      const data = await api.getAdminSupportThreads();
      setSupportThreads(data);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to fetch support requests.');
    } finally {
      setFetchingSupport(false);
    }
  };

  useEffect(() => {
    if (!user || user.role !== 'admin') return undefined;
    const timer = setTimeout(() => {
      if (activeTab === 'pending') loadPending();
      else if (activeTab === 'active') loadActive();
      else if (activeTab === 'expired') loadExpired();
      else if (activeTab === 'users') loadUsers();
      else if (activeTab === 'history') loadAllAds();
      else if (activeTab === 'support') loadSupportThreads();
    }, 0);
    return () => clearTimeout(timer);
  }, [user, activeTab]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return undefined;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'support') setActiveTab('support');
    }, 0);
    const interval = window.setInterval(() => {
      api.getAdminSupportThreads()
        .then(setSupportThreads)
        .catch((err) => console.error('Failed to refresh support requests:', err));
    }, 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [user]);

  useEffect(() => {
    if (activeTab !== 'support' || !selectedSupportThreadId) return undefined;
    const interval = window.setInterval(() => {
      if (String(selectedSupportThreadIdRef.current) !== String(selectedSupportThreadId)) return;
      const requestId = ++supportMessageRequestId.current;
      api.getAdminSupportMessages(selectedSupportThreadId)
        .then((data) => {
          if (
            requestId !== supportMessageRequestId.current
            || String(selectedSupportThreadIdRef.current) !== String(selectedSupportThreadId)
          ) return;
          setSupportMessages(data.messages || []);
          if (data.thread) {
            setSelectedSupportThread((current) => (
              current?.id === selectedSupportThreadId
                ? { ...current, ...data.thread }
                : current
            ));
          }
        })
        .catch((err) => console.error('Failed to refresh support conversation:', err));
      api.getAdminSupportThreads()
        .then(setSupportThreads)
        .catch((err) => console.error('Failed to refresh support requests:', err));
    }, 5000);
    return () => window.clearInterval(interval);
  }, [activeTab, selectedSupportThreadId]);

  useEffect(() => {
    if (activeTab !== 'support' || !supportThreads.length) return;
    const requestedThreadId = new URLSearchParams(window.location.search).get('thread_id');
    if (
      !requestedThreadId
      || requestedThreadId === openedRequestedSupportThreadId.current
      || String(selectedSupportThread?.id) === requestedThreadId
    ) return;
    const requestedThread = supportThreads.find((thread) => String(thread.id) === requestedThreadId);
    if (!requestedThread) return;
    openedRequestedSupportThreadId.current = requestedThreadId;
    const timer = setTimeout(() => loadSupportMessages(requestedThread), 0);
    return () => clearTimeout(timer);
  }, [activeTab, supportThreads, selectedSupportThread]);

  const handleSupportReply = async (event) => {
    event.preventDefault();
    if (!selectedSupportThread || !supportReply.trim() || sendingSupportReply) return;
    try {
      setSendingSupportReply(true);
      setError('');
      const data = await api.sendAdminSupportMessage(
        selectedSupportThread.id,
        supportReply.trim()
      );
      setSupportMessages((current) => [...current, data.message]);
      setSupportReply('');
      await loadSupportThreads();
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to send support reply.');
    } finally {
      setSendingSupportReply(false);
    }
  };

  const handleApprove = async (id, isRepost = false) => {
    try {
      setError('');
      setSuccessMsg('');
      await api.approveListing(id);
      setSuccessMsg(isRepost ? 'Ad reposted successfully for 15 days!' : 'Ad listing approved and published!');
      
      if (isRepost) {
        setExpiredListings(prev => prev.filter(item => item.id !== id));
      } else {
        setPendingListings(prev => prev.filter(item => item.id !== id));
      }
      
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Action failed');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) return;

    try {
      setError('');
      setSuccessMsg('');
      await api.rejectListing(rejectId, rejectReason.trim());
      setSuccessMsg('Ad listing rejected and status updated.');
      setPendingListings(prev => prev.filter(item => item.id !== rejectId));
      setRejectId(null);
      setRejectReason('');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Rejection failed');
    }
  };

  const handleTakedown = async (id) => {
    if (!confirm('Are you sure you want to permanently take down this listing?')) return;

    try {
      setError('');
      setSuccessMsg('');
      await api.takedownListing(id);
      setSuccessMsg('Listing taken down successfully!');
      setActiveListings(prev => prev.filter(item => item.id !== id));
      setExpiredListings(prev => prev.filter(item => item.id !== id));
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Takedown failed');
    }
  };

  const handleToggleBan = async (id) => {
    try {
      setError('');
      setSuccessMsg('');
      await api.toggleBanUser(id);
      setSuccessMsg('User status updated successfully.');
      loadUsers(); 
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to toggle ban status');
    }
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatTime = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{ border: '4px solid var(--border-color)', borderTop: '4px solid var(--primary)', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite' }}></div>
      </div>
    );
  }

  if (user && user.role !== 'admin') {
    return (
      <div style={{ padding: '80px 20px', maxWidth: '600px', margin: '0 auto', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: '3rem', color: 'var(--error)', marginBottom: '20px' }}>⚠️</div>
        <h2 style={{ fontSize: '1.8rem', fontWeight: '850', color: 'var(--text-dark)', marginBottom: '12px' }}>Access Denied</h2>
        <p style={{ color: 'var(--text-light)', lineHeight: '1.6', marginBottom: '24px' }}>Access Denied: You do not have permissions to view the Admin Portal.</p>
        <button onClick={() => router.push('/')} style={{ backgroundColor: 'var(--primary)', color: 'white', border: 'none', padding: '12px 24px', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer' }}>
          Back to Homepage
        </button>
      </div>
    );
  }

  const containerStyle = {
    padding: '40px 20px 80px 20px',
    maxWidth: '1200px',
    margin: '0 auto',
    fontFamily: 'system-ui, sans-serif'
  };

  const headerStyle = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '30px',
    borderBottom: '1px solid var(--border-color)',
    paddingBottom: '15px'
  };

  const titleStyle = {
    fontSize: '2rem',
    fontWeight: '850',
    color: 'var(--text-dark)',
    margin: 0
  };

  const tabContainerStyle = {
    display: 'flex',
    gap: '12px',
    marginBottom: '30px',
    flexWrap: 'wrap'
  };

  const tabStyle = (active) => ({
    padding: '10px 20px',
    borderRadius: 'var(--radius-md)',
    fontWeight: '700',
    fontSize: '0.95rem',
    cursor: 'pointer',
    border: 'none',
    backgroundColor: active ? 'var(--primary)' : 'white',
    color: active ? 'white' : 'var(--text-main)',
    border: active ? 'none' : '1px solid var(--border-color)',
    boxShadow: active ? '0 4px 10px rgba(0, 75, 191, 0.2)' : 'none',
    transition: 'all 0.2s'
  });

  const cardStyle = {
    backgroundColor: 'white',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: '24px',
    marginBottom: '20px',
    boxShadow: 'var(--shadow-sm)',
    display: 'grid',
    gridTemplateColumns: '150px 1fr fit-content(200px)',
    gap: '24px',
    alignItems: 'start'
  };

  const adTitleStyle = {
    fontSize: '1.2rem',
    fontWeight: '800',
    color: 'var(--text-dark)',
    margin: '0 0 6px 0'
  };

  const priceStyle = {
    fontSize: '1.15rem',
    fontWeight: '800',
    color: 'var(--primary)',
    marginBottom: '8px'
  };

  const metaStyle = {
    fontSize: '0.85rem',
    color: 'var(--text-light)',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '14px',
    marginBottom: '8px'
  };

  const descStyle = {
    fontSize: '0.9rem',
    color: 'var(--text-main)',
    lineHeight: '1.5',
    margin: 0,
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden'
  };

  const actionColStyle = {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    justifyContent: 'center',
    height: '100%'
  };

  const successAlertStyle = {
    backgroundColor: '#d1fae5',
    border: '1px solid #a7f3d0',
    color: '#047857',
    padding: '12px 16px',
    borderRadius: 'var(--radius-md)',
    marginBottom: '24px',
    fontWeight: '600'
  };

  const getStatusStyle = (status) => {
    let backgroundColor = '#f59e0b';
    if (status === 'approved') backgroundColor = '#10b981';
    else if (status === 'rejected') backgroundColor = '#ef4444';
    else if (status === 'expired') backgroundColor = '#6b7280';
    return {
      padding: '4px 8px',
      borderRadius: '4px',
      fontSize: '0.75rem',
      fontWeight: 'bold',
      textTransform: 'uppercase',
      color: 'white',
      backgroundColor
    };
  };

  return (
    <div className={responsiveStyles.page} style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh' }}>
      <div className={responsiveStyles.container} style={containerStyle}>
        
        {/* Portal Header */}
        <div className={responsiveStyles.header} style={headerStyle}>
          <div>
            <h1 style={titleStyle}>Addsgo Admin Control Portal</h1>
            <p style={{ color: 'var(--text-light)', margin: '4px 0 0 0', fontSize: '0.95rem' }}>
              Review ads, manage listings, and oversee user accounts.
            </p>
          </div>
          <button 
            onClick={() => router.push('/')} 
            className="btn btn-outline"
            style={{ fontSize: '0.9rem' }}
          >
            Exit Portal
          </button>
        </div>

        {successMsg && <div style={successAlertStyle}>{successMsg}</div>}

        {/* Tab Controls */}
        <div className={responsiveStyles.tabs} style={tabContainerStyle}>
          <button onClick={() => setActiveTab('pending')} style={tabStyle(activeTab === 'pending')}>
            Pending Ads ({pendingListings.length})
          </button>
          <button onClick={() => setActiveTab('active')} style={tabStyle(activeTab === 'active')}>
            Active Directory
          </button>
          <button onClick={() => setActiveTab('expired')} style={tabStyle(activeTab === 'expired')}>
            Expired Ads ({expiredListings.length})
          </button>
          <button onClick={() => setActiveTab('users')} style={tabStyle(activeTab === 'users')}>
            Users Registry
          </button>
          <button onClick={() => setActiveTab('history')} style={tabStyle(activeTab === 'history')}>
            Ads History
          </button>
          <button onClick={() => setActiveTab('support')} style={tabStyle(activeTab === 'support')}>
            Support Inbox{supportThreads.length ? ` (${supportThreads.length})` : ''}
          </button>
        </div>

        {/* PENDING MODERATION QUEUE TAB */}
        {activeTab === 'pending' && (
          <div>
            {fetchingPending ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-light)' }}>
                <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', margin: '0 auto 12px auto' }}></div>
                Loading queue...
              </div>
            ) : pendingListings.length === 0 ? (
              <div style={{ backgroundColor: 'white', padding: '60px 30px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>🎉</div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-dark)', margin: '0 0 6px 0' }}>Queue Clean!</h3>
                <p style={{ color: 'var(--text-light)', margin: 0 }}>There are no pending listings awaiting approval at this time.</p>
              </div>
            ) : (
              <div>
                {pendingListings.map(item => (
                  <div key={item.id} className={responsiveStyles.listingCard} style={cardStyle}>
                    <ImageLightbox images={(item.images_urls || [item.image_url]).map(getListingImageUrl)} alt={item.title} triggerClassName={responsiveStyles.listingImageTrigger} imageClassName={responsiveStyles.listingImage} />
                    <div>
                      <h3 style={adTitleStyle}>{item.title}</h3>
                      <div style={priceStyle}>Rs. {item.price.toLocaleString()}</div>
                      <div style={metaStyle}>
                        <span>📍 {[item.location, item.location_state].filter(Boolean).join(', ')}</span>
                        <span>🏷️ {item.category_name}</span>
                        <span>👤 Seller: {item.seller_name} ({item.seller_email})</span>
                      </div>
                      <p style={descStyle}>{item.description}</p>
                      <ListingFullDetails item={item} />
                    </div>
                    <div className={responsiveStyles.actions} style={actionColStyle}>
                      <button onClick={() => handleApprove(item.id, false)} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.85rem', width: '120px' }}>
                        Approve
                      </button>
                      <button onClick={() => setRejectId(item.id)} style={{ padding: '8px 16px', fontSize: '0.85rem', width: '120px', border: '1px solid #ef4444', color: '#ef4444', backgroundColor: 'transparent', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer' }}>
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ACTIVE DIRECTORY TAB */}
        {activeTab === 'active' && (
          <div>
            <div style={{ marginBottom: '20px', display: 'flex', gap: '12px' }}>
              <input 
                type="text" 
                placeholder="Search active listings..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, padding: '12px 16px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', fontSize: '0.95rem', outline: 'none' }}
              />
            </div>
            {fetchingActive ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-light)' }}>
                <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', margin: '0 auto 12px auto' }}></div>
                Loading active directory...
              </div>
            ) : activeListings.length === 0 ? (
              <div style={{ backgroundColor: 'white', padding: '60px 30px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-light)', margin: 0 }}>No active listings found.</p>
              </div>
            ) : (
              <div>
                {activeListings
                  .filter(item => item.title.toLowerCase().includes(searchQuery.toLowerCase()) || item.location.toLowerCase().includes(searchQuery.toLowerCase()) || String(item.location_state || '').toLowerCase().includes(searchQuery.toLowerCase()))
                  .map(item => (
                    <div key={item.id} className={responsiveStyles.listingCard} style={cardStyle}>
                      <ImageLightbox images={(item.images_urls || [item.image_url]).map(getListingImageUrl)} alt={item.title} triggerClassName={responsiveStyles.listingImageTrigger} imageClassName={responsiveStyles.listingImage} />
                      <div>
                        <h3 style={adTitleStyle}>{item.title}</h3>
                        <div style={priceStyle}>Rs. {item.price.toLocaleString()}</div>
                        <div style={metaStyle}>
                          <span>📍 {[item.location, item.location_state].filter(Boolean).join(', ')}</span>
                          <span>🏷️ {item.category_name}</span>
                          <span>👤 Seller: {item.seller_name}</span>
                        </div>
                        <p style={descStyle}>{item.description}</p>
                        <ListingFullDetails item={item} />
                      </div>
                      <div className={responsiveStyles.actions} style={actionColStyle}>
                        <button onClick={() => handleTakedown(item.id)} style={{ padding: '8px 16px', fontSize: '0.85rem', width: '120px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer' }}>
                          Take Down
                        </button>
                      </div>
                    </div>
                  ))
                }
              </div>
            )}
          </div>
        )}

        {/* EXPIRED ADS TAB */}
        {activeTab === 'expired' && (
          <div>
            {fetchingExpired ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-light)' }}>
                <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', margin: '0 auto 12px auto' }}></div>
                Loading expired ads...
              </div>
            ) : expiredListings.length === 0 ? (
              <div style={{ backgroundColor: 'white', padding: '60px 30px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-light)', margin: 0 }}>No expired listings found. All active ads are running smoothly.</p>
              </div>
            ) : (
              <div>
                {expiredListings.map(item => (
                  <div key={item.id} className={responsiveStyles.listingCard} style={cardStyle}>
                    <ImageLightbox images={(item.images_urls || [item.image_url]).map(getListingImageUrl)} alt={item.title} triggerClassName={responsiveStyles.listingImageTrigger} imageClassName={responsiveStyles.listingImage} />
                    <div>
                      <h3 style={adTitleStyle}>{item.title}</h3>
                      <div style={priceStyle}>Rs. {item.price.toLocaleString()}</div>
                      <div style={metaStyle}>
                        <span>📍 {[item.location, item.location_state].filter(Boolean).join(', ')}</span>
                        <span>🏷️ {item.category_name}</span>
                        <span>👤 Seller: {item.seller_name}</span>
                        <span style={{ color: '#ef4444', fontWeight: 'bold' }}>Expired: {formatDate(item.expires_at)}</span>
                      </div>
                      <p style={descStyle}>{item.description}</p>
                      <ListingFullDetails item={item} />
                    </div>
                    <div className={responsiveStyles.actions} style={actionColStyle}>
                      <button 
                        onClick={() => handleApprove(item.id, true)} 
                        className="btn btn-primary" 
                        style={{ padding: '8px 16px', fontSize: '0.85rem', width: '140px', backgroundColor: '#10b981' }}
                      >
                        Repost 15 Days
                      </button>
                      <button 
                        onClick={() => handleTakedown(item.id)} 
                        style={{ padding: '8px 16px', fontSize: '0.85rem', width: '140px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        Delete Ad
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ADS HISTORY TAB */}
        {activeTab === 'history' && (
          <div>
            {fetchingAllAds ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-light)' }}>
                <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', margin: '0 auto 12px auto' }}></div>
                Loading ads history...
              </div>
            ) : (
              <div className={responsiveStyles.tableViewport} style={{ backgroundColor: 'white', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', overflowX: 'auto' }}>
                <table className={responsiveStyles.dataTable} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem', minWidth: '800px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Ad ID</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Title</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Category</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Price</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Seller</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Status</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allAds.map(ad => (
                      <React.Fragment key={ad.id}>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '16px 20px', fontWeight: '700', color: 'var(--text-dark)' }}>#{ad.id}</td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-main)', fontWeight: '600', maxWidth: '250px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ad.title}</td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-light)' }}>{ad.category_name}</td>
                          <td style={{ padding: '16px 20px', fontWeight: '700', color: 'var(--primary)' }}>Rs. {Number(ad.price || 0).toLocaleString()}</td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-main)' }}>{ad.seller_name}</td>
                          <td style={{ padding: '16px 20px' }}>
                            <span style={getStatusStyle(ad.status)}>{ad.status}</span>
                          </td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-light)' }}>
                            {new Date(ad.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td colSpan={7} style={{ padding: '10px 20px' }}>
                            <ListingFullDetails item={ad} />
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
                {allAds.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                    No ads found in history.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'support' && (
          <div className={supportStyles.supportInbox}>
            <aside className={supportStyles.supportSidebar}>
              <div style={{ padding: '18px', borderBottom: '1px solid var(--border-color)' }}>
                <strong style={{ color: 'var(--text-dark)', fontSize: '1rem' }}>Human support requests</strong>
                <p style={{ margin: '5px 0 0', color: 'var(--text-light)', fontSize: '0.78rem' }}>
                  Only conversations escalated by the user appear here.
                </p>
              </div>
              {fetchingSupport ? (
                <div style={{ padding: '32px 16px', color: 'var(--text-light)', textAlign: 'center' }}>Loading support requests…</div>
              ) : supportThreads.length === 0 ? (
                <div style={{ padding: '32px 16px', color: 'var(--text-light)', textAlign: 'center' }}>
                  No one has requested a support agent.
                </div>
              ) : supportThreads.map((thread) => (
                <button
                  type="button"
                  key={thread.id}
                  onClick={() => loadSupportMessages(thread)}
                  className={Number(thread.unread_count) > 0 ? supportStyles.unreadAdminThread : ''}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '15px',
                    border: 0,
                    borderBottom: '1px solid var(--border-color)',
                    borderLeft: selectedSupportThread?.id === thread.id ? '4px solid var(--primary)' : '4px solid transparent',
                    background: selectedSupportThread?.id === thread.id
                      ? 'var(--primary-light)'
                      : Number(thread.unread_count) > 0 ? '#eff6ff' : '#fff',
                    color: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ display: 'block', color: 'var(--text-dark)', fontSize: '0.86rem' }}>
                    {thread.user_name}
                    {Number(thread.unread_count) > 0 && (
                      <span className={supportStyles.unreadAdminBadge} aria-label={`${thread.unread_count} unread messages`}>
                        {thread.unread_count}
                      </span>
                    )}
                  </strong>
                  <span style={{ display: 'block', marginTop: '3px', color: 'var(--text-light)', fontSize: '0.74rem' }}>
                    {thread.listing_title ? `Ad: ${thread.listing_title}` : 'General question'}
                  </span>
                  <span style={{
                    display: 'block',
                    overflow: 'hidden',
                    marginTop: '6px',
                    color: 'var(--text-main)',
                    fontWeight: Number(thread.unread_count) > 0 ? 700 : 400,
                    fontSize: '0.78rem',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {thread.last_message}
                  </span>
                  <span style={{ display: 'block', marginTop: '5px', color: 'var(--text-light)', fontSize: '0.68rem', textAlign: 'right' }}>
                    {formatTime(thread.last_message_time)}
                  </span>
                </button>
              ))}
            </aside>

            <section className={supportStyles.supportConversation}>
              {selectedSupportThread ? (
                <>
                  <header style={{ padding: '15px 18px', borderBottom: '1px solid var(--border-color)', background: '#fff' }}>
                    <strong style={{ color: 'var(--text-dark)', fontSize: '0.98rem' }}>
                      {selectedSupportThread.listing_title || 'General Addsgo support'}
                    </strong>
                    <p style={{ margin: '4px 0 0', color: 'var(--text-light)', fontSize: '0.78rem' }}>
                      Conversation with <strong>{selectedSupportThread.user_name}</strong> ({selectedSupportThread.user_email})
                      {selectedSupportThread.listing_id ? ` · Ad #${selectedSupportThread.listing_id}` : ''}
                    </p>
                    <span style={{ display: 'inline-block', marginTop: '7px', padding: '3px 8px', borderRadius: '999px', background: selectedSupportThread.status === 'with_admin' ? '#dcfce7' : '#dbeafe', color: selectedSupportThread.status === 'with_admin' ? '#166534' : '#1d4ed8', fontSize: '0.68rem', fontWeight: 700 }}>
                      {selectedSupportThread.status === 'with_admin' ? 'Human support active' : 'Awaiting support reply'}
                    </span>
                  </header>
                  <div style={{ flex: 1, minHeight: '320px', padding: '18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    {fetchingSupportMessages ? (
                      <p style={{ color: 'var(--text-light)', textAlign: 'center' }}>Loading full conversation…</p>
                    ) : supportMessages.length === 0 ? (
                      <p style={{ color: 'var(--text-light)', textAlign: 'center' }}>No messages in this support conversation.</p>
                    ) : supportMessages.map((message) => {
                      const isAdminMessage = message.sender_type === 'admin';
                      const isUserMessage = message.sender_type === 'user';
                      const senderName = isUserMessage
                        ? selectedSupportThread.user_name
                        : isAdminMessage
                          ? 'Support agent'
                          : 'Support update';
                      return (
                        <div key={message.id} style={{
                          alignSelf: isAdminMessage ? 'flex-end' : 'flex-start',
                          width: 'fit-content',
                          maxWidth: 'min(80%, 680px)',
                          padding: '10px 13px',
                          border: isAdminMessage ? 0 : '1px solid var(--border-color)',
                          borderRadius: '10px',
                          background: isAdminMessage ? 'var(--primary)' : '#fff',
                          color: isAdminMessage ? '#fff' : 'var(--text-dark)',
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'anywhere',
                        }}>
                          <strong style={{ display: 'block', marginBottom: '4px', fontSize: '0.7rem', opacity: 0.8 }}>
                            {senderName}
                          </strong>
                          {message.content && (
                            <span style={{ fontSize: '0.84rem', lineHeight: 1.5 }}>{message.content}</span>
                          )}
                          {message.attachment_url && (
                            <SupportAttachment message={message} className={supportStyles.supportAttachment} />
                          )}
                          <small style={{ display: 'block', marginTop: '5px', opacity: 0.7, fontSize: '0.64rem', textAlign: 'right' }}>
                            {formatTime(message.created_at)}
                          </small>
                        </div>
                      );
                    })}
                  </div>
                  <form onSubmit={handleSupportReply} style={{ display: 'flex', gap: '10px', padding: '13px', borderTop: '1px solid var(--border-color)', background: '#fff' }}>
                    <input
                      value={supportReply}
                      onChange={(event) => setSupportReply(event.target.value)}
                      placeholder="Reply to the user…"
                      maxLength={4000}
                      required
                      style={{ minWidth: 0, flex: 1, padding: '10px 12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}
                    />
                    <button type="submit" disabled={sendingSupportReply || !supportReply.trim()} className="btn btn-primary">
                      {sendingSupportReply ? 'Sending…' : 'Send reply'}
                    </button>
                  </form>
                </>
              ) : (
                <div style={{ display: 'grid', flex: 1, placeItems: 'center', padding: '30px', color: 'var(--text-light)', textAlign: 'center' }}>
                  Select a conversation to review the full message history, then reply as a support agent.
                </div>
              )}
            </section>
          </div>
        )}

        {/* USERS REGISTRY TAB */}
        {activeTab === 'users' && (
          <div>
            {fetchingUsers ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-light)' }}>
                <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', margin: '0 auto 12px auto' }}></div>
                Loading user registry...
              </div>
            ) : (
              <div className={responsiveStyles.tableViewport} style={{ backgroundColor: 'white', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                <table className={responsiveStyles.dataTable} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Name</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Email</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Phone</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Role</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Subscription</th>
                      <th style={{ padding: '16px 20px', fontWeight: '800', color: 'var(--text-dark)' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => {
                      const isBanned = u.role === 'banned';
                      const hasSub = u.subscription_end_date && new Date(u.subscription_end_date) > new Date();
                      
                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '16px 20px', fontWeight: '700', color: 'var(--text-dark)' }}>{u.full_name}</td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-main)' }}>{u.email}</td>
                          <td style={{ padding: '16px 20px', color: 'var(--text-main)' }}>{u.phone || 'N/A'}</td>
                          <td style={{ padding: '16px 20px' }}>
                            <span style={{ 
                              padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold',
                              textTransform: 'uppercase',
                              backgroundColor: isBanned ? '#fee2e2' : u.role === 'admin' ? '#dbeafe' : '#f1f5f9',
                              color: isBanned ? '#ef4444' : u.role === 'admin' ? 'var(--primary)' : 'var(--text-main)'
                            }}>
                              {u.role}
                            </span>
                          </td>
                          <td style={{ padding: '16px 20px' }}>
                            <span style={{ 
                              padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold',
                              backgroundColor: hasSub ? '#d1fae5' : '#f1f5f9',
                              color: hasSub ? '#10b981' : 'var(--text-light)'
                            }}>
                              {hasSub ? 'Premium Active' : 'Free Tier'}
                            </span>
                          </td>
                          <td style={{ padding: '16px 20px' }}>
                            {u.role !== 'admin' ? (
                              <button 
                                onClick={() => handleToggleBan(u.id)}
                                style={{ 
                                  padding: '6px 12px', fontSize: '0.8rem', 
                                  backgroundColor: isBanned ? '#10b981' : '#ef4444', 
                                  color: 'white', border: 'none', borderRadius: 'var(--radius-sm)', 
                                  fontWeight: 'bold', cursor: 'pointer' 
                                }}
                              >
                                {isBanned ? 'Activate' : 'Suspend'}
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.8rem', color: 'var(--text-light)', fontWeight: '600' }}>Admin Account</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Reject Dialog overlay */}
        {rejectId && (
          <div className={responsiveStyles.dialogOverlay} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000, backdropFilter: 'blur(4px)' }}>
            <form onSubmit={handleRejectSubmit} className={responsiveStyles.dialog} style={{ backgroundColor: 'white', padding: '30px', borderRadius: 'var(--radius-lg)', maxWidth: '450px', width: '90%', boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-dark)', marginBottom: '12px' }}>Reject Listing</h3>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-light)', marginBottom: '20px', lineHeight: '1.4' }}>
                Please provide a clear reason for rejecting this listing. This feedback will be displayed to the seller on their dashboard.
              </p>
              <textarea 
                placeholder="e.g. Inappropriate images, incorrect price, incomplete description" 
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                required
                style={{ width: '100%', height: '100px', padding: '12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', fontSize: '0.9rem', outline: 'none', resize: 'none', marginBottom: '20px' }}
              />
              <div className={responsiveStyles.dialogActions} style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => { setRejectId(null); setRejectReason(''); }} style={{ padding: '10px 18px', border: '1px solid var(--border-color)', backgroundColor: 'transparent', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem' }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: '10px 18px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem' }}>
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        )}

      </div>
    </div>
  );
}