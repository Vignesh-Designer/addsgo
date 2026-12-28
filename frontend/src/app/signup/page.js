'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import PasswordInput from '../../components/PasswordInput';
import styles from '../auth.module.css';

function SignupContent() {
  const { user, register } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappSameAsPhone, setWhatsappSameAsPhone] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // If already logged in, redirect away
  useEffect(() => {
    if (user) {
      router.push(redirect);
    }
  }, [user, redirect, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !fullName || !phone || (!whatsappSameAsPhone && !whatsappPhone) || !password) {
      setError('Please fill in all required fields');
      return;
    }

    if (!phoneVerified) {
      setError('Verify your phone number with an OTP before registering');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    try {
      setError('');
      setStatus('');
      setSubmitting(true);
      const result = await register(email, password, fullName, phone, {
        whatsappPhone: whatsappSameAsPhone ? phone : whatsappPhone,
        whatsappSameAsPhone,
      });
      setStatus(result.message);
      router.push(redirect);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      setError('Enter your phone number before requesting an OTP');
      return;
    }
    try {
      setError('');
      setStatus('');
      setSendingOtp(true);
      const result = await api.requestSignupOtp(phone.trim());
      setStatus(result.message);
    } catch (err) {
      setError(err.message || 'Unable to send the OTP');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the six-digit OTP sent to your phone');
      return;
    }
    try {
      setError('');
      setStatus('');
      setVerifyingOtp(true);
      const result = await api.verifySignupOtp(phone.trim(), otp.trim());
      setPhoneVerified(true);
      setStatus(result.message);
    } catch (err) {
      setError(err.message || 'Unable to verify the OTP');
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <h2 className={styles.title}>Join Addsgo</h2>
        <p className={styles.subtitle}>Create an account to post ads and start chatting</p>

        {error && <div className={styles.errorAlert}>{error}</div>}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.formGroup}>
            <label className={styles.label}>Full Name *</label>
            <input
              type="text"
              placeholder="e.g. John Doe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={styles.input}
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Email Address *</label>
            <input
              type="email"
              placeholder="e.g. john@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={styles.input}
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Phone Number *</label>
            <input
              type="tel"
              placeholder="e.g. +91 98765 43210"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setPhoneVerified(false);
                setOtp('');
                setStatus('');
              }}
              className={styles.input}
              autoComplete="tel"
              required
            />
            {!phoneVerified && (
              <>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleSendOtp}
                  disabled={sendingOtp || verifyingOtp}
                >
                  {sendingOtp ? 'Sending OTP...' : 'Send phone OTP'}
                </button>
                <label className={styles.label} htmlFor="signup-otp">Phone verification code</label>
                <div className={styles.otpRow}>
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={styles.input}
                  />
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={handleVerifyOtp}
                    disabled={verifyingOtp || sendingOtp || otp.length !== 6}
                  >
                    {verifyingOtp ? 'Verifying...' : 'Verify'}
                  </button>
                </div>
              </>
            )}
          </div>

          {status && <div className={styles.successAlert} role="status">{status}</div>}

          <div className={styles.formGroup}>
            <label className={styles.label}>WhatsApp Number *</label>
            {!whatsappSameAsPhone && (
              <input
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                className={styles.input}
                required
              />
            )}
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={whatsappSameAsPhone}
                onChange={(e) => setWhatsappSameAsPhone(e.target.checked)}
              />
              WhatsApp number is the same as my phone number
            </label>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="signup-password">Password *</label>
            <PasswordInput
              id="signup-password"
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="signup-confirm-password">Confirm Password *</label>
            <PasswordInput
              id="signup-confirm-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <button type="submit" disabled={submitting || !phoneVerified} className={styles.submitBtn}>
            {submitting ? 'Registering...' : 'Register'}
          </button>
        </form>

        <p className={styles.switchLink}>
          Already have an account? <Link href={`/login?redirect=${encodeURIComponent(redirect)}`}>Login here</Link>
        </p>
      </div>
    </div>
  );
}

export default function Signup() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', justifyContent: 'center', padding: '100px 0', width: '100%' }}>
        <div style={{ border: '4px solid var(--border-color)', borderTop: '4px solid var(--primary)', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite' }}></div>
      </div>
    }>
      <Suspense fallback={null}>
        <SignupContent />
      </Suspense>
    </Suspense>
  );
}
