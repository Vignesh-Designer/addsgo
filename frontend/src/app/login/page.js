'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../utils/api';
import PasswordInput from '../../components/PasswordInput';
import styles from '../auth.module.css';

function LoginContent() {
  const { user, login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [resetStep, setResetStep] = useState('phone');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');

  // If already logged in, redirect away
  useEffect(() => {
    if (user) {
      router.push(redirect);
    }
  }, [user, redirect, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please fill in all fields');
      return;
    }

    try {
      setError('');
      setSubmitting(true);
      await login(identifier.trim(), password);
      router.push(redirect);
    } catch (err) {
      console.error(err);
      const message = err.message || '';
      setError(
        /invalid email or phone|valid email or phone/i.test(message)
          ? 'Invalid email address or phone number or password'
          : message || 'Invalid email address or phone number or password'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestResetOtp = async () => {
    if (!resetPhone.trim()) {
      setResetError('Enter your phone number');
      return;
    }
    try {
      setResetError('');
      setResetMessage('');
      setResetSubmitting(true);
      const result = await api.requestPasswordResetOtp(resetPhone.trim());
      setResetOtp('');
      setResetPassword('');
      setConfirmResetPassword('');
      setResetStep('otp');
      setResetMessage(result.message);
    } catch (err) {
      setResetError(err.message || 'Unable to request a password reset code');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleCancelPasswordReset = () => {
    setShowForgotPassword(false);
    setResetStep('phone');
    setResetPhone('');
    setResetOtp('');
    setResetPassword('');
    setConfirmResetPassword('');
    setResetError('');
    setResetMessage('');
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setResetError('Enter the six-digit OTP sent to your phone');
      return;
    }
    try {
      setResetError('');
      setResetMessage('');
      setResetSubmitting(true);
      const result = await api.verifyPasswordResetOtp(resetPhone.trim(), resetOtp.trim());
      setResetStep('password');
      setResetMessage(result.message);
    } catch (err) {
      setResetError(err.message || 'Unable to verify the OTP');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (resetPassword.length < 6) {
      setResetError('Password must be at least 6 characters long');
      return;
    }
    if (resetPassword !== confirmResetPassword) {
      setResetError('Passwords do not match');
      return;
    }
    try {
      setResetError('');
      setResetMessage('');
      setResetSubmitting(true);
      const result = await api.resetPassword(resetPhone.trim(), resetPassword);
      setResetMessage(result.message);
      setShowForgotPassword(false);
      setPassword('');
      setIdentifier(resetPhone.trim());
      setResetPhone('');
      setResetOtp('');
      setResetPassword('');
      setConfirmResetPassword('');
      setResetStep('phone');
    } catch (err) {
      setResetError(err.message || 'Unable to reset your password');
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <h2 className={styles.title}>Login to Addsgo</h2>
        <p className={styles.subtitle}>Enter your credentials to manage ads and messages</p>

        {error && !showForgotPassword && <div className={styles.errorAlert}>{error}</div>}
        {resetError && showForgotPassword && <div className={styles.errorAlert}>{resetError}</div>}
        {resetMessage && <div className={styles.successAlert} role="status">{resetMessage}</div>}

        {showForgotPassword ? (
          <div className={styles.form}>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="reset-phone">Phone Number</label>
              <input
                id="reset-phone"
                type="tel"
                placeholder="e.g. +91 98765 43210"
                value={resetPhone}
                onChange={(e) => {
                  setResetPhone(e.target.value);
                  setResetStep('phone');
                  setResetOtp('');
                  setResetMessage('');
                }}
                className={styles.input}
                autoComplete="tel"
                required
              />
              {resetStep === 'phone' && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleRequestResetOtp}
                  disabled={resetSubmitting}
                >
                  {resetSubmitting ? 'Sending...' : 'Send reset OTP'}
                </button>
              )}
            </div>

            {resetStep === 'otp' && (
              <form onSubmit={handleVerifyResetOtp} className={styles.form}>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="reset-otp">Phone verification code</label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={styles.input}
                    required
                  />
                </div>
                <button type="submit" disabled={resetSubmitting} className={styles.submitBtn}>
                  {resetSubmitting ? 'Verifying...' : 'Verify OTP'}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleRequestResetOtp}
                  disabled={resetSubmitting}
                >
                  {resetSubmitting ? 'Sending...' : 'Resend OTP'}
                </button>
              </form>
            )}

            {resetStep === 'password' && (
              <form onSubmit={handleResetPassword} className={styles.form}>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="reset-password">New Password</label>
                  <PasswordInput
                    id="reset-password"
                    autoComplete="new-password"
                    placeholder="Min 6 characters"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.label} htmlFor="confirm-reset-password">Confirm New Password</label>
                  <PasswordInput
                    id="confirm-reset-password"
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    value={confirmResetPassword}
                    onChange={(e) => setConfirmResetPassword(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" disabled={resetSubmitting} className={styles.submitBtn}>
                  {resetSubmitting ? 'Updating password...' : 'Change password'}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleRequestResetOtp}
                  disabled={resetSubmitting}
                >
                  Request a new OTP
                </button>
              </form>
            )}
            <p className={styles.switchLink}>
              <button type="button" className={styles.inlineButton} onClick={handleCancelPasswordReset}>
                Back to login
              </button>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.formGroup}>
            <label className={styles.label}>Email Address or Phone Number</label>
            <input
              type="text"
              placeholder="Enter your email address or phone number"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className={styles.input}
              autoComplete="username"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="login-password">Password</label>
            <PasswordInput
              id="login-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <p className={styles.forgotLink}>
            <button type="button" className={styles.inlineButton} onClick={() => {
              setShowForgotPassword(true);
              setError('');
              setResetStep('phone');
              setResetPhone('');
              setResetOtp('');
              setResetPassword('');
              setConfirmResetPassword('');
              setResetMessage('');
              setResetError('');
            }}>
              Forgot password?
            </button>
          </p>

          <button type="submit" disabled={submitting} className={styles.submitBtn}>
            {submitting ? 'Logging in...' : 'Login'}
          </button>
        </form>
        )}

        <p className={styles.switchLink}>
          Don&apos;t have an account? <Link href={`/signup?redirect=${encodeURIComponent(redirect)}`}>Sign up here</Link>
        </p>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', justifyContent: 'center', padding: '100px 0', width: '100%' }}>
        <div style={{ border: '4px solid var(--border-color)', borderTop: '4px solid var(--primary)', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite' }}></div>
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
