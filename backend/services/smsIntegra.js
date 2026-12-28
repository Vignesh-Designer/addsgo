import https from 'node:https';
import { URLSearchParams } from 'node:url';

const SMSINTEGRA_URL = 'https://smsintegra.net/api/smsapipost.aspx';

export function assertSmsIntegraConfigured() {
  const requiredSettings = [
    'SMSINTEGRA_USERNAME',
    'SMSINTEGRA_PASSWORD',
    'SMSINTEGRA_SENDER_ID',
    'SMSINTEGRA_ENTITY_ID',
    'SMSINTEGRA_TEMPLATE_ID',
    'SMSINTEGRA_OTP_MESSAGE_TEMPLATE',
    'OTP_SECRET',
  ];
  const missingSettings = requiredSettings.filter((setting) => !process.env[setting]);
  if (missingSettings.length) {
    const error = new Error(`Missing SMS OTP configuration: ${missingSettings.join(', ')}`);
    error.code = 'SMS_CONFIGURATION';
    throw error;
  }
  if (!process.env.SMSINTEGRA_OTP_MESSAGE_TEMPLATE.includes('{otp}')) {
    const error = new Error('SMSINTEGRA_OTP_MESSAGE_TEMPLATE must include {otp}');
    error.code = 'SMS_CONFIGURATION';
    throw error;
  }
}

function getProviderTimestamp(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.month}-${values.day}-${values.year} ${values.hour}:${values.minute}:${values.second} ${values.dayPeriod}`;
}

function postSms(formData) {
  return new Promise((resolve, reject) => {
    const body = formData.toString();
    const request = https.request(
      SMSINTEGRA_URL,
      {
        method: 'POST',
        agent: new https.Agent({ minVersion: 'TLSv1.2' }),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 15000,
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            statusCode: response.statusCode,
            body: Buffer.concat(chunks).toString('utf8').trim(),
          });
        });
      }
    );

    request.on('timeout', () => request.destroy(new Error('SMSIntegra request timed out')));
    request.on('error', reject);
    request.end(body);
  });
}

export async function sendSmsIntegraOtp(phone, otp) {
  assertSmsIntegraConfigured();
  const mobile = phone.replace(/\D/g, '');
  if (!/^91\d{10}$/.test(mobile)) {
    const error = new Error('SMSIntegra OTP delivery currently supports Indian +91 phone numbers.');
    error.code = 'SMS_PHONE_UNSUPPORTED';
    throw error;
  }

  const message = process.env.SMSINTEGRA_OTP_MESSAGE_TEMPLATE.replaceAll('{otp}', otp);
  const formData = new URLSearchParams({
    uid: process.env.SMSINTEGRA_USERNAME,
    pwd: process.env.SMSINTEGRA_PASSWORD,
    type: '0',
    mobile,
    sid: process.env.SMSINTEGRA_SENDER_ID,
    msg: message,
    dtTimeNow: getProviderTimestamp(new Date()),
    entityid: process.env.SMSINTEGRA_ENTITY_ID,
    tempid: process.env.SMSINTEGRA_TEMPLATE_ID,
  });

  const response = await postSms(formData);
  if (response.statusCode < 200 || response.statusCode >= 300 || !/^100\s*-/.test(response.body)) {
    const providerCode = response.body.match(/^(\d+)/)?.[1];
    const error = new Error(
      providerCode
        ? `SMSIntegra rejected the OTP request with response code ${providerCode}`
        : 'SMSIntegra did not confirm delivery of the OTP'
    );
    error.code = 'SMS_DELIVERY';
    throw error;
  }
}
