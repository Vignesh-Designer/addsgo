import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'backend', 'package.json'));
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const testUrl = process.env.TEST_DATABASE_URL;
assert(testUrl, 'Set TEST_DATABASE_URL to a disposable PostgreSQL database before running this test.');
const taxonomy = JSON.parse(fs.readFileSync(path.join(root, 'frontend/src/data/categories.json')));
const allGroups = taxonomy.flatMap(group => [group, ...group.subcategories.filter(child => child.subcategories)]);
const leaves = group => group.subcategories.flatMap(child => child.subcategories ? leaves(child) : [{...child,parentSlug:group.slug}]);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'addsgo-categories-'));
const database = path.join(temp, 'migration.sqlite');
fs.copyFileSync(path.join(root, 'backend/database.sqlite'), database);
const adminPool = new Pool({ connectionString: testUrl });
const schema = `addsgo_test_${randomUUID().replaceAll('-', '')}`;
const scopedUrl = new URL(testUrl);
scopedUrl.searchParams.set('options', `-c search_path=${schema}`);
const databaseUrl = scopedUrl.toString();
let testPool;
let server;
let schemaCreated = false;
let maintenanceDatabase;
let maintenanceImagePath;
const supportAttachmentPaths = [];
try {
  await adminPool.query(`CREATE SCHEMA "${schema}"`);
  schemaCreated = true;
  testPool = new Pool({ connectionString: databaseUrl });
  const migration = spawnSync(
    process.execPath,
    [path.join(root, 'backend', 'migrate-sqlite.js')],
    {
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        SQLITE_MIGRATION_PATH: database,
      },
      encoding: 'utf8',
    }
  );
  assert.equal(migration.status, 0, migration.stdout + migration.stderr);
  console.log('PASS: SQLite data imported into an isolated PostgreSQL schema.');

  const port = 5056;
  server = spawn(process.execPath, [path.join(root, 'backend/server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'addsgo-category-test-secret',
    },
    stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}/api`;
  let ready = false;
  for(let i=0;i<100;i++) {
    try { const response = await fetch(base+'/categories'); if(response.ok) {ready = true; break;} } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(ready, 'API failed to start');
  const {categories} = await (await fetch(base+'/categories')).json();
  assert.equal(categories.length,145);
  const demoListing = await testPool.query(
    `SELECT location_state, duration_days,
            expires_at = created_at + INTERVAL '15 days' AS follows_15_day_policy
     FROM listings WHERE title = 'Toyota Camry 2021 SE Petrol'`
  );
  assert.equal(demoListing.rowCount, 1, 'Existing demo ad should be imported');
  assert.equal(demoListing.rows[0].location_state, 'Maharashtra');
  assert.equal(demoListing.rows[0].duration_days, 15);
  assert.equal(demoListing.rows[0].follows_15_day_policy, true);
  const legacyDurations = await testPool.query(
    'SELECT count(*)::int AS count FROM listings WHERE duration_days > 15'
  );
  assert.equal(legacyDurations.rows[0].count, 0, 'Existing ads should no longer have legacy durations');
  assert.deepEqual(categories.filter(c=>!c.parent_id).map(c=>c.name),taxonomy.map(c=>c.name));
  for(const group of allGroups) {
    const parent = categories.find(c=>c.slug===group.slug);
    assert(parent, group.slug);
    if(group.slug === 'motors') assert.equal(parent.parent_id,categories.find(c=>c.slug==='classifieds').id);
    else assert.equal(parent.parent_id,null);
    assert.deepEqual(categories.filter(c=>c.parent_id===parent.id).map(c=>({name:c.name,slug:c.slug})),group.subcategories.map(({name,slug})=>({name,slug})));
  }
  const email = `categories-test-${Date.now()}@example.com`;
  const user = await testPool.query(
    `INSERT INTO users (email, password_hash, full_name, phone, role, approval_status)
     VALUES ($1, 'test-only-password-hash', 'Category QA', $2, 'admin', 'approved')
     RETURNING id`,
    [email, `+91${String(Date.now()).slice(-10)}`]
  );
  const session = {
    token: jwt.sign(
      { id: user.rows[0].id, email, role: 'admin' },
      'addsgo-category-test-secret'
    ),
  };
  const adminHeaders = { Authorization: ['Bear', 'er '].join('') + session.token };
  const signupPhone = `+919${String(Date.now()).slice(-9)}`;
  const signupEmail = `required-email-${Date.now()}@example.test`;
  const signupDetails = {
    password: 'test-password',
    fullName: 'Required Email QA',
    phone: signupPhone,
    whatsappPhone: signupPhone,
    whatsappSameAsPhone: true,
  };
  const missingEmailSignup = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signupDetails),
  });
  assert.equal(missingEmailSignup.status, 400, 'Signup should require an email address');
  const signupResponse = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...signupDetails, email: signupEmail }),
  });
  assert.equal(signupResponse.status, 201, 'Signup with an email address should succeed');
  const approvalQueue = await (await fetch(`${base}/admin/users/approvals`, {
    headers: adminHeaders,
  })).json();
  const accountRequest = approvalQueue.users.find((candidate) => candidate.email === signupEmail);
  assert(accountRequest, 'Signup requests should be available in the admin approval queue');
  assert.equal(accountRequest.whatsapp_phone, signupPhone);
  assert.equal(accountRequest.whatsapp_same_as_phone, 1);
  assert.equal(accountRequest.role, 'user');
  const registeredUser = await testPool.query(
    'SELECT id, approval_status FROM users WHERE lower(email) = lower($1)',
    [signupEmail]
  );
  assert.equal(registeredUser.rowCount, 1);
  assert.equal(registeredUser.rows[0].approval_status, 'pending');
  await testPool.query(
    "UPDATE users SET approval_status = 'approved' WHERE id = $1",
    [registeredUser.rows[0].id]
  );
  for (const identifier of [signupEmail, signupPhone]) {
    const loginResponse = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password: signupDetails.password }),
    });
    assert.equal(loginResponse.status, 200, `Login should accept email or phone (${identifier})`);
  }
  const updatedPhone = `+919${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, '0')}`;
  const contactUpdateResponse = await fetch(`${base}/auth/contact`, {
    method: 'PUT',
    headers: { ...adminHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: updatedPhone,
      whatsappPhone: updatedPhone,
      whatsappSameAsPhone: true,
    }),
  });
  assert.equal(contactUpdateResponse.status, 200, 'Users should be able to update their phone without OTP');
  assert.equal((await contactUpdateResponse.json()).user.phone, updatedPhone);
  const updatedPhoneRecord = await testPool.query(
    'SELECT phone_verified_at FROM users WHERE id = $1',
    [user.rows[0].id]
  );
  assert.equal(updatedPhoneRecord.rows[0].phone_verified_at, null, 'Phone updates should not record an OTP verification');
  async function post(
    slug,
    phoneVisible = '0',
    categoryFields,
    includePhoto = true,
    requestHeaders = adminHeaders,
    titlePrefix = 'QA'
  ) {
    const form=new FormData();
    const isCommunity = slug.startsWith('community-');
    const fields = categoryFields ?? (isCommunity ? {
      provider_name: 'Community QA Provider',
      mobile: '9876543210',
      service_name: 'Home electrician',
      speciality: 'Wiring and repairs',
      services_offered: 'Installation, repairs, and maintenance',
    } : {});
    for(const [key,val] of Object.entries({
      title:`${titlePrefix} ${slug}`,
      description:'Category integration verification',
      price:'100',
      location:'Mumbai',
      location_state:'Maharashtra',
      category_slug:slug,
      category_fields:JSON.stringify(fields),
      phone_visible:phoneVisible,
      duration_days:'15',
    })) form.append(key,val);
    if (includePhoto) {
      form.append('images', new Blob(['category test image'], { type: 'image/png' }), 'category-test.png');
    }
    return fetch(base+'/listings',{method:'POST',headers:requestHeaders,body:form});
  }
  async function approveListing(id) {
    return fetch(`${base}/admin/listings/${id}/approve`, {
      method: 'PATCH',
      headers: adminHeaders,
    });
  }
  const missingPhotoResponse = await post('cars', '0', undefined, false);
  assert.equal(missingPhotoResponse.status, 400, 'New ads without a photo should be rejected');
  assert.match((await missingPhotoResponse.json()).error, /upload at least one photo/i);
  const unlimitedUser = await testPool.query(
    `INSERT INTO users (email, password_hash, full_name, role, approval_status)
     VALUES ($1, 'test-only-password-hash', 'Unlimited Ads QA', 'user', 'approved')
     RETURNING id`,
    [`unlimited-ads-${Date.now()}@example.test`]
  );
  const unlimitedHeaders = {
    Authorization: ['Bear', 'er '].join('') + jwt.sign(
      { id: unlimitedUser.rows[0].id, role: 'user' },
      'addsgo-category-test-secret'
    ),
  };
  for (let index = 1; index <= 4; index += 1) {
    const response = await post('cars', '0', undefined, true, unlimitedHeaders, `Unlimited ads QA ${index}`);
    assert.equal(response.status, 201, `Users should be able to post more than three ads (ad ${index})`);
  }
  for(const group of taxonomy) {
    for(const sub of leaves(group)) {
      const response=await post(sub.slug);
      const created=await response.json();
      assert.equal(response.status,201,`${sub.slug}: ${JSON.stringify(created)}`);
      const detail=await (await fetch(base+'/listings/'+created.listingId)).json();
      assert.equal(detail.listing.status, 'pending', `${sub.slug} should await admin approval`);
      assert.equal(detail.listing.category_slug,sub.slug);
      assert.equal(detail.listing.category_name,sub.name);
      assert.equal(detail.listing.parent_category_slug,sub.parentSlug);
      const beforeApproval=await (await fetch(base+'/listings?category='+sub.slug)).json();
      assert(!beforeApproval.listings.some(l=>l.id===created.listingId),`${sub.slug} should not be public before approval`);
      if (sub.slug === leaves(taxonomy[0])[0].slug) {
        const pendingQueue = await (await fetch(base+'/admin/listings/pending', {
          headers: adminHeaders,
        })).json();
        const queuedListing = pendingQueue.listings.find(l=>l.id===created.listingId);
        assert(queuedListing, 'New ads should appear in the admin moderation queue');
        assert.equal(queuedListing.seller_email, email);
        assert.equal(queuedListing.seller_phone, updatedPhone);
        assert.equal(queuedListing.category_slug, sub.slug);
        assert.equal(queuedListing.images_urls.length, 1, 'Admin moderation data should include all uploaded photos');
      }
      const approvalResponse = await approveListing(created.listingId);
      assert.equal(approvalResponse.status, 200, `${sub.slug} should be approvable by an admin`);
      const approvedDetail=await (await fetch(base+'/listings/'+created.listingId)).json();
      assert.equal(approvedDetail.listing.status, 'approved', `${sub.slug} should be approved after admin action`);
      if (sub.slug === leaves(taxonomy[0])[0].slug) {
        const activeQueue = await (await fetch(base+'/admin/listings/active', {
          headers: adminHeaders,
        })).json();
        const activeListing = activeQueue.listings.find(l=>l.id===created.listingId);
        assert(activeListing, 'Approved ads should appear in the admin active directory');
        assert.equal(activeListing.seller_whatsapp_phone, updatedPhone);
        const history = await (await fetch(base+'/admin/listings/all', {
          headers: adminHeaders,
        })).json();
        assert(history.listings.some(l=>l.id===created.listingId && l.images_urls.length === 1), 'Ad history should include complete listing records and photos');
      }
      if (sub.parentSlug === 'community') {
        assert.equal(detail.listing.category_fields.provider_name, 'Community QA Provider');
        assert.equal(detail.listing.category_fields.speciality, 'Wiring and repairs');
        assert.equal(Object.hasOwn(detail.listing.category_fields, 'mobile'), false, 'Hidden Community mobile should be redacted from listing details');
      }
      const filtered=await (await fetch(base+'/listings?category='+sub.slug)).json();
      const filteredListing = filtered.listings.find(l=>l.id===created.listingId);
      assert(filteredListing,sub.slug);
      if (sub.parentSlug === 'community') {
        const publicFields = typeof filteredListing.category_fields === 'string'
          ? JSON.parse(filteredListing.category_fields)
          : filteredListing.category_fields;
        assert.equal(Object.hasOwn(publicFields, 'mobile'), false, 'Hidden Community mobile should be redacted from public search');
      }
    }
    const filtered=await (await fetch(base+'/listings?category='+group.slug)).json();
    const own=filtered.listings.filter(l=>l.title.startsWith('QA '));
    assert.equal(own.length,leaves(group).length,group.slug);
    assert(own.every(l=>leaves(group).some(sub=>sub.slug===l.category_slug)));
    if(group.slug==='classifieds') {
      const motors=await (await fetch(base+'/listings?category=motors')).json();
      assert.equal(motors.listings.filter(l=>l.title.startsWith('QA ')).length,7);
      assert.equal((await post('motors')).status,400);
    }
    assert.equal((await post(group.slug)).status,400,'Parent-only ad should be rejected');
  }
  const visibleCommunityResponse = await post('community-auto-services', '1');
  assert.equal(visibleCommunityResponse.status, 201, 'Valid Community profile should be accepted');
  const visibleCommunity = await visibleCommunityResponse.json();
  assert.equal((await approveListing(visibleCommunity.listingId)).status, 200);
  const visibleCommunityDetail = await (await fetch(base+'/listings/'+visibleCommunity.listingId)).json();
  const visibleCommunityFields = typeof visibleCommunityDetail.listing.category_fields === 'string'
    ? JSON.parse(visibleCommunityDetail.listing.category_fields)
    : visibleCommunityDetail.listing.category_fields;
  assert.equal(visibleCommunityFields.mobile, '9876543210', 'Visible Community mobile should be returned');
  const visibleCommunitySearch = await (await fetch(base+'/listings?category=community-auto-services')).json();
  const visibleCommunitySearchListing = visibleCommunitySearch.listings.find(item => item.id === visibleCommunity.listingId);
  const visibleCommunitySearchFields = typeof visibleCommunitySearchListing.category_fields === 'string'
    ? JSON.parse(visibleCommunitySearchListing.category_fields)
    : visibleCommunitySearchListing.category_fields;
  assert.equal(visibleCommunitySearchFields.mobile, '9876543210', 'Visible Community mobile should be returned in public search');
  assert.equal((await post('community-auto-services', '1', {})).status, 400, 'Community ads without profile details should be rejected');
  assert.equal((await post('community-auto-services', '1', {
    provider_name: 'Community QA Provider',
    mobile: '12345',
    service_name: 'Home electrician',
    speciality: 'Wiring and repairs',
    services_offered: 'Installation, repairs, and maintenance',
  })).status, 400, 'Community ads with an invalid mobile should be rejected');
  assert.equal((await post('nonexistent-category')).status,400);
  const unavailable30DayOption = new FormData();
  for(const [key,val] of Object.entries({
    title:'QA disabled duration',
    description:'30-day duration should remain disabled',
    price:'100',
    location:'Mumbai',
    location_state:'Maharashtra',
    category_slug:'cars',
    category_fields:'{}',
    duration_days:'30',
  })) unavailable30DayOption.append(key,val);
  const disabledDurationResponse = await fetch(base+'/listings', {
    method:'POST',
    headers:{Authorization:`Bearer ${session.token}`},
    body:unavailable30DayOption,
  });
  assert.equal(disabledDurationResponse.status,400,'30-day ads should be temporarily unavailable');
  const missingState=new FormData();
  for(const [key,val] of Object.entries({title:'QA missing state',description:'State validation',price:'100',location:'Mumbai',category_slug:'cars',category_fields:'{}'})) missingState.append(key,val);
  const missingStateResponse=await fetch(base+'/listings',{method:'POST',headers:{Authorization:'Bearer '+session.token},body:missingState});
  assert.equal(missingStateResponse.status,400,'Listing without a state should be rejected');
  const alias=await (await fetch(base+'/listings?category=motor')).json();
  assert(alias.listings.some(l=>l.category_slug==='cars'));
  const stateFiltered=await (await fetch(base+'/listings?location=Maharashtra')).json();
  assert(stateFiltered.listings.some(l=>l.title==='QA cars' && l.location_state==='Maharashtra'),'New ads should be filterable by their selected state');

  const qaListing = await testPool.query(
    "SELECT id, user_id FROM listings WHERE title = 'QA cars' AND user_id = $1",
    [user.rows[0].id]
  );
  const buyerResult = await testPool.query(
    `INSERT INTO users (email, password_hash, full_name, role, approval_status)
     VALUES ($1, 'test-only-password-hash', 'Database QA Buyer', 'user', 'approved')
     RETURNING id`,
    [`buyer-${Date.now()}@example.test`]
  );
  const buyerToken = jwt.sign(
    { id: buyerResult.rows[0].id, role: 'user' },
    'addsgo-category-test-secret'
  );
  const buyerHeaders = {
    Authorization: `Bearer ${buyerToken}`,
    'Content-Type': 'application/json',
  };
  const ownerHeaders = {
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/json',
  };
  const messageResponse = await fetch(`${base}/messages`, {
    method: 'POST',
    headers: buyerHeaders,
    body: JSON.stringify({
      listing_id: qaListing.rows[0].id,
      receiver_id: user.rows[0].id,
      content: 'PostgreSQL message test',
    }),
  });
  assert.equal(messageResponse.status, 201);
  const chatsResponse = await fetch(`${base}/messages/chats`, {
    headers: ownerHeaders,
  });
  assert.equal(chatsResponse.status, 200);
  const ownerChats = (await chatsResponse.json()).chats;
  const unreadBuyerChat = ownerChats.find(
    (chat) => Number(chat.listing_id) === Number(qaListing.rows[0].id) &&
      Number(chat.other_user_id) === Number(buyerResult.rows[0].id)
  );
  assert.equal(
    Number(unreadBuyerChat?.unread_count),
    1,
    `New buyer messages should be highlighted for the seller: ${JSON.stringify(ownerChats)}`
  );
  const readBuyerMessages = await fetch(
    `${base}/messages/${qaListing.rows[0].id}/${buyerResult.rows[0].id}`,
    { headers: ownerHeaders }
  );
  assert.equal(readBuyerMessages.status, 200);
  const readOwnerChats = await fetch(`${base}/messages/chats`, { headers: ownerHeaders });
  assert.equal(Number((await readOwnerChats.json()).chats.find(
    (chat) => Number(chat.listing_id) === Number(qaListing.rows[0].id) &&
      Number(chat.other_user_id) === Number(buyerResult.rows[0].id)
  )?.unread_count), 0, 'Opening a buyer/seller conversation should clear its unread count');

  const favoriteResponse = await fetch(`${base}/favorites/${qaListing.rows[0].id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(favoriteResponse.status, 200);
  const favoritesResponse = await fetch(`${base}/favorites`, {
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(favoritesResponse.status, 200);
  assert((await favoritesResponse.json()).favorites.some(
    (favorite) => favorite.id === qaListing.rows[0].id
  ));

  const supportResponse = await fetch(`${base}/support/threads`, {
    method: 'POST',
    headers: buyerHeaders,
    body: JSON.stringify({ topic: 'general', content: 'PostgreSQL support test' }),
  });
  assert.equal(supportResponse.status, 201);
  const supportThread = (await supportResponse.json()).thread;
  const adminInboxBeforeRead = await fetch(`${base}/support/admin/threads`, {
    headers: ownerHeaders,
  });
  assert.equal(adminInboxBeforeRead.status, 200);
  assert.equal(Number((await adminInboxBeforeRead.json()).threads.find(
    (thread) => Number(thread.id) === Number(supportThread.id)
  )?.unread_count), 1, 'New user support messages should be highlighted for admins');
  const adminReadSupport = await fetch(
    `${base}/support/admin/threads/${supportThread.id}/messages`,
    { headers: ownerHeaders }
  );
  assert.equal(adminReadSupport.status, 200);
  const adminInboxAfterRead = await fetch(`${base}/support/admin/threads`, {
    headers: ownerHeaders,
  });
  assert.equal(Number((await adminInboxAfterRead.json()).threads.find(
    (thread) => Number(thread.id) === Number(supportThread.id)
  )?.unread_count), 0, 'Opening a support conversation should clear its admin unread count');
  const supportTextReply = await fetch(`${base}/support/threads/${supportThread.id}/messages`, {
    method: 'POST',
    headers: buyerHeaders,
    body: JSON.stringify({ content: 'Support text reply test' }),
  });
  assert.equal(supportTextReply.status, 201);
  assert.equal((await supportTextReply.json()).message.content, 'Support text reply test');
  const supportImageForm = new FormData();
  supportImageForm.append('content', '');
  supportImageForm.append('attachment', new Blob(['support image test'], { type: 'image/png' }), 'support.png');
  const supportImageResponse = await fetch(
    `${base}/support/threads/${supportThread.id}/messages`,
    { method: 'POST', headers: { Authorization: buyerHeaders.Authorization }, body: supportImageForm }
  );
  assert.equal(supportImageResponse.status, 201);
  const uploadedSupportImage = (await supportImageResponse.json()).message;
  assert.equal(uploadedSupportImage.attachment_mime, 'image/png');
  assert.equal(uploadedSupportImage.content, '');
  supportAttachmentPaths.push(
    path.join(root, 'backend', 'private_uploads', 'support', path.basename(uploadedSupportImage.attachment_url))
  );
  const adminSupportHistory = await fetch(
    `${base}/support/admin/threads/${supportThread.id}/messages`,
    { headers: ownerHeaders }
  );
  assert.equal(adminSupportHistory.status, 200);
  assert((await adminSupportHistory.json()).messages.some(
    (message) => message.attachment_mime === 'image/png' && message.attachment_url
  ), 'Support agents should see uploaded image attachments');
  const privateImageResponse = await fetch(
    `${base}${uploadedSupportImage.attachment_url}`,
    { headers: ownerHeaders }
  );
  assert.equal(privateImageResponse.status, 200, 'Support attachments should be accessible to administrators');
  assert.match(privateImageResponse.headers.get('content-type'), /image\/png/);
  const privateImageForUser = await fetch(
    `${base}${uploadedSupportImage.attachment_url}`,
    { headers: buyerHeaders }
  );
  assert.equal(privateImageForUser.status, 200, 'Support attachments should be accessible to their conversation owner');
  const privateImageWithoutAuth = await fetch(`${base}${uploadedSupportImage.attachment_url}`);
  assert.equal(privateImageWithoutAuth.status, 401, 'Support attachments must require authentication');
  const unrelatedUserToken = jwt.sign(
    { id: 999999, role: 'user' },
    'addsgo-category-test-secret'
  );
  const privateImageForUnrelatedUser = await fetch(
    `${base}${uploadedSupportImage.attachment_url}`,
    { headers: { Authorization: `Bearer ${unrelatedUserToken}` } }
  );
  assert.equal(privateImageForUnrelatedUser.status, 404, 'Support attachments must not be visible to unrelated users');
  const supportVideoForm = new FormData();
  supportVideoForm.append('content', 'Video attachment check');
  supportVideoForm.append('attachment', new Blob(['support video test'], { type: 'video/mp4' }), 'support.mp4');
  const supportVideoResponse = await fetch(
    `${base}/support/threads/${supportThread.id}/messages`,
    { method: 'POST', headers: { Authorization: buyerHeaders.Authorization }, body: supportVideoForm }
  );
  assert.equal(supportVideoResponse.status, 201);
  const uploadedSupportVideo = (await supportVideoResponse.json()).message;
  assert.equal(uploadedSupportVideo.attachment_mime, 'video/mp4');
  supportAttachmentPaths.push(
    path.join(root, 'backend', 'private_uploads', 'support', path.basename(uploadedSupportVideo.attachment_url))
  );
  const userSupportHistory = await fetch(
    `${base}/support/threads/${supportThread.id}/messages`,
    { headers: buyerHeaders }
  );
  assert((await userSupportHistory.json()).messages.some(
    (message) => message.attachment_mime === 'video/mp4' && message.attachment_url
  ), 'Users should see uploaded video attachments in their conversation');
  const newSupportWithAttachment = new FormData();
  newSupportWithAttachment.append('topic', 'general');
  newSupportWithAttachment.append('content', '');
  newSupportWithAttachment.append(
    'attachment',
    new Blob(['initial support image test'], { type: 'image/jpeg' }),
    'initial-support.jpg'
  );
  const newSupportAttachmentResponse = await fetch(`${base}/support/threads`, {
    method: 'POST',
    headers: { Authorization: buyerHeaders.Authorization },
    body: newSupportWithAttachment,
  });
  assert.equal(newSupportAttachmentResponse.status, 201);
  const newSupportAttachment = (await newSupportAttachmentResponse.json()).messages[0];
  assert.equal(newSupportAttachment.content, '');
  assert.equal(newSupportAttachment.attachment_mime, 'image/jpeg');
  supportAttachmentPaths.push(
    path.join(root, 'backend', 'private_uploads', 'support', path.basename(newSupportAttachment.attachment_url))
  );
  const invalidSupportFile = new FormData();
  invalidSupportFile.append('content', 'Reject unsupported attachment');
  invalidSupportFile.append('attachment', new Blob(['not media'], { type: 'text/plain' }), 'notes.txt');
  const invalidSupportFileResponse = await fetch(
    `${base}/support/threads/${supportThread.id}/messages`,
    { method: 'POST', headers: { Authorization: buyerHeaders.Authorization }, body: invalidSupportFile }
  );
  assert.equal(invalidSupportFileResponse.status, 400, 'Unsupported support attachment formats should be rejected');
  const supportReplyResponse = await fetch(`${base}/support/admin/threads/${supportThread.id}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content: 'PostgreSQL admin reply test' }),
  });
  assert.equal(supportReplyResponse.status, 201);
  const userSupportThreads = await fetch(`${base}/support/threads`, {
    headers: buyerHeaders,
  });
  assert.equal(Number((await userSupportThreads.json()).threads.find(
    (thread) => Number(thread.id) === Number(supportThread.id)
  )?.unread_count), 1, 'New admin support replies should be highlighted for the user');
  const userReadSupport = await fetch(
    `${base}/support/threads/${supportThread.id}/messages`,
    { headers: buyerHeaders }
  );
  assert.equal(userReadSupport.status, 200);
  const userSupportThreadsAfterRead = await fetch(`${base}/support/threads`, {
    headers: buyerHeaders,
  });
  assert.equal(Number((await userSupportThreadsAfterRead.json()).threads.find(
    (thread) => Number(thread.id) === Number(supportThread.id)
  )?.unread_count), 0, 'Opening a support conversation should clear its user unread count');
  const buyerNotifications = await fetch(`${base}/notifications`, {
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(buyerNotifications.status, 200);
  assert((await buyerNotifications.json()).notifications.some(
    (notification) => notification.type === 'support_reply'
  ));
  const adminInbox = await fetch(`${base}/support/admin/threads`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  assert.equal(adminInbox.status, 200);

  const qaCategory = await testPool.query("SELECT id FROM categories WHERE slug = 'cars'");
  const deletableListing = await testPool.query(
    `INSERT INTO listings (user_id, category_id, title, description, price, location, status)
     VALUES ($1, $2, 'QA delete with chat', 'Deletion FK test', 100, 'Mumbai', 'approved')
     RETURNING id`,
    [user.rows[0].id, qaCategory.rows[0].id]
  );
  await testPool.query(
    `INSERT INTO messages (listing_id, sender_id, receiver_id, content)
     VALUES ($1, $2, $3, 'Delete listing FK check')`,
    [deletableListing.rows[0].id, buyerResult.rows[0].id, user.rows[0].id]
  );
  const deleteResponse = await fetch(`${base}/admin/listings/${deletableListing.rows[0].id}/takedown`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.token}` },
  });
  assert.equal(deleteResponse.status, 200);

  process.env.DATABASE_URL = databaseUrl;
  const maintenance = await import('../backend/maintenance.js');
  const databaseModule = await import('../backend/database.js');
  maintenanceDatabase = databaseModule;
  const cars = await testPool.query("SELECT id FROM categories WHERE slug = 'cars'");
  const addExpiredListing = async (title, daysAgo, hoursAgo = 0, images = null, status = 'approved') => {
    const result = await testPool.query(
      `INSERT INTO listings
        (user_id, category_id, title, description, price, location, status, expires_at, duration_days, images_urls)
       VALUES ($1, $2, $3, 'Lifecycle test', 100, 'Mumbai', $7,
         CURRENT_TIMESTAMP - ($4::INTEGER * INTERVAL '1 day') - ($5::INTEGER * INTERVAL '1 hour'), 15, $6)
       RETURNING id`,
      [user.rows[0].id, cars.rows[0].id, title, daysAgo, hoursAgo, images, status]
    );
    return result.rows[0].id;
  };
  const daySixListing = await addExpiredListing('QA day six warning', 6, 1);
  const deletionImageName = `maintenance-test-${randomUUID()}.jpg`;
  maintenanceImagePath = path.join(root, 'backend', 'uploads', deletionImageName);
  fs.writeFileSync(maintenanceImagePath, 'temporary lifecycle test image');
  const deletionListing = await addExpiredListing(
    'QA permanent deletion',
    8,
    0,
    JSON.stringify([`/uploads/${deletionImageName}`])
  );
  await maintenance.runMaintenance();
  const warning = await testPool.query(
    'SELECT type FROM notifications WHERE unique_key = $1',
    [`listing-deletion-warning:${daySixListing}`]
  );
  assert.equal(warning.rows[0]?.type, 'listing_deletion_warning');
  const deleted = await testPool.query('SELECT id FROM listings WHERE id = $1', [deletionListing]);
  assert.equal(deleted.rowCount, 0);
  const deletionNotice = await testPool.query(
    'SELECT type, listing_id FROM notifications WHERE unique_key = $1',
    [`listing-deleted:${deletionListing}`]
  );
  assert.equal(deletionNotice.rows[0]?.type, 'listing_deleted');
  assert.equal(deletionNotice.rows[0]?.listing_id, null);
  assert.equal(fs.existsSync(maintenanceImagePath), false);
  maintenanceImagePath = null;

  const myAdsAfterExpiry = await fetch(`${base}/listings?user_id=${user.rows[0].id}`, {
    headers: ownerHeaders,
  });
  assert.equal(myAdsAfterExpiry.status, 200);
  const inactiveAd = (await myAdsAfterExpiry.json()).listings.find(
    (listing) => listing.id === daySixListing
  );
  assert.equal(inactiveAd?.status, 'expired', 'Expired ads should remain available in My Ads during their renewal window');
  const expiredAdminQueue = await (await fetch(`${base}/admin/listings/expired`, {
    headers: adminHeaders,
  })).json();
  const expiredAdminListing = expiredAdminQueue.listings.find((listing) => listing.id === daySixListing);
  assert(expiredAdminListing, 'Expired ads should appear in the admin expiry queue');
  assert.equal(expiredAdminListing.seller_email, email);

  const adminRenewResponse = await fetch(`${base}/admin/listings/${daySixListing}/approve`, {
    method: 'PATCH',
    headers: adminHeaders,
  });
  assert.equal(adminRenewResponse.status, 200, 'Admin should be able to renew an expired ad');
  const adminRenewed = await testPool.query(
    'SELECT status, renewed_at FROM listings WHERE id = $1',
    [daySixListing]
  );
  assert.equal(adminRenewed.rows[0].status, 'approved');
  assert(adminRenewed.rows[0].renewed_at, 'Admin renewal should be recorded for the My Ads status');
  const myAdsAfterAdminRenewal = await fetch(`${base}/listings?user_id=${user.rows[0].id}`, {
    headers: ownerHeaders,
  });
  const renewedAd = (await myAdsAfterAdminRenewal.json()).listings.find(
    (listing) => listing.id === daySixListing
  );
  assert(renewedAd?.renewed_at, 'My Ads should receive the renewed status marker after admin renewal');

  const renewableListing = await addExpiredListing('QA renewable ad', 3, 0, null, 'expired');
  const renewalResponse = await fetch(`${base}/listings/${renewableListing}/renew`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.token}` },
  });
  assert.equal(renewalResponse.status, 200);
  const renewed = await testPool.query(
    'SELECT status, duration_days, renewed_at FROM listings WHERE id = $1',
    [renewableListing]
  );
  assert.equal(renewed.rows[0].status, 'approved');
  assert.equal(renewed.rows[0].duration_days, 15);
  assert(renewed.rows[0].renewed_at, 'Owner renewal should be recorded for the My Ads status');

  const tooLateListing = await addExpiredListing('QA renewal deadline', 8, 0, null, 'expired');
  const tooLateRenewal = await fetch(`${base}/listings/${tooLateListing}/renew`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.token}` },
  });
  assert.equal(tooLateRenewal.status, 409);
  const tooLateAdminRenewal = await fetch(`${base}/admin/listings/${tooLateListing}/approve`, {
    method: 'PATCH',
    headers: adminHeaders,
  });
  assert.equal(tooLateAdminRenewal.status, 409, 'Admin cannot renew ads after the seven-day renewal period');

  console.log('PASS: PostgreSQL import; category, user, message, favorite, notification, support media, and unread/read APIs; 15-day ads; 30-day option rejection; expiry, warning, deletion, image cleanup, and renewal deadline.');
} finally {
  if(server) {
    server.kill();
    await new Promise(resolve=>server.once('exit',resolve));
  }
  for (const attachmentPath of supportAttachmentPaths) {
    if (fs.existsSync(attachmentPath)) fs.unlinkSync(attachmentPath);
  }
  if(maintenanceImagePath && fs.existsSync(maintenanceImagePath)) fs.unlinkSync(maintenanceImagePath);
  if(maintenanceDatabase) await maintenanceDatabase.closeDatabase();
  if(testPool) await testPool.end();
  if(schemaCreated) await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await adminPool.end();
  fs.rmSync(temp,{recursive:true,force:true});
}
