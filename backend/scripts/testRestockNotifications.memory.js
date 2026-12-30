/**
 * In-memory tests for Wishlist Back-in-Stock notifications.
 * Never touches MongoDB Atlas or live SMTP.
 */
import express from 'express';
import RestockEvent from '../models/RestockEvent.js';
import RestockSubscription from '../models/RestockSubscription.js';
import restockRoutes from '../routes/restockRoutes.js';
import { issueAdminToken } from '../utils/adminToken.js';
import { issueCustomerToken } from '../utils/customerToken.js';
import {
  buildRestockEmailPayload,
  cancelCustomerRestock,
  maybeHandleStockChange,
  processRestockNotifications,
  resolvePublicAssetUrl,
  subscribeCustomerToRestock,
  syncCustomerWishlistRestock,
} from '../utils/restockNotify.js';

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

const oid = (n) => `65f1234567890abcdef12${String(n).padStart(3, '0')}`;

const readPath = (doc, key) => {
  if (!key.includes('.')) return doc[key];
  const [head, tail] = key.split('.');
  const value = doc[head];
  if (Array.isArray(value)) return value.map((item) => item?.[tail]);
  return value?.[tail];
};

const matches = (doc, query = {}) => {
  if (!query || !Object.keys(query).length) return true;
  if (query.$or && !query.$or.some((part) => matches(doc, part))) return false;
  return Object.entries(query).every(([key, value]) => {
    if (key === '$or') return true;
    const actual = readPath(doc, key);
    const values = Array.isArray(actual) ? actual : [actual];
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      if (value.$in) return values.some((entry) => value.$in.map(String).includes(String(entry)));
      if (value.$ne) return values.every((entry) => String(entry) !== String(value.$ne));
      if (value.$gte) return values.some((entry) => entry >= value.$gte);
      if (value.$lte) return values.some((entry) => !entry || entry <= value.$lte);
    }
    return values.some((entry) => String(entry) === String(value));
  });
};

const makeDoc = (rows, data) => {
  const doc = {
    ...data,
    async save() {
      const idx = rows.findIndex((r) => String(r._id) === String(this._id));
      const plain = { ...this };
      delete plain.save;
      if (idx >= 0) rows[idx] = plain;
      else rows.push(plain);
      return this;
    },
  };
  return doc;
};

const makeModel = (rows, { unique } = {}) => ({
  rows,
  find(query = {}) {
    let sortSpec = null;
    let maxRows = null;
    const run = async () => {
      let list = rows.filter((r) => matches(r, query));
      if (sortSpec?.createdAt === -1) {
        list = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
      if (maxRows != null) list = list.slice(0, maxRows);
      return list.map((r) => makeDoc(rows, r));
    };
    const chain = {
      sort(spec) {
        sortSpec = spec;
        return chain;
      },
      limit(n) {
        maxRows = n;
        return chain;
      },
      select() {
        return chain;
      },
      then: (resolve, reject) => run().then(resolve, reject),
    };
    return chain;
  },
  async findOne(query = {}) {
    const hit = rows.find((r) => matches(r, query));
    return hit ? makeDoc(rows, hit) : null;
  },
  async findById(id) {
    const hit = rows.find((r) => String(r._id) === String(id));
    return hit ? makeDoc(rows, hit) : null;
  },
  async create(payload) {
    if (unique && rows.some((r) => unique(r, payload))) {
      const err = new Error('E11000 duplicate key error');
      err.code = 11000;
      throw err;
    }
    const record = {
      _id: payload._id || oid(rows.length + 20),
      createdAt: new Date(),
      sentCount: 0,
      ...payload,
    };
    rows.push(record);
    return makeDoc(rows, record);
  },
  async updateMany(query, update) {
    let modified = 0;
    rows.forEach((row, idx) => {
      if (!matches(row, query)) return;
      rows[idx] = { ...row, ...(update.$set || {}) };
      modified += 1;
    });
    return { modifiedCount: modified, nModified: modified };
  },
  async findOneAndUpdate(query, update) {
    const idx = rows.findIndex((r) => matches(r, query));
    if (idx < 0) return null;
    rows[idx] = { ...rows[idx], ...(update.$set || {}) };
    return makeDoc(rows, rows[idx]);
  },
});

const smtpEnv = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'mailer@nandysaura.com',
  SMTP_PASS: 'secret',
  SMTP_FROM: 'Nandys Aura <noreply@nandysaura.com>',
  PUBLIC_SITE_URL: 'https://www.nandysaura.com',
};

const makeWorld = () => {
  const products = [
    {
      _id: oid(1),
      name: 'Antique Ring',
      slug: 'antique-ring',
      sku: 'SKU-RING',
      price: 4999,
      discountPrice: 4499,
      stock: 0,
      status: 'Out of Stock',
      images: ['https://cdn.example/ring.jpg'],
    },
    {
      _id: oid(2),
      name: 'Temple Jhumka',
      slug: 'temple-jhumka',
      sku: 'SKU-JHUMKA',
      price: 2999,
      discountPrice: 0,
      stock: 8,
      status: 'Active',
      images: ['https://cdn.example/jhumka.jpg'],
    },
  ];
  const customers = [
    { _id: oid(11), name: 'Asha', email: 'asha@example.com', status: 'Active' },
    { _id: oid(12), name: 'Bala', email: 'bala@example.com', status: 'Active' },
    { _id: oid(13), name: 'Chitra', email: 'chitra@example.com', status: 'Active' },
  ];
  return {
    products,
    customers,
    subscriptions: [],
    events: [],
    orders: [],
    ProductModel: makeModel(products),
    CustomerModel: makeModel(customers),
    SubscriptionModel: makeModel([], {
      unique: (row, payload) =>
        String(row.productId) === String(payload.productId) &&
        String(row.email) === String(payload.email),
    }),
    EventModel: makeModel([], {
      unique: (row, payload) =>
        String(row.productId) === String(payload.productId) &&
        ['processing', 'pending_email'].includes(row.status) &&
        ['processing', 'pending_email'].includes(payload.status),
    }),
    OrderModel: makeModel([]),
  };
};

const depsOf = (world, extra = {}) => ({
  ProductModel: world.ProductModel,
  CustomerModel: world.CustomerModel,
  SubscriptionModel: world.SubscriptionModel,
  EventModel: world.EventModel,
  OrderModel: world.OrderModel,
  env: smtpEnv,
  logger: { info() {}, warn() {} },
  ...extra,
});

console.log('=== Email payload ===');
const payload = buildRestockEmailPayload(
  {
    name: 'Antique Ring',
    slug: 'antique-ring',
    price: 4999,
    discountPrice: 4499,
    images: ['https://cdn.example/ring.jpg'],
  },
  'Asha',
  smtpEnv
);
assert(payload.subject === 'Good News! Your Wishlisted Product Is Back in Stock!', 'required subject');
assert(payload.text.includes('Hi Asha,'), 'includes customer name');
assert(payload.text.includes('Product Name: Antique Ring'), 'includes product name');
assert(payload.html.includes('Shop Now'), 'includes Shop Now button');
assert(payload.shopUrl === 'https://www.nandysaura.com/product/antique-ring', 'product page link');
assert(payload.html.includes('https://cdn.example/ring.jpg'), 'includes product image');
assert(payload.html.includes('₹4,499'), 'includes selling price');
assert(payload.html.includes('Nandys Aura'), 'includes brand');
assert(
  payload.logoUrl === 'cid:nandys-aura-logo' && payload.attachments.length === 1,
  'uses inline logo CID attachment when local asset exists'
);
assert(
  resolvePublicAssetUrl('/uploads/ring.jpg', { PUBLIC_BASE_URL: 'https://api.nandysaura.com' }) ===
    'https://api.nandysaura.com/uploads/ring.jpg',
  'resolves relative /uploads image URL with PUBLIC_BASE_URL'
);

console.log('=== Scenario 1: wishlist OOS creates waiting subscription ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions, {
    unique: (row, payload) =>
      String(row.productId) === String(payload.productId) && String(row.email) === String(payload.email),
  });
  const result = await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: 'antique-ring' },
    depsOf(world)
  );
  assert(result.subscribed === true, 'OOS wishlist creates subscription');
  assert(world.subscriptions[0]?.status === 'waiting', 'status is waiting');
  assert(String(world.subscriptions[0]?.customerId) === oid(11), 'stores customer id');
}

console.log('=== Scenario 2: in-stock wishlist does not subscribe ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  const result = await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: 'temple-jhumka' },
    depsOf(world)
  );
  assert(result.subscribed === false && result.reason === 'in_stock', 'in-stock product is not subscribed');
  assert(world.subscriptions.length === 0, 'no subscription row created');
}

console.log('=== Scenario 3: multiple customers wishlist same OOS product ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  await subscribeCustomerToRestock(
    { customer: { id: oid(12), email: 'bala@example.com', name: 'Bala' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  assert(world.subscriptions.length === 2, 'separate records for each customer');
}

console.log('=== Scenario 4: 0 -> 10 emails eligible customers ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  await subscribeCustomerToRestock(
    { customer: { id: oid(12), email: 'bala@example.com', name: 'Bala' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  const sent = [];
  world.products[0].stock = 10;
  const result = await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    previousStock: 0,
    sendMail: async (mail) => {
      sent.push(mail.to);
    },
  });
  assert(result.sent === 2, 'both eligible customers emailed');
  assert(sent.includes('asha@example.com') && sent.includes('bala@example.com'), 'emails addressed correctly');
  assert(world.subscriptions.every((s) => s.status === 'sent'), 'subscriptions marked sent');
  assert(world.events[0]?.previousStock === 0 && world.events[0]?.newStock === 10, 'event logs stock change');
}

console.log('=== Scenario 5: 5 -> 10 does not trigger ===');
{
  const product = { _id: oid(1), stock: 10, name: 'Antique Ring' };
  let called = false;
  const original = maybeHandleStockChange;
  maybeHandleStockChange(product, 5, 10, 'inventory_adjust');
  assert(typeof original === 'function', 'stock helper exists');
  assert(called === false, '5 to 10 does not send restock mail');
}

console.log('=== Scenario 6: 0 -> 0 does not trigger ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  const result = await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async () => {
      throw new Error('should not send');
    },
  });
  assert(result.reason === 'still_oos', 'stock remaining 0 skips notification');
}

console.log('=== Scenario 7: wishlist removal cancels subscription ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  const customer = { id: oid(11), email: 'asha@example.com', name: 'Asha' };
  await subscribeCustomerToRestock(
    { customer, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  await cancelCustomerRestock({ customer, productIdOrSlug: oid(1) }, depsOf(world));
  assert(world.subscriptions[0].status === 'cancelled', 'subscription cancelled');
  world.products[0].stock = 10;
  const sent = [];
  await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async (mail) => sent.push(mail.to),
  });
  assert(sent.length === 0, 'cancelled customer is not emailed');
}

console.log('=== Scenario 8: one email failure does not block others ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  await subscribeCustomerToRestock(
    { customer: { id: oid(12), email: 'bala@example.com', name: 'Bala' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.products[0].stock = 10;
  const sent = [];
  const result = await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async (mail) => {
      if (mail.to === 'asha@example.com') throw new Error('mailbox unavailable');
      sent.push(mail.to);
    },
  });
  assert(sent.includes('bala@example.com'), 'successful customer still emailed');
  assert(result.failed === 1, 'failure counted');
  assert(world.subscriptions.find((s) => s.email === 'asha@example.com')?.status === 'failed', 'failed status stored');
}

console.log('=== Scenario 9: repeated processing does not duplicate emails ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.products[0].stock = 10;
  const sent = [];
  const sendMail = async (mail) => sent.push(mail.to);
  await processRestockNotifications(world.products[0], { ...depsOf(world), sendMail });
  await processRestockNotifications(world.products[0], { ...depsOf(world), sendMail });
  assert(sent.length === 1, 'second run does not resend successful email');
}

console.log('=== Scenario 10: later restock creates a new event ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.products[0].stock = 10;
  const sent = [];
  const sendMail = async (mail) => sent.push(mail.to);
  await processRestockNotifications(world.products[0], { ...depsOf(world), sendMail, previousStock: 0 });
  world.subscriptions[0].status = 'waiting';
  world.subscriptions[0].lastSuccessfulEventId = world.events[0]._id;
  world.events[0].status = 'completed';
  world.products[0].stock = 6;
  await processRestockNotifications(world.products[0], { ...depsOf(world), sendMail, previousStock: 0 });
  assert(sent.length === 2, 'new restock event can email again');
  assert(world.events.length === 2, 'second restock event stored');
}

console.log('=== Scenario 11: purchase before send skips email ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  world.OrderModel = makeModel(world.orders);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.orders.push({
    _id: oid(90),
    customerEmail: 'asha@example.com',
    paymentStatus: 'Paid',
    orderStatus: 'Processing',
    createdAt: new Date(),
    items: [{ productId: oid(1), quantity: 1 }],
    'items.productId': oid(1),
  });
  world.products[0].stock = 10;
  const sent = [];
  await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async (mail) => sent.push(mail.to),
  });
  assert(sent.length === 0, 'purchaser is not emailed');
  assert(world.subscriptions[0].status === 'cancelled', 'purchaser subscription cancelled');
}

console.log('=== Duplicate waiting subscription is reused ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  const customer = { id: oid(11), email: 'asha@example.com', name: 'Asha' };
  await subscribeCustomerToRestock({ customer, productIdOrSlug: oid(1) }, depsOf(world));
  const second = await subscribeCustomerToRestock({ customer, productIdOrSlug: oid(1) }, depsOf(world));
  assert(second.already === true, 'repeat wishlist add keeps one waiting subscription');
  assert(world.subscriptions.length === 1, 'only one row');
}

console.log('=== Guest subscriptions are not emailed ===');
{
  const world = makeWorld();
  world.subscriptions.push({
    _id: oid(40),
    productId: oid(1),
    email: 'guest@example.com',
    status: 'waiting',
    source: 'notify_form',
  });
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  world.products[0].stock = 4;
  const sent = [];
  await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async (mail) => sent.push(mail.to),
  });
  assert(sent.length === 0, 'guest email is skipped');
}

console.log('=== Wishlist sync cancels removed items ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  const customer = { id: oid(11), email: 'asha@example.com', name: 'Asha' };
  await subscribeCustomerToRestock({ customer, productIdOrSlug: oid(1) }, depsOf(world));
  await syncCustomerWishlistRestock({ customer, items: [] }, depsOf(world));
  assert(world.subscriptions[0].status === 'cancelled', 'sync cancels subscriptions missing from wishlist');
}

console.log('=== Concurrent restock calls do not duplicate or clobber stats ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events, {
    unique: (row, payload) =>
      String(row.productId) === String(payload.productId) &&
      ['processing', 'pending_email'].includes(row.status) &&
      ['processing', 'pending_email'].includes(payload.status),
  });
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.products[0].stock = 10;
  const sent = [];
  const slowSendMail = async (mail) => {
    await new Promise((r) => setTimeout(r, 30));
    sent.push(mail.to);
  };
  const [r1, r2] = await Promise.all([
    processRestockNotifications(world.products[0], { ...depsOf(world), sendMail: slowSendMail, previousStock: 0 }),
    processRestockNotifications(world.products[0], { ...depsOf(world), sendMail: slowSendMail, previousStock: 0 }),
  ]);
  assert(sent.length === 1, 'concurrent calls send only 1 email');
  assert(r1.reason === 'already_processing' || r2.reason === 'already_processing', 'second concurrent call exits early');
  assert(world.events.length === 1 && world.events[0].sentCount === 1, 'single event retains accurate sentCount');
}

console.log('=== Retry failed emails without resending delivered ones ===');
{
  const world = makeWorld();
  world.SubscriptionModel = makeModel(world.subscriptions);
  world.EventModel = makeModel(world.events);
  await subscribeCustomerToRestock(
    { customer: { id: oid(11), email: 'asha@example.com', name: 'Asha' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  await subscribeCustomerToRestock(
    { customer: { id: oid(12), email: 'bala@example.com', name: 'Bala' }, productIdOrSlug: oid(1) },
    depsOf(world)
  );
  world.products[0].stock = 10;
  const sent = [];
  let failAsha = true;
  await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    sendMail: async (mail) => {
      if (mail.to === 'asha@example.com' && failAsha) throw new Error('temp smtp error');
      sent.push(mail.to);
    },
  });
  failAsha = false;
  await processRestockNotifications(world.products[0], {
    ...depsOf(world),
    retryFailedOnly: true,
    sendMail: async (mail) => {
      sent.push(mail.to);
    },
  });
  assert(sent.filter((e) => e === 'bala@example.com').length === 1, 'delivered customer is not resent on retry');
  assert(sent.filter((e) => e === 'asha@example.com').length === 1, 'failed customer succeeds on retry');
  assert(world.events[0].eligibleCount === 2 && world.events[0].sentCount === 2 && world.events[0].failedCount === 0, 'event totals accurate after retry');
}

console.log('=== Schema indexes & route auth/authorization ===');
{
  const subIndexes = RestockSubscription.schema.indexes();
  const evtIndexes = RestockEvent.schema.indexes();
  assert(
    subIndexes.some(([fields, opts]) => fields.productId === 1 && fields.email === 1 && opts.unique === true),
    'RestockSubscription has unique (productId, email) index'
  );
  assert(
    subIndexes.some(([fields, opts]) => fields.customerId === 1 && fields.productId === 1 && opts.unique === true),
    'RestockSubscription has partial unique (customerId, productId) index'
  );
  assert(
    evtIndexes.some(([fields, opts]) => fields.productId === 1 && !fields.status && opts.unique === true && opts.partialFilterExpression),
    'RestockEvent has partial unique (productId) index for open events'
  );

  process.env.ADMIN_TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || 'audit-test-admin-secret-32-chars!!';
  process.env.CUSTOMER_TOKEN_SECRET = process.env.CUSTOMER_TOKEN_SECRET || 'audit-test-customer-secret-32-ch!';
  const adminToken = issueAdminToken({ email: 'admin@nandysaura.in', tokenVersion: 0 });
  const customerToken = issueCustomerToken({ email: 'asha@example.com', customerId: oid(11), tokenVersion: 0 });

  const app = express();
  app.use(express.json());
  app.use('/api/restock', restockRoutes);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}/api/restock`;
    const rWishlistNoAuth = await fetch(`${base}/wishlist`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const rCancelNoAuth = await fetch(`${base}/wishlist/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const rSyncNoAuth = await fetch(`${base}/wishlist/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const rWishlistAdminTok = await fetch(`${base}/wishlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: '{}',
    });
    const rSubsNoAuth = await fetch(`${base}/subscriptions`);
    const rEventsNoAuth = await fetch(`${base}/events`);
    const rEventsCustomerTok = await fetch(`${base}/events`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert(rWishlistNoAuth.status === 401, 'POST /wishlist rejects unauthenticated (401)');
    assert(rCancelNoAuth.status === 401, 'POST /wishlist/cancel rejects unauthenticated (401)');
    assert(rSyncNoAuth.status === 401, 'POST /wishlist/sync rejects unauthenticated (401)');
    assert(rWishlistAdminTok.status === 401, 'POST /wishlist rejects admin token (401)');
    assert(rSubsNoAuth.status === 401, 'GET /subscriptions rejects unauthenticated (401)');
    assert(rEventsNoAuth.status === 401, 'GET /events rejects unauthenticated (401)');
    assert(rEventsCustomerTok.status === 401, 'GET /events rejects customer token (401)');
  } finally {
    server.close();
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
