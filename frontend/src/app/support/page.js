'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import SupportAttachment from '../../components/SupportAttachment';
import styles from './page.module.css';

const FAQS = [
  {
    question: 'How do I post an ad?',
    keywords: ['post an ad', 'create an ad', 'list an item'],
    answer: 'Sign in, choose Post Ad, select the closest category, add your item details and photos, then submit it. You can follow its review and publication status from My Ads.',
  },
  {
    question: 'Why is my ad still under review?',
    keywords: ['under review', 'reviewing my ad', 'ad approval', 'ad not approved'],
    answer: 'Ads are reviewed before they appear publicly. Check the status and any review notes in My Ads. If the status does not change or you need more help, start a chat with our support team.',
  },
  {
    question: 'How do I edit or remove my ad?',
    keywords: ['edit my ad', 'remove my ad', 'delete my ad'],
    answer: 'Open My Ads from your account, select the ad, and use the available edit or remove actions. Changes may be reviewed before they appear publicly.',
  },
  {
    question: 'How can I contact a seller?',
    keywords: ['contact a seller', 'message a seller', 'chat with seller'],
    answer: 'Open the ad and choose the contact or chat option on its listing page. Your buyer-seller conversations are available from Messages.',
  },
  {
    question: 'Where can I find my saved ads?',
    keywords: ['saved ads', 'favorites', 'favourites'],
    answer: 'Tap the heart on an ad to save it. You can view your saved ads from Favorites while signed in.',
  },
  {
    question: 'How do I stay safe?',
    keywords: ['stay safe', 'safety', 'avoid scam', 'scams'],
    answer: 'Keep conversations on Addsgo, meet in a safe public place, and check an item before paying. Never share your password, one-time passcode, or payment card details.',
  },
  {
    question: 'When will my ad expire?',
    keywords: ['ad expire', 'ad expiry', 'expiry date'],
    answer: 'Open the ad in My Ads to see its current status and expiry information. If you have a question about a specific ad, choose it when starting a support chat.',
  },
];

const UNMATCHED_ANSWER = 'I could not find a ready-made answer for that question. You can try one of the suggested questions below or chat with a human support agent.';

function normalizeQuestion(value) {
  return value.toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
}

function messageTime(value) {
  if (!value) return '';
  const date = new Date(`${String(value).replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function getErrorMessage(error) {
  return error?.message || 'Something went wrong. Please try again.';
}

export default function SupportPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const userId = user?.id;
  const [threads, setThreads] = useState([]);
  const [listings, setListings] = useState([]);
  const [activeThread, setActiveThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [faqMessages, setFaqMessages] = useState([]);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [topic, setTopic] = useState('');
  const [listingId, setListingId] = useState('');
  const [contacting, setContacting] = useState(false);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const messageEndRef = useRef(null);

  const loadInbox = useCallback(async () => {
    const [loadedThreads, loadedListings] = await Promise.all([
      api.getSupportThreads(),
      api.getListings({ user_id: userId }),
    ]);
    setThreads(loadedThreads);
    setListings(loadedListings);
  }, [userId]);

  const loadThread = useCallback(async (id, quiet = false) => {
    try {
      const data = await api.getSupportMessages(id);
      setActiveThread(data.thread);
      setMessages(data.messages || []);
      setThreads((current) => current.map((thread) => (
        thread.id === id ? { ...thread, unread_count: 0 } : thread
      )));
      if (!quiet) {
        setError('');
        window.dispatchEvent(new Event('addsgo-notifications-updated'));
      }
    } catch (requestError) {
      if (!quiet) setError(getErrorMessage(requestError));
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?redirect=%2Fsupport');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const initialise = async () => {
      try {
        const [loadedThreads, loadedListings] = await Promise.all([
          api.getSupportThreads(),
          api.getListings({ user_id: userId }),
        ]);
        if (!active) return;
        setThreads(loadedThreads);
        setListings(loadedListings);
        const requestedThreadId = new URLSearchParams(window.location.search).get('thread_id');
        const requestedThread = loadedThreads.find(
          (thread) => String(thread.id) === requestedThreadId
        );
        if (requestedThread) {
          const conversation = await api.getSupportMessages(requestedThread.id);
          if (!active) return;
          setActiveThread(conversation.thread);
          setMessages(conversation.messages || []);
          window.dispatchEvent(new Event('addsgo-notifications-updated'));
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    };
    initialise();
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!activeThread?.id) return undefined;
    const intervalId = window.setInterval(() => {
      loadThread(activeThread.id, true);
      loadInbox().catch((requestError) => {
        console.error('Failed to refresh support inbox:', requestError);
      });
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [activeThread?.id, loadThread, loadInbox]);

  useEffect(() => {
    if (!messages.length && !faqMessages.length) return;
    const messageContainer = messageEndRef.current?.parentElement;
    if (!messageContainer) return;
    messageContainer.scrollTo({
      top: messageContainer.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, faqMessages]);

  const beginConversation = (selectedTopic) => {
    setActiveThread(null);
    setMessages([]);
    setAttachment(null);
    setTopic(selectedTopic);
    setListingId('');
    setQuestion('');
    setContacting(true);
    setError('');
  };

  const answerFaqQuestion = (value) => {
    const content = value.trim();
    if (!content) return;
    const normalized = normalizeQuestion(content);
    const match = FAQS.find((faq) => (
      normalized === normalizeQuestion(faq.question) ||
      faq.keywords.some((keyword) => normalized.includes(keyword))
    ));
    const now = new Date().toISOString();
    setFaqMessages((current) => [
      ...current,
      { id: `${Date.now()}-user`, sender_type: 'user', content, created_at: now },
      {
        id: `${Date.now()}-support`,
        sender_type: 'support',
        content: match?.answer || UNMATCHED_ANSWER,
        created_at: now,
      },
    ]);
    setFaqQuestion('');
  };

  const startHumanChat = () => {
    const lastQuestion = [...faqMessages].reverse().find((message) => message.sender_type === 'user');
    beginConversation('general');
    if (lastQuestion) setQuestion(lastQuestion.content);
  };

  const handleAttachmentSelection = (event) => {
    const file = event.target.files?.[0];
    if (file && file.size > 25 * 1024 * 1024) {
      setError('Support images and videos must be 25 MB or smaller.');
      setAttachment(null);
      event.target.value = '';
      return;
    }
    setError('');
    setAttachment(file || null);
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const content = activeThread ? reply.trim() : question.trim();
    if ((!content && !attachment) || sending) return;
    if (!activeThread && topic === 'ad' && !listingId) {
      setError('Select the ad you need help with first.');
      return;
    }

    setSending(true);
    setError('');
    try {
      if (!activeThread) {
        const result = await api.createSupportThread(
          topic,
          topic === 'ad' ? listingId : null,
          content,
          attachment
        );
        setActiveThread(result.thread);
        setMessages(result.messages || []);
        setQuestion('');
        setAttachment(null);
        setTopic('');
        setListingId('');
        setContacting(false);
      } else {
        const result = await api.sendSupportMessage(activeThread.id, content, attachment);
        if (result.messages) {
          setMessages((current) => [...current, ...result.messages]);
        } else if (result.message) {
          setMessages((current) => [...current, result.message]);
        }
        setReply('');
        setAttachment(null);
      }
      try {
        await loadInbox();
      } catch (refreshError) {
        console.error('Message sent, but support inbox refresh failed:', refreshError);
        setError('Message sent, but your conversation list could not refresh. Reload the page to update it.');
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSending(false);
    }
  };

  const handleRequestAgent = async () => {
    if (!activeThread || sending) return;
    setSending(true);
    setError('');
    try {
      await api.requestSupportAgent(activeThread.id);
      await loadThread(activeThread.id);
      await loadInbox();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSending(false);
    }
  };

  const openConversation = async (thread) => {
    setTopic('');
    setAttachment(null);
    setActiveThread(thread);
    setMessages([]);
    setError('');
    await loadThread(thread.id);
  };

  const canAsk = Boolean(topic) && (topic !== 'ad' || Boolean(listingId));

  if (authLoading || !user || loading) {
    return <div className={styles.loading} role="status">Loading support…</div>;
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.pageHeading}>
          <div>
            <span className={styles.eyebrow}>ADDSGO HELP CENTRE</span>
            <h1>How can we help?</h1>
            <p>Browse quick answers to common questions, or chat directly with a human support agent.</p>
          </div>
          <span className={styles.online}><i /> Human support</span>
        </header>

        {error && <div className={styles.error} role="alert">{error}</div>}

        <div className={styles.layout}>
          <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader}>
              <div><strong>Your conversations</strong><span>{threads.length} saved</span></div>
              <button type="button" onClick={() => beginConversation('')} aria-label="Contact support">+</button>
            </div>
            <div className={styles.threadList}>
              {!threads.length ? (
                <p className={styles.noThreads}>Your support conversations will appear here.</p>
              ) : threads.map((thread) => (
                <button
                  type="button"
                  key={thread.id}
                  className={`${styles.threadItem} ${activeThread?.id === thread.id ? styles.selectedThread : ''} ${Number(thread.unread_count) > 0 ? styles.unreadThread : ''}`}
                  onClick={() => openConversation(thread)}
                >
                  <span className={styles.threadAvatar}>S</span>
                  <span className={styles.threadInfo}>
                    <strong className={Number(thread.unread_count) > 0 ? styles.unreadThreadText : ''}>
                      {thread.listing_title || 'Addsgo Support'}
                      {Number(thread.unread_count) > 0 && (
                        <span className={styles.unreadBadge} aria-label={`${thread.unread_count} unread messages`}>
                          {thread.unread_count}
                        </span>
                      )}
                    </strong>
                    <span className={Number(thread.unread_count) > 0 ? styles.unreadThreadText : ''}>
                      {thread.last_message || 'Start a conversation'}
                    </span>
                    <small>{thread.admin_requested ? 'Human support chat' : 'Needs a support agent'}</small>
                  </span>
                  {thread.admin_requested ? <span className={styles.liveDot} title="Escalated to support" /> : null}
                </button>
              ))}
            </div>
            <div className={styles.sidebarFoot}>Need help with a buyer or seller? Use Messages in your account menu.</div>
          </aside>

          <section className={styles.conversation}>
            {activeThread ? (
              <>
                <div className={styles.chatHeader}>
                  <span className={styles.chatAvatar}>S</span>
                  <div>
                    <strong>{activeThread.listing_title || 'Addsgo Support'}</strong>
                    <span>{activeThread.admin_requested ? 'Chat directly with our support team' : 'Connect with a human support agent to continue'}</span>
                  </div>
                  {activeThread.listing_id && (
                    <Link href={`/listing/${activeThread.listing_id}`} className={styles.adLink}>View ad</Link>
                  )}
                </div>

                <div className={styles.messages} aria-live="polite">
                  <div className={styles.dayLabel}>Conversation</div>
                  {messages.map((message) => {
                    const mine = message.sender_type === 'user';
                    const human = message.sender_type === 'admin' || message.sender_type === 'assistant';
                    return (
                      <div key={message.id} className={`${styles.messageRow} ${mine ? styles.mine : ''}`}>
                        {!mine && <span className={`${styles.messageAvatar} ${human ? styles.humanAvatar : ''}`}>{human ? 'S' : 'A'}</span>}
                        <div className={`${styles.bubble} ${mine ? styles.userBubble : ''}`}>
                          {!mine && <strong>{message.sender_type === 'admin' ? 'Support agent' : 'Support update'}</strong>}
                          {message.content && <p>{message.content}</p>}
                          {message.attachment_url && (
                            <SupportAttachment message={message} className={styles.messageAttachment} />
                          )}
                          <time>{messageTime(message.created_at)}</time>
                        </div>
                      </div>
                    );
                  })}
                  {activeThread.admin_requested && (
                    <div className={styles.handoffNote}>
                      This conversation has been shared with the support team. Your complete chat history is available to the agent.
                    </div>
                  )}
                  {!activeThread.admin_requested && (
                    <div className={styles.handoffPrompt}>
                      <span>Continue this conversation with a human agent.</span>
                      <button type="button" disabled={sending} onClick={handleRequestAgent}>Contact support</button>
                    </div>
                  )}
                  <div ref={messageEndRef} />
                </div>

                {activeThread.admin_requested && (
                  <>
                    <form className={styles.composer} onSubmit={handleSend}>
                      <input
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        placeholder="Message the support team…"
                        aria-label="Your support message"
                        maxLength={4000}
                      />
                      <label
                        className={styles.attachButton}
                        title="Attach an image or video (25 MB max)"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="m8.5 12.5 6.2-6.2a3.5 3.5 0 0 1 5 5l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5" />
                        </svg>
                        <span className={styles.visuallyHidden}>Attach an image or video (25 MB max)</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime"
                          onClick={(event) => { event.currentTarget.value = ''; }}
                          onChange={handleAttachmentSelection}
                          aria-label="Attach an image or video"
                        />
                      </label>
                      <button type="submit" disabled={sending || (!reply.trim() && !attachment)}>{sending ? 'Sending…' : 'Send'}</button>
                    </form>
                    {attachment && (
                      <div className={styles.attachmentSelection}>
                        <span>{attachment.name}</span>
                        <button type="button" onClick={() => setAttachment(null)}>Remove</button>
                      </div>
                    )}
                    <p className={styles.privacyNote}>Never share your password, one-time passcode, or payment card details in chat.</p>
                  </>
                )}
              </>
            ) : (
              <div className={`${styles.startPanel} ${!contacting ? styles.faqStartPanel : ''}`}>
                {!contacting ? (
                  <div className={styles.faqExperience}>
                    <header className={styles.faqHeader}>
                      <span className={styles.chatAvatar}>S</span>
                      <div>
                        <strong>Addsgo Help</strong>
                        <span>Quick answers to common questions</span>
                      </div>
                      <button type="button" onClick={startHumanChat}>Chat with an agent</button>
                    </header>
                    <div className={styles.faqChat} aria-live="polite">
                      {!faqMessages.length && (
                        <div className={styles.messageRow}>
                          <span className={`${styles.messageAvatar} ${styles.humanAvatar}`}>S</span>
                          <div className={styles.bubble}>
                            <strong>Addsgo Help</strong>
                            <p>Hi! Choose a common question or type your question below and I’ll show the relevant ready-made answer.</p>
                          </div>
                        </div>
                      )}
                      {faqMessages.map((message) => {
                        const mine = message.sender_type === 'user';
                        return (
                          <div key={message.id} className={`${styles.messageRow} ${mine ? styles.mine : ''}`}>
                            {!mine && <span className={`${styles.messageAvatar} ${styles.humanAvatar}`}>S</span>}
                            <div className={`${styles.bubble} ${mine ? styles.userBubble : ''}`}>
                              {!mine && <strong>Addsgo Help</strong>}
                              <p>{message.content}</p>
                              <time>{messageTime(message.created_at)}</time>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messageEndRef} />
                    </div>
                    <div className={styles.quickQuestions}>
                      <span>Common questions</span>
                      <div>
                        {FAQS.map((faq) => (
                          <button type="button" key={faq.question} onClick={() => answerFaqQuestion(faq.question)}>
                            {faq.question}
                          </button>
                        ))}
                      </div>
                    </div>
                    <form
                      className={styles.composer}
                      onSubmit={(event) => {
                        event.preventDefault();
                        answerFaqQuestion(faqQuestion);
                      }}
                    >
                      <input
                        value={faqQuestion}
                        onChange={(event) => setFaqQuestion(event.target.value)}
                        placeholder="Type your question…"
                        aria-label="Ask a support question"
                        maxLength={4000}
                      />
                      <button type="submit" disabled={!faqQuestion.trim()}>Send</button>
                    </form>
                    <p className={styles.privacyNote}>Need more help? Choose “Chat with an agent” to talk to our human support team.</p>
                  </div>
                ) : (
                  <>
                    <span className={styles.welcomeIcon}>S</span>
                    <h2>Chat with support</h2>
                    <p>Tell us what you need help with and a human agent will reply in this conversation.</p>

                    <div className={styles.topicChoices}>
                      <button
                        type="button"
                        className={`${styles.topicChoice} ${topic === 'ad' ? styles.topicSelected : ''}`}
                        onClick={() => setTopic('ad')}
                      >
                        <span className={styles.choiceIcon}>▣</span>
                        <span><strong>About one of my ads</strong><small>Status, expiry, edits and more</small></span>
                        <span className={styles.choiceChevron}>›</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.topicChoice} ${topic === 'general' ? styles.topicSelected : ''}`}
                        onClick={() => {
                          setTopic('general');
                          setListingId('');
                        }}
                      >
                        <span className={styles.choiceIcon}>?</span>
                        <span><strong>Something else</strong><small>Account, safety and using Addsgo</small></span>
                        <span className={styles.choiceChevron}>›</span>
                      </button>
                    </div>

                    {topic && (
                      <form className={styles.newQuestion} onSubmit={handleSend}>
                        {topic === 'ad' && (
                          <label className={styles.adSelect}>
                            <span>Select the ad you need help with</span>
                            <select value={listingId} onChange={(event) => setListingId(event.target.value)} required>
                              <option value="">Choose one of your ads…</option>
                              {listings.map((listing) => (
                                <option key={listing.id} value={listing.id}>{listing.title} · {listing.status}</option>
                              ))}
                            </select>
                            {!listings.length && <small>You haven’t posted an ad yet. Choose “Something else” for general help.</small>}
                          </label>
                        )}

                        {canAsk && (
                          <>
                            <label className={styles.questionLabel} htmlFor="support-question">
                              What would you like help with?
                            </label>
                            <div className={styles.questionComposer}>
                              <textarea
                                id="support-question"
                                value={question}
                                onChange={(event) => setQuestion(event.target.value)}
                                placeholder="Write a message for our support team…"
                                rows={3}
                                maxLength={4000}
                              />
                              <label
                                className={styles.attachButton}
                                title="Attach an image or video (25 MB max)"
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="m8.5 12.5 6.2-6.2a3.5 3.5 0 0 1 5 5l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5" />
                                </svg>
                                <span className={styles.visuallyHidden}>Attach an image or video (25 MB max)</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime"
                                  onClick={(event) => { event.currentTarget.value = ''; }}
                                  onChange={handleAttachmentSelection}
                                  aria-label="Attach an image or video"
                                />
                              </label>
                              <button type="submit" disabled={sending || (!question.trim() && !attachment)}>{sending ? 'Sending…' : 'Start chat'}</button>
                            </div>
                            {attachment && (
                              <div className={styles.attachmentSelection}>
                                <span>{attachment.name}</span>
                                <button type="button" onClick={() => setAttachment(null)}>Remove</button>
                              </div>
                            )}
                          </>
                        )}
                      </form>
                    )}
                    <button type="button" className={styles.backToFaq} onClick={() => setContacting(false)}>Back to quick answers</button>
                    <p className={styles.contactPrivacy}>Never share your password, one-time passcode, or payment card details.</p>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
