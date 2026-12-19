/**
 * Pure in-memory tests for Admin Delivery Notification System.
 * Never touches MongoDB Atlas or live SMTP.
 */
import express from 'express';
import {
  buildDeliveryEmailPayload,
  buildOrderDeliveredDedupeKey,
  notifyAdminOrderDelivered,
  resolveAdminNotificationRecipient,
} from '../utils/adminDeliveryNotify.js';
import adminNotificationRoutes from '../routes/adminNotificationRoutes.js';
import AdminNotification from '../models/AdminNotification.js';

let passed = 0;
let failed = 0;

const assert = (cond, label) => {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
  }
};

const makeMemoryNotificationModel = () => {
  const rows = [];
  const wrap = (doc) => ({
    ...doc,
    async save() {
      const idx = rows.findIndex((r) => r._id === this._id);
      if (idx >= 0) rows[idx] = { ...this };
      return this;
    },
  });

  return {
    rows,
    async findOne(query) {
      const hit = rows.find((r) => r.dedupeKey === query.dedupeKey);
      return hit ? wrap(hit) : null;
    },
    async create(payload) {
      if (rows.some((r) => r.dedupeKey === payload.dedupeKey)) {
        const err = new Error('E11000 duplicate key error');
        err.code = 11000;
        throw err;
      }
      const record = {
        _id: `notif_${rows.length + 1}`,
        createdAt: new Date(),
        ...payload,
      };
      rows.push(record);
      return wrap(record);
    },
  };
};

const sampleOrder = {
  _id: '65f1234567890abcdef12345',
  orderId: 'NA-90123',
  customerName: 'Ananya Sharma',
  customerEmail: 'ananya.private@example.com',
  customerPhone: '+91 9876543210',
  shippingAddress: '12 Secret Street, Chennai 600001',
  totalAmount: 4299,
  items: [
    { productName: 'Floral Ruby Bangle', quantity: 2, price: 1500 },
    { productName: 'Pearl Studs', quantity: 1, price: 1299 },
  ],
};

const smtpEnv = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'mailer@nandysaura.com',
  SMTP_PASS: 'secret',
  SMTP_FROM: 'Nandys Aura <noreply@nandysaura.com>',
  ADMIN_NOTIFICATION_EMAIL: 'ops@nandysaura.in',
  PUBLIC_SITE_URL: 'https://www.nandysaura.com',
};

const silentLogger = { warn: () => {}, error: () => {}, info: () => {} };

console.log('\n=== 1. Delivered notification + email send ===');
{
  const Model = makeMemoryNotificationModel();
  const sentEmails = [];
  const result = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', {
    NotificationModel: Model,
    env: smtpEnv,
    sendMail: async (mail) => {
      sentEmails.push(mail);
    },
    logger: silentLogger,
  });

  assert(result.created === true, 'creates notification record on Delivered');
  assert(result.duplicate === false, 'not marked duplicate on first transition');
  assert(result.emailStatus === 'sent', 'marks emailStatus=sent on SMTP success');
  assert(Model.rows.length === 1, 'persists exactly 1 record');
  assert(Model.rows[0].isRead === false, 'new notification starts unread');
  assert(
    Model.rows[0].dedupeKey === buildOrderDeliveredDedupeKey(sampleOrder),
    'stores deterministic dedupeKey'
  );
  assert(sentEmails.length === 1, 'sends exactly 1 email');
  assert(sentEmails[0].to === 'ops@nandysaura.in', 'sends to resolved admin recipient');
  assert(sentEmails[0].subject.includes('NA-90123'), 'email subject includes orderId');
}

console.log('\n=== 2. Duplicate delivery prevention ===');
{
  const Model = makeMemoryNotificationModel();
  let mailCount = 0;
  const deps = {
    NotificationModel: Model,
    env: smtpEnv,
    sendMail: async () => {
      mailCount += 1;
    },
    logger: silentLogger,
  };

  const first = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', deps);
  const second = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', deps);

  assert(first.created === true && first.duplicate === false, 'first delivery creates notification');
  assert(second.created === false && second.duplicate === true, 'second delivery is deduplicated');
  assert(Model.rows.length === 1, 'only 1 notification stored for repeated Delivered');
  assert(mailCount === 1, 'only 1 email sent for repeated Delivered');

  // Simulate race condition where findOne misses but unique index throws 11000 on create
  const RaceModel = {
    async findOne() {
      return null;
    },
    async create() {
      const err = new Error('E11000 duplicate key error');
      err.code = 11000;
      throw err;
    },
  };
  let raceMail = 0;
  const raceRes = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', {
    NotificationModel: RaceModel,
    env: smtpEnv,
    sendMail: async () => {
      raceMail += 1;
    },
    logger: silentLogger,
  });
  assert(raceRes.duplicate === true && raceRes.created === false, 'handles concurrent E11000 duplicate key safely');
  assert(raceMail === 0, 'does not send email when concurrent insert hits unique index');
}

console.log('\n=== 3. Email failure isolation & missing SMTP ===');
{
  const Model = makeMemoryNotificationModel();
  let threw = false;
  let res;
  try {
    res = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', {
      NotificationModel: Model,
      env: smtpEnv,
      sendMail: async () => {
        throw new Error('SMTP connection timeout');
      },
      logger: silentLogger,
    });
  } catch {
    threw = true;
  }

  assert(threw === false, 'SMTP error never throws or breaks order status update');
  assert(res.created === true, 'notification still saved in DB when email fails');
  assert(res.emailStatus === 'failed', 'emailStatus marked failed on SMTP error');
  assert(Model.rows[0].emailError.includes('SMTP connection timeout'), 'emailError captures failure reason');

  const SkipModel = makeMemoryNotificationModel();
  let skippedMail = 0;
  const skipRes = await notifyAdminOrderDelivered(sampleOrder, 'admin@nandysaura.in', {
    NotificationModel: SkipModel,
    env: { ADMIN_NOTIFICATION_EMAIL: 'ops@nandysaura.in' },
    sendMail: async () => {
      skippedMail += 1;
    },
    logger: silentLogger,
  });
  assert(skipRes.created === true && skipRes.emailStatus === 'skipped', 'missing SMTP saves notification with emailStatus=skipped');
  assert(skippedMail === 0, 'does not attempt sendMail when SMTP env vars are unset');
}

console.log('\n=== 4. Privacy & recipient resolution ===');
{
  const payload = buildDeliveryEmailPayload(sampleOrder, 'admin@nandysaura.in', smtpEnv);
  assert(!payload.text.includes(sampleOrder.customerPhone), 'email omits customer phone');
  assert(!payload.text.includes(sampleOrder.shippingAddress), 'email omits customer street address');
  assert(!payload.text.includes(sampleOrder.customerEmail), 'email omits customer personal email');
  assert(!payload.html.includes(sampleOrder.shippingAddress), 'HTML email omits customer address');

  const r1 = await resolveAdminNotificationRecipient({
    env: { ADMIN_NOTIFICATION_EMAIL: 'alerts@nandysaura.in' },
    findSettings: async () => ({ email: 'settings@nandysaura.in' }),
  });
  const r2 = await resolveAdminNotificationRecipient({
    env: {},
    findSettings: async () => ({ email: 'settings@nandysaura.in' }),
  });
  assert(r1 === 'alerts@nandysaura.in', 'prefers ADMIN_NOTIFICATION_EMAIL when set');
  assert(r2 === 'settings@nandysaura.in', 'falls back to AdminSettings email');
}

console.log('\n=== 5. Schema unique index & requireAdmin route guard ===');
{
  const dedupePath = AdminNotification.schema.path('dedupeKey');
  assert(Boolean(dedupePath?.options?.unique), 'AdminNotification.dedupeKey has unique index');

  const app = express();
  app.use(express.json());
  app.use('/api/admin/notifications', adminNotificationRoutes);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}/api/admin/notifications`;

    const rGet = await fetch(base);
    const rReadAll = await fetch(`${base}/read-all`, { method: 'PATCH' });
    const rReadOne = await fetch(`${base}/65f1234567890abcdef12345/read`, { method: 'PATCH' });

    assert(rGet.status === 401, 'GET /api/admin/notifications rejects unauthenticated request (401)');
    assert(rReadAll.status === 401, 'PATCH /api/admin/notifications/read-all rejects unauthenticated request (401)');
    assert(rReadOne.status === 401, 'PATCH /api/admin/notifications/:id/read rejects unauthenticated request (401)');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
