'use client';

import { useState } from 'react';
import styles from '../app/auth.module.css';

export default function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = false,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.passwordControl}>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`${styles.input} ${styles.passwordInput}`}
        required={required}
      />
      <button
        type="button"
        className={styles.passwordToggle}
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={id}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
