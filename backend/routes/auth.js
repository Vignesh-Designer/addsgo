import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { query, withTransaction } from '../database.js';
import { authenticateToken } from '../middleware/auth.js';
import { assertSmsIntegraConfigured, sendSmsIntegraOtp } from '../services/smsIntegra.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dubizzle_super_secret_key_123';
const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS_PER_HOUR = 5;

function normalisePhone(phone) {
  let value = String(phone || '').trim();
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  const digits = value.replace(/\D/g, '');
  if (!value.startsWith('+') && digits.length === 10) value = `+91${digits}`;
  else if (!value.startsWith('+') && digits.length === 12 && digits.startsWith('91')) value = `+${digits}`;
  else if (value.startsWith('+')) value = `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}

function phoneDigits(phone) {
  return phone.replace(/\D/g, '');
}

async function findUsersByPhone(phone) {
  const digits = phoneDigits(phone);
  const localDigits = digits.startsWith('91') ? digits.slice(2) : digits;
  const compactPhone = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', ''), '(', ''), ')', '')";
  return query.all(
    `SELECT * FROM users WHERE ${compactPhone} IN (?, ?) ORDER BY id`,
    [digits, localDigits]
  );
}

async function findUserByPhone(phone) {
  const users = await findUsersByPhone(phone);
  return users[0] || null;
}

function hashOtp(phone, purpose, otp) {
  if (!process.env.OTP_SECRET) {
    const error = new Error('OTP_SECRET is not configured');
    error.code = 'SMS_CONFIGURATION';
    throw error;
  }
  return createHmac('sha256', process.env.OTP_SECRET)
    .update(`${phone}:${purpose}:${otp}`)
    .digest('hex');
}

function isValidOtp(phone, purpose, otp, storedHash) {
  if (!/^\d{6}$/.test(otp) || !/^[a-f\d]{64}$/i.test(storedHash || '')) return false;
  const candidate = Buffer.from(hashOtp(phone, purpose, otp), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function isIndianPhone(phone) {
  return /^91\d{10}$/.test(phoneDigits(phone));
}

async function issueOtp(phone, purpose) {
  assertSmsIntegraConfigured();
  if (!isIndianPhone(phone)) {
    const error = new Error('SMS OTP delivery currently supports Indian +91 phone numbers.');
    error.code = 'SMS_PHONE_UNSUPPORTED';
    throw error;
  }

  await query.run(
    `DELETE FROM auth_otp_challenges
     WHERE expires_at <= CURRENT_TIMESTAMP - INTERVAL '1 day'`
  );
  const otp = String(randomInt(100000, 1000000));
  const result = await query.run(
    `INSERT INTO auth_otp_challenges (
       phone, purpose, code_hash, expires_at, attempts, sent_count,
       window_started_at, last_sent_at, verified_at
     ) VALUES (?, ?, ?, CURRENT_TIMESTAMP + INTERVAL '${OTP_TTL_MINUTES} minutes', 0, 1,
               CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL)
     ON CONFLICT (phone, purpose) DO UPDATE SET
       code_hash = EXCLUDED.code_hash,
       expires_at = EXCLUDED.expires_at,
       attempts = 0,
       sent_count = CASE
         WHEN auth_otp_challenges.window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour' THEN 1
         ELSE auth_otp_challenges.sent_count + 1
       END,
       window_started_at = CASE
         WHEN auth_otp_challenges.window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour' THEN CURRENT_TIMESTAMP
         ELSE auth_otp_challenges.window_started_at
       END,
       last_sent_at = CURRENT_TIMESTAMP,
       verified_at = NULL
     WHERE auth_otp_challenges.last_sent_at <= CURRENT_TIMESTAMP - INTERVAL '60 seconds'
       AND (
         auth_otp_challenges.window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour'
         OR auth_otp_challenges.sent_count < ?
       )
     RETURNING phone`,
    [phone, purpose, hashOtp(phone, purpose, otp), OTP_MAX_SENDS_PER_HOUR]
  );
  if (!result.changes) {
    const error = new Error('Please wait before requesting another OTP.');
    error.code = 'OTP_RATE_LIMIT';
    throw error;
  }

  try {
    await sendSmsIntegraOtp(phone, otp);
  } catch (error) {
    await query.run(
      `UPDATE auth_otp_challenges
       SET code_hash = ?, expires_at = CURRENT_TIMESTAMP, verified_at = NULL
       WHERE phone = ? AND purpose = ?`,
      [hashOtp(phone, purpose, String(randomInt(100000, 1000000))), phone, purpose]
    );
    throw error;
  }
}

function sendOtpError(res, error) {
  if (error.code === 'OTP_RATE_LIMIT') {
    return res.status(429).json({ error: error.message });
  }
  if (error.code === 'SMS_PHONE_UNSUPPORTED') {
    return res.status(400).json({ error: error.message });
  }
  if (error.code === 'SMS_CONFIGURATION') {
    console.error('SMS OTP configuration error:', error.message);
    return res.status(503).json({ error: 'Phone verification is not configured. Please contact support.' });
  }
  console.error('SMS OTP delivery failed:', error.message);
  return res.status(502).json({ error: 'Unable to send the OTP right now. Please try again later.' });
}

router.post('/otp/signup/send', async (req, res) => {
  const phone = normalisePhone(req.body.phone);
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid phone number with its country code' });
  }

  try {
    if (await findUserByPhone(phone)) {
      return res.status(409).json({ error: 'An account already exists for this phone number' });
    }
    await issueOtp(phone, 'signup');
    return res.json({ message: 'A verification code has been sent to your phone.' });
  } catch (error) {
    return sendOtpError(res, error);
  }
});

router.post('/otp/signup/verify', async (req, res) => {
  const phone = normalisePhone(req.body.phone);
  const otp = String(req.body.otp || '').trim();
  if (!phone || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: 'Enter a valid phone number and six-digit OTP' });
  }

  try {
    if (await findUserByPhone(phone)) {
      return res.status(409).json({ error: 'An account already exists for this phone number' });
    }
    const result = await withTransaction(async () => {
      const challenge = await query.get(
        `SELECT code_hash, attempts,
                expires_at > CURRENT_TIMESTAMP AS is_active
         FROM auth_otp_challenges
         WHERE phone = ? AND purpose = 'signup'
         FOR UPDATE`,
        [phone]
      );
      if (!challenge || !challenge.is_active || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        return 'expired';
      }
      if (!isValidOtp(phone, 'signup', otp, challenge.code_hash)) {
        await query.run(
          `UPDATE auth_otp_challenges SET attempts = attempts + 1
           WHERE phone = ? AND purpose = 'signup'`,
          [phone]
        );
        return 'invalid';
      }
      await query.run(
        `UPDATE auth_otp_challenges SET verified_at = CURRENT_TIMESTAMP
         WHERE phone = ? AND purpose = 'signup'`,
        [phone]
      );
      return 'verified';
    });

    if (result === 'expired') {
      return res.status(400).json({ error: 'The OTP has expired. Request a new one and try again.' });
    }
    if (result === 'invalid') {
      return res.status(400).json({ error: 'Invalid OTP. Check the code and try again.' });
    }
    return res.json({ message: 'Phone number verified.' });
  } catch (error) {
    console.error('Failed to verify signup OTP:', error);
    return res.status(500).json({ error: 'Unable to verify the OTP right now' });
  }
});

router.post('/password/forgot', async (req, res) => {
  const phone = normalisePhone(req.body.phone);
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid phone number with its country code' });
  }

  try {
    const matchingUsers = await findUsersByPhone(phone);
    if (matchingUsers.length === 1) await issueOtp(phone, 'password_reset');
    return res.json({
      message: 'If an account exists for this phone number, a password reset code has been sent.',
    });
  } catch (error) {
    return sendOtpError(res, error);
  }
});

router.post('/password/verify', async (req, res) => {
  const phone = normalisePhone(req.body.phone);
  const otp = String(req.body.otp || '').trim();
  if (!phone || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: 'Enter a valid phone number and six-digit OTP' });
  }

  try {
    const result = await withTransaction(async () => {
      const challenge = await query.get(
        `SELECT code_hash, attempts,
                expires_at > CURRENT_TIMESTAMP AS is_active
         FROM auth_otp_challenges
         WHERE phone = ? AND purpose = 'password_reset'
         FOR UPDATE`,
        [phone]
      );
      if (!challenge || !challenge.is_active || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        return 'expired';
      }
      if (!isValidOtp(phone, 'password_reset', otp, challenge.code_hash)) {
        await query.run(
          `UPDATE auth_otp_challenges SET attempts = attempts + 1
           WHERE phone = ? AND purpose = 'password_reset'`,
          [phone]
        );
        return 'invalid';
      }

      await query.run(
        `UPDATE auth_otp_challenges SET verified_at = CURRENT_TIMESTAMP
         WHERE phone = ? AND purpose = 'password_reset'`,
        [phone]
      );
      return 'verified';
    });

    if (result === 'expired') {
      return res.status(400).json({ error: 'The OTP has expired. Request a new one and try again.' });
    }
    if (result === 'invalid') {
      return res.status(400).json({ error: 'Invalid OTP. Check the code and try again.' });
    }
    return res.json({ message: 'Phone number verified. You can now set a new password.' });
  } catch (error) {
    console.error('Failed to verify password reset OTP:', error);
    return res.status(500).json({ error: 'Unable to verify the OTP right now' });
  }
});

router.post('/password/reset', async (req, res) => {
  const phone = normalisePhone(req.body.phone);
  const password = String(req.body.password || '');
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid phone number' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));
    const result = await withTransaction(async () => {
      const challenge = await query.get(
        `SELECT attempts, verified_at IS NOT NULL AS is_verified,
                expires_at > CURRENT_TIMESTAMP AS is_active
         FROM auth_otp_challenges
         WHERE phone = ? AND purpose = 'password_reset'
         FOR UPDATE`,
        [phone]
      );
      if (!challenge || !challenge.is_active || challenge.attempts >= OTP_MAX_ATTEMPTS) {
        return 'expired';
      }
      if (!challenge.is_verified) {
        return 'not_verified';
      }

      const users = await findUsersByPhone(phone);
      if (users.length !== 1) {
        await query.run(
          'DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?',
          [phone, 'password_reset']
        );
        return 'not_found';
      }
      const [user] = users;
      await query.run('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, user.id]);
      await query.run(
        'DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?',
        [phone, 'password_reset']
      );
      return 'reset';
    });

    if (result === 'expired') {
      return res.status(400).json({ error: 'The OTP has expired. Request a new one and try again.' });
    }
    if (result === 'not_verified') {
      return res.status(403).json({ error: 'Verify the OTP before changing your password.' });
    }
    if (result === 'not_found') {
      return res.status(400).json({ error: 'The password reset could not be completed. Request a new code.' });
    }
    return res.json({ message: 'Your password has been changed. You can now log in.' });
  } catch (error) {
    console.error('Failed to reset password:', error);
    return res.status(500).json({ error: 'Unable to reset your password right now' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await query.get(
      `SELECT id, email, full_name, phone, whatsapp_phone,
              whatsapp_same_as_phone, role,
              subscription_end_date, created_at
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const {
    email,
    password,
    fullName,
    phone,
    whatsappPhone,
    whatsappSameAsPhone,
  } = req.body;
  const sameAsPhone = whatsappSameAsPhone === true;
  const normalizedPhone = String(phone || '').trim();
  const normalizedWhatsappPhone = sameAsPhone
    ? normalizedPhone
    : String(whatsappPhone || '').trim();

  const phoneE164 = normalisePhone(normalizedPhone);
  const requiredEmail = String(email || '').trim().toLowerCase();
  if (!requiredEmail || !password || !fullName || !phoneE164 || !normalizedWhatsappPhone) {
    return res.status(400).json({
      error: 'Email address, password, full name, a valid phone number, and WhatsApp number are required',
    });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requiredEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }

  try {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const registrationResult = await withTransaction(async () => {
      const verification = await query.get(
        `SELECT phone FROM auth_otp_challenges
         WHERE phone = ? AND purpose = 'signup'
           AND verified_at IS NOT NULL AND expires_at > CURRENT_TIMESTAMP
           AND attempts < ?
         FOR UPDATE`,
        [phoneE164, OTP_MAX_ATTEMPTS]
      );
      if (!verification) return { status: 'phone_not_verified' };
      if (await findUserByPhone(phoneE164)) return { status: 'phone_exists' };
      if (await query.get('SELECT id FROM users WHERE lower(email) = lower(?)', [requiredEmail])) {
        return { status: 'email_exists' };
      }

      const createdUser = await query.run(
        `INSERT INTO users (
           email, password_hash, full_name, phone,
           whatsapp_phone, whatsapp_same_as_phone, approval_status, phone_verified_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'approved', CURRENT_TIMESTAMP)`,
        [
          requiredEmail,
          passwordHash,
          fullName,
          phoneE164,
          normalizedWhatsappPhone,
          sameAsPhone ? 1 : 0,
        ]
      );
      await query.run(
        'DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?',
        [phoneE164, 'signup']
      );
      return { status: 'registered', userId: createdUser.id };
    });

    if (registrationResult.status === 'phone_not_verified') {
      return res.status(403).json({ error: 'Verify your phone number with an OTP before registering' });
    }
    if (registrationResult.status === 'phone_exists') {
      return res.status(409).json({ error: 'An account already exists for this phone number' });
    }
    if (registrationResult.status === 'email_exists') {
      return res.status(409).json({ error: 'An account already exists for this email address' });
    }
    const user = await query.get(
      `SELECT id, email, full_name, phone, whatsapp_phone,
              whatsapp_same_as_phone, role, subscription_end_date
       FROM users WHERE id = ?`,
      [registrationResult.userId]
    );
    if (!user) {
      throw new Error('Registered user could not be loaded');
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    return res.status(201).json({
      token,
      user,
      message: 'Your account has been created.',
    });
  } catch (err) {
    console.error(err);
    if (err.code === 'SQLITE_CONSTRAINT' || err.code === '23505') {
      return res.status(409).json({ error: 'An account already exists for this phone number or email address' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/auth/contact - Update the signed-in user's phone and WhatsApp numbers.
router.put('/contact', authenticateToken, async (req, res) => {
  const { phone, whatsappPhone, whatsappSameAsPhone } = req.body;
  const sameAsPhone = whatsappSameAsPhone === true;
  const normalizedPhone = String(phone || '').trim();
  const normalizedWhatsappPhone = sameAsPhone
    ? normalizedPhone
    : String(whatsappPhone || '').trim();

  if (!normalizedPhone || !normalizedWhatsappPhone) {
    return res.status(400).json({
      error: 'Phone and WhatsApp numbers are required',
    });
  }

  try {
    const phoneE164 = normalisePhone(normalizedPhone);
    if (!phoneE164) {
      return res.status(400).json({ error: 'Enter a valid phone number with its country code' });
    }
    const currentUser = await query.get('SELECT phone FROM users WHERE id = ?', [req.user.id]);
    if (!currentUser) return res.status(404).json({ error: 'User not found' });
    const matchingUsers = await findUsersByPhone(phoneE164);
    if (matchingUsers.some((user) => Number(user.id) !== Number(req.user.id))) {
      return res.status(409).json({ error: 'An account already exists for this phone number' });
    }

    await query.run(
      `UPDATE users
       SET phone = ?, whatsapp_phone = ?, whatsapp_same_as_phone = ?,
           phone_verified_at = NULL
       WHERE id = ?`,
      [
        phoneE164,
        normalizedWhatsappPhone,
        sameAsPhone ? 1 : 0,
        req.user.id,
      ]
    );

    const user = await query.get(
      `SELECT id, email, full_name, phone, whatsapp_phone,
              whatsapp_same_as_phone, role, subscription_end_date, created_at
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user });
  } catch (err) {
    console.error('Failed to update contact details:', err);
    if (err.code === 'SQLITE_CONSTRAINT' || err.code === '23505') {
      return res.status(409).json({ error: 'An account already exists for this phone number' });
    }
    return res.status(500).json({ error: 'Unable to update contact details' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || req.body.phone || '').trim();
  const password = String(req.body.password || '');
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  const phone = isEmail ? null : normalisePhone(identifier);

  if ((!isEmail && !phone) || !password) {
    return res.status(400).json({ error: 'Enter a valid email or phone number and password' });
  }

  try {
    const candidates = isEmail
      ? await query.all('SELECT * FROM users WHERE lower(email) = lower(?) ORDER BY id', [identifier])
      : await findUsersByPhone(phone);
    let user = null;
    for (const candidate of candidates) {
      if (await bcrypt.compare(password, candidate.password_hash)) {
        user = candidate;
        break;
      }
    }
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or phone number or password' });
    }

    if (user.role === 'banned') {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    }

    // Generate JWT

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        phone: user.phone,
        whatsapp_phone: user.whatsapp_phone,
        whatsapp_same_as_phone: user.whatsapp_same_as_phone,
        role: user.role,
        subscription_end_date: user.subscription_end_date
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/auth/upgrade - Upgrade subscription
router.put('/upgrade', authenticateToken, async (req, res) => {
  try {
    await query.run(
      "UPDATE users SET subscription_end_date = CURRENT_TIMESTAMP + INTERVAL '30 days' WHERE id = ?",
      [req.user.id]
    );
    res.json({ message: 'Account upgraded to Premium Tier successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
