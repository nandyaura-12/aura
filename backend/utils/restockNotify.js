import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import RestockEvent from '../models/RestockEvent.js';
import RestockSubscription from '../models/RestockSubscription.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEND_LOCK_MS = 2 * 60 * 1000;
const CLOUDINARY_LOGO =
  'https://res.cloudinary.com/mxihlfki/image/upload/f_auto,q_auto/aura/brand/logo';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const isValidEmail = (value = '') => EMAIL_RE.test(String(value).trim().toLowerCase());

export const normalizeRestockStatus = (status) => {
  if (status === 'active') return 'waiting';
  if (status === 'notified') return 'sent';
  return status;
};

export const isSmtpConfigured = (env = process.env) =>
  Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const siteBase = (env = process.env) =>
  String(env.PUBLIC_SITE_URL || env.STOREFRONT_URL || env.CLIENT_URL || 'https://www.nandysaura.com')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

const apiBase = (env = process.env) =>
  String(env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');

export const resolvePublicAssetUrl = (url, env = process.env) => {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;
  const origin = apiBase(env) || siteBase(env);
  if (raw.startsWith('/')) return `${origin}${raw}`;
  return `${origin}/${raw}`;
};

const formatInr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

export const productSellingPrice = (product) => {
  const listPrice = Number(product?.price) || 0;
  const salePrice = Number(product?.discountPrice) || 0;
  if (salePrice > 0 && salePrice < listPrice) return salePrice;
  return listPrice;
};

export const productPageUrl = (product, env = process.env) => {
  const key = product?.slug || product?._id;
  return `${siteBase(env)}/product/${encodeURIComponent(String(key || ''))}`;
};

const localLogoPath = () => path.join(__dirname, '..', 'assets', 'logo.png');

export const buildRestockEmailPayload = (product, customerName, env = process.env) => {
  const name = String(customerName || 'Customer').trim() || 'Customer';
  const productName = String(product?.name || 'Jewellery piece').trim();
  const price = productSellingPrice(product);
  const shopUrl = productPageUrl(product, env);
  const imageUrl = resolvePublicAssetUrl(product?.images?.[0] || '', env);
  const attachments = [];
  let logoUrl = CLOUDINARY_LOGO;
  try {
    const logoFile = localLogoPath();
    if (fs.existsSync(logoFile)) {
      attachments.push({
        filename: 'nandys-aura-logo.png',
        path: logoFile,
        cid: 'nandys-aura-logo',
      });
      logoUrl = 'cid:nandys-aura-logo';
    }
  } catch {
    /* fallback to CLOUDINARY_LOGO */
  }
  const subject = 'Good News! Your Wishlisted Product Is Back in Stock!';

  const text = [
    `Hi ${name},`,
    '',
    'Great news!',
    '',
    'The jewellery product you added to your Wishlist is now back in stock.',
    '',
    `Product Name: ${productName}`,
    price ? `Product Price: ${formatInr(price)}` : '',
    '',
    "Your favourite piece is available again. Don't miss the chance to make it yours!",
    '',
    `Shop Now: ${shopUrl}`,
    '',
    'Thank you for shopping with Nandys Aura.',
  ]
    .filter((line, index, arr) => line !== '' || arr[index - 1] !== '')
    .join('\n');

  const html = `
    <div style="font-family: Georgia, 'Times New Roman', serif; background: #f9f7f2; padding: 24px 12px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e5dfd3; border-radius: 12px; overflow: hidden;">
        <div style="background: #2f3418; padding: 18px 20px; text-align: center;">
          <img src="${escapeHtml(logoUrl)}" alt="Nandys Aura" width="120" style="display: inline-block; max-width: 120px; height: auto;" />
        </div>
        <div style="padding: 24px 22px; color: #1a1a14; line-height: 1.6; font-size: 15px;">
          <p style="margin: 0 0 12px;">Hi ${escapeHtml(name)},</p>
          <p style="margin: 0 0 12px;"><strong>Great news!</strong></p>
          <p style="margin: 0 0 16px;">The jewellery product you added to your Wishlist is now back in stock.</p>
          ${
            imageUrl
              ? `<p style="margin: 0 0 16px; text-align: center;"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(productName)}" style="max-width: 100%; height: auto; border-radius: 8px;" /></p>`
              : ''
          }
          <p style="margin: 0 0 6px;"><strong>Product Name:</strong> ${escapeHtml(productName)}</p>
          ${
            price
              ? `<p style="margin: 0 0 16px;"><strong>Price:</strong> ${escapeHtml(formatInr(price))}</p>`
              : ''
          }
          <p style="margin: 0 0 20px;">Your favourite piece is available again. Don't miss the chance to make it yours!</p>
          <p style="margin: 0 0 20px; text-align: center;">
            <a href="${escapeHtml(shopUrl)}" style="display: inline-block; background: #2f3418; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 999px; font-weight: 700; font-size: 14px;">
              Shop Now
            </a>
          </p>
          <p style="margin: 0;">Thank you for shopping with Nandys Aura.</p>
        </div>
      </div>
    </div>
  `.trim();

  return { subject, text, html, shopUrl, imageUrl, logoUrl, attachments };
};

const defaultSendMail = async ({ to, subject, text, html, attachments, env = process.env }) => {
  const nodemailerModule = await import('nodemailer');
  const nodemailer = nodemailerModule.default || nodemailerModule;
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: String(env.SMTP_SECURE || '').toLowerCase() === 'true',
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const mail = {
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  };
  if (attachments?.length) mail.attachments = attachments;
  await transporter.sendMail(mail);
};

const resolveProduct = async (productIdOrSlug, ProductModel = Product) => {
  const key = String(productIdOrSlug || '').trim();
  if (!key) return null;
  if (mongoose.isValidObjectId(key) && ProductModel.findById) {
    const byId = await ProductModel.findById(key);
    if (byId) return byId;
  }
  if (ProductModel.findOne) {
    return ProductModel.findOne({ $or: [{ slug: key }, { sku: key }] });
  }
  return null;
};

export const subscribeCustomerToRestock = async (
  { customer, productIdOrSlug, source = 'wishlist' },
  deps = {}
) => {
  const {
    ProductModel = Product,
    SubscriptionModel = RestockSubscription,
    CustomerModel = Customer,
  } = deps;

  if (!customer?.id && !customer?._id) {
    const err = new Error('Customer authentication required.');
    err.status = 401;
    throw err;
  }

  const customerId = customer.id || customer._id;
  let email = String(customer.email || '').trim().toLowerCase();
  let customerName = String(customer.name || '').trim();

  if (CustomerModel.findById && (!email || !customerName)) {
    const fresh = await CustomerModel.findById(customerId);
    if (fresh) {
      email = String(fresh.email || email).trim().toLowerCase();
      customerName = String(fresh.name || customerName).trim();
    }
  }

  if (!isValidEmail(email)) {
    const err = new Error('A valid customer email is required.');
    err.status = 400;
    throw err;
  }

  const product = await resolveProduct(productIdOrSlug, ProductModel);
  if (!product) {
    const err = new Error('Product not found.');
    err.status = 404;
    throw err;
  }

  if (Number(product.stock) > 0) {
    return { subscribed: false, reason: 'in_stock', productId: product._id };
  }

  const existing = await SubscriptionModel.findOne({
    $or: [{ customerId, productId: product._id }, { productId: product._id, email }],
  });

  if (existing) {
    const status = normalizeRestockStatus(existing.status);
    existing.customerId = customerId;
    existing.customerName = customerName || existing.customerName;
    existing.email = email;
    existing.source = source || existing.source || 'wishlist';
    if (status === 'waiting') {
      await existing.save();
      return { subscribed: true, already: true, subscription: existing };
    }
    existing.status = 'waiting';
    existing.subscribedAt = new Date();
    existing.cancelledAt = null;
    existing.failedAt = null;
    existing.errorDetails = '';
    existing.sendLockAt = null;
    existing.restockEventId = null;
    await existing.save();
    return { subscribed: true, reactivated: true, subscription: existing };
  }

  try {
    const created = await SubscriptionModel.create({
      customerId,
      customerName,
      productId: product._id,
      email,
      status: 'waiting',
      source,
      subscribedAt: new Date(),
    });
    return { subscribed: true, created: true, subscription: created };
  } catch (error) {
    if (error?.code === 11000) {
      const raced = await SubscriptionModel.findOne({
        $or: [{ customerId, productId: product._id }, { productId: product._id, email }],
      });
      if (raced) {
        raced.status = 'waiting';
        raced.customerId = customerId;
        raced.cancelledAt = null;
        await raced.save();
        return { subscribed: true, already: true, subscription: raced };
      }
    }
    throw error;
  }
};

export const cancelCustomerRestock = async (
  { customer, productIdOrSlug },
  deps = {}
) => {
  const { ProductModel = Product, SubscriptionModel = RestockSubscription } = deps;
  if (!customer?.id && !customer?._id) {
    const err = new Error('Customer authentication required.');
    err.status = 401;
    throw err;
  }
  const customerId = customer.id || customer._id;
  const email = String(customer.email || '').trim().toLowerCase();
  const product = await resolveProduct(productIdOrSlug, ProductModel);
  if (!product) return { cancelled: 0, reason: 'product_not_found' };

  const result = await SubscriptionModel.updateMany(
    {
      productId: product._id,
      status: { $in: ['waiting', 'failed', 'active'] },
      $or: [{ customerId }, ...(email ? [{ email }] : [])],
    },
    {
      $set: {
        status: 'cancelled',
        cancelledAt: new Date(),
        sendLockAt: null,
      },
    }
  );

  return { cancelled: result.modifiedCount || result.nModified || 0 };
};

export const syncCustomerWishlistRestock = async (
  { customer, items = [] },
  deps = {}
) => {
  const { SubscriptionModel = RestockSubscription } = deps;
  const keys = (Array.isArray(items) ? items : [])
    .map((item) => String(item?.productId || item?.id || item?.slug || item || '').trim())
    .filter(Boolean);

  const subscribed = [];
  for (const key of keys) {
    try {
      const result = await subscribeCustomerToRestock(
        { customer, productIdOrSlug: key, source: 'wishlist' },
        deps
      );
      if (result.subscribed) subscribed.push(String(result.productId || result.subscription?.productId));
    } catch {
      /* skip unknown catalogue ids */
    }
  }

  const customerId = customer.id || customer._id;
  const email = String(customer.email || '').trim().toLowerCase();
  const waiting = await SubscriptionModel.find({
    status: { $in: ['waiting', 'failed', 'active'] },
    $or: [{ customerId }, ...(email ? [{ email }] : [])],
  });

  const keep = new Set(subscribed.filter(Boolean));
  let cancelled = 0;
  for (const sub of waiting) {
    if (keep.has(String(sub.productId))) continue;
    const product = await resolveProduct(sub.productId, deps.ProductModel || Product);
    const stillWishlisted = keys.some(
      (key) =>
        String(product?._id) === key ||
        String(product?.slug) === key ||
        String(product?.sku) === key
    );
    if (stillWishlisted) continue;
    sub.status = 'cancelled';
    sub.cancelledAt = new Date();
    sub.sendLockAt = null;
    await sub.save();
    cancelled += 1;
  }

  return { subscribed: subscribed.length, cancelled };
};

export const reopenSubscriptionsAfterOutOfStock = async (product, deps = {}) => {
  const { SubscriptionModel = RestockSubscription } = deps;
  if (!product?._id) return { reopened: 0 };
  const result = await SubscriptionModel.updateMany(
    {
      productId: product._id,
      status: { $in: ['sent', 'notified', 'failed'] },
    },
    {
      $set: {
        status: 'waiting',
        restockEventId: null,
        sendLockAt: null,
        errorDetails: '',
        failedAt: null,
      },
    }
  );
  return { reopened: result.modifiedCount || result.nModified || 0 };
};

const customerPurchasedProduct = async (subscription, product, OrderModel = Order) => {
  const email = String(subscription.email || '').trim().toLowerCase();
  if (!email || !product?._id) return false;
  const productId = String(product._id);
  const slug = String(product.slug || '');
  const order = await OrderModel.findOne({
    customerEmail: email,
    paymentStatus: 'Paid',
    orderStatus: { $ne: 'Cancelled' },
    createdAt: { $gte: subscription.subscribedAt || subscription.createdAt || new Date(0) },
    $or: [
      { 'items.productId': productId },
      ...(slug ? [{ 'items.productId': slug }] : []),
    ],
  });
  return Boolean(order);
};

const resolveRegisteredCustomer = async (subscription, CustomerModel = Customer) => {
  if (subscription.customerId) {
    const byId = await CustomerModel.findById(subscription.customerId);
    if (byId && byId.status !== 'Blocked') return byId;
  }
  const email = String(subscription.email || '').trim().toLowerCase();
  if (!email) return null;
  const byEmail = await CustomerModel.findOne({ email });
  if (byEmail && byEmail.status !== 'Blocked') return byEmail;
  return null;
};

const claimSubscription = async (subscription, eventId, SubscriptionModel) => {
  const staleBefore = new Date(Date.now() - SEND_LOCK_MS);
  return SubscriptionModel.findOneAndUpdate(
    {
      _id: subscription._id,
      status: { $in: ['waiting', 'failed', 'active'] },
      lastSuccessfulEventId: { $ne: eventId },
      $or: [{ sendLockAt: null }, { sendLockAt: { $lte: staleBefore } }],
    },
    { $set: { sendLockAt: new Date(), restockEventId: eventId } },
    { new: true }
  );
};

const claimOrCreateEvent = async (product, previousStock, newStock, trigger, EventModel) => {
  const open = await EventModel.findOne({
    productId: product._id,
    status: { $in: ['processing', 'pending_email'] },
  });
  if (open) return { event: open, created: false };

  try {
    const event = await EventModel.create({
      productId: product._id,
      productName: product.name || '',
      previousStock,
      newStock,
      status: 'processing',
      trigger,
    });
    return { event, created: true };
  } catch (error) {
    if (error?.code === 11000) {
      const raced = await EventModel.findOne({
        productId: product._id,
        status: { $in: ['processing', 'pending_email'] },
      });
      if (raced) return { event: raced, created: false };
    }
    throw error;
  }
};

/**
 * Send restock emails for a product that moved from 0 to in-stock.
 * Never throws to callers that wrap it — stock updates must succeed independently.
 */
export const processRestockNotifications = async (product, deps = {}) => {
  const {
    SubscriptionModel = RestockSubscription,
    EventModel = RestockEvent,
    CustomerModel = Customer,
    OrderModel = Order,
    env = process.env,
    sendMail = defaultSendMail,
    logger = console,
    previousStock = 0,
    trigger = 'stock_update',
    retryFailedOnly = false,
  } = deps;

  if (!product?._id) return { notified: 0, skipped: true, reason: 'invalid_product' };
  const stock = Number(product.stock) || 0;
  if (stock <= 0) return { notified: 0, skipped: true, reason: 'still_oos' };

  let event;
  if (retryFailedOnly) {
    const latest = await EventModel.find({ productId: product._id })
      .sort({ createdAt: -1 })
      .limit(1);
    event = Array.isArray(latest) ? latest[0] : null;
    if (!event) return { notified: 0, skipped: true, reason: 'no_event' };
  } else {
    const claimedEvent = await claimOrCreateEvent(
      product,
      Number(previousStock) || 0,
      stock,
      trigger,
      EventModel
    );
    event = claimedEvent.event;
    if (!claimedEvent.created && event.status === 'processing') {
      return {
        notified: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        eligible: 0,
        eventId: event._id,
        reason: 'already_processing',
        emailConfigured: isSmtpConfigured(env),
      };
    }
  }

  const pending = await SubscriptionModel.find({
    productId: product._id,
    status: { $in: retryFailedOnly ? ['failed'] : ['waiting', 'failed', 'active'] },
  }).limit(500);

  const smtpReady = isSmtpConfigured(env);
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let eligible = 0;

  for (const sub of pending) {
    try {
      if (String(sub.lastSuccessfulEventId || '') === String(event._id)) {
        skipped += 1;
        continue;
      }

      const claimed = await claimSubscription(sub, event._id, SubscriptionModel);
      if (!claimed) {
        skipped += 1;
        continue;
      }

      const registered = await resolveRegisteredCustomer(claimed, CustomerModel);
      if (!registered) {
        claimed.status = 'cancelled';
        claimed.cancelledAt = new Date();
        claimed.errorDetails = 'Guest or unregistered email skipped.';
        claimed.sendLockAt = null;
        await claimed.save();
        skipped += 1;
        continue;
      }

      const email = String(registered.email || claimed.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        claimed.status = 'failed';
        claimed.failedAt = new Date();
        claimed.errorDetails = 'Invalid customer email address.';
        claimed.sendLockAt = null;
        await claimed.save();
        failed += 1;
        continue;
      }

      const purchased = await customerPurchasedProduct(claimed, product, OrderModel);
      if (purchased) {
        claimed.status = 'cancelled';
        claimed.cancelledAt = new Date();
        claimed.errorDetails = 'Customer purchased this product before notification.';
        claimed.sendLockAt = null;
        await claimed.save();
        skipped += 1;
        continue;
      }

      eligible += 1;
      claimed.customerId = registered._id;
      claimed.customerName = registered.name || claimed.customerName;
      claimed.email = email;

      if (!smtpReady) {
        claimed.status = 'waiting';
        claimed.sendLockAt = null;
        claimed.errorDetails = 'SMTP not configured.';
        await claimed.save();
        skipped += 1;
        continue;
      }

      const payload = buildRestockEmailPayload(
        product,
        claimed.customerName || registered.name,
        env
      );

      try {
        await sendMail({
          to: email,
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
          attachments: payload.attachments,
          env,
        });
        claimed.status = 'sent';
        claimed.sentAt = new Date();
        claimed.notifiedAt = claimed.sentAt;
        claimed.lastSuccessfulEventId = event._id;
        claimed.lastNotifiedStock = stock;
        claimed.errorDetails = '';
        claimed.failedAt = null;
        claimed.sendLockAt = null;
        await claimed.save();
        sent += 1;
      } catch (mailErr) {
        const reason = String(mailErr?.message || 'Email delivery failed').slice(0, 400);
        logger.warn?.(`[restock-notify] email failed for ${email}: ${reason}`);
        claimed.status = 'failed';
        claimed.failedAt = new Date();
        claimed.errorDetails = reason;
        claimed.sendLockAt = null;
        await claimed.save();
        failed += 1;
      }
    } catch (err) {
      logger.warn?.('[restock-notify] subscription processing failed:', err?.message || err);
      failed += 1;
    }
  }

  event.eligibleCount = retryFailedOnly
    ? Math.max(Number(event.eligibleCount) || 0, eligible)
    : eligible;
  event.sentCount = (Number(event.sentCount) || 0) + sent;
  event.failedCount = failed;
  event.skippedCount = retryFailedOnly
    ? (Number(event.skippedCount) || 0) + skipped
    : skipped;
  event.newStock = stock;
  if (!smtpReady && pending.length) {
    event.status = 'pending_email';
  } else if (failed > 0) {
    event.status = 'completed';
    event.completedAt = new Date();
  } else {
    event.status = 'completed';
    event.completedAt = new Date();
  }
  await event.save();

  logger.info?.(
    JSON.stringify({
      type: 'restock_notification',
      productId: String(product._id),
      productName: product.name,
      previousStock: event.previousStock,
      newStock: stock,
      eligibleCustomers: eligible,
      emailsSent: sent,
      emailsFailed: failed,
      skipped,
      eventId: String(event._id),
      smtpConfigured: smtpReady,
    })
  );

  if (failed > 0 && smtpReady && !retryFailedOnly) {
    setTimeout(() => {
      processRestockNotifications(product, {
        ...deps,
        retryFailedOnly: true,
        trigger: 'retry_failed',
      }).catch((err) => logger.warn?.('[restock-notify] retry failed:', err?.message || err));
    }, 1500);
  }

  return {
    notified: sent,
    sent,
    failed,
    skipped,
    eligible,
    eventId: event._id,
    emailConfigured: smtpReady,
  };
};

export const maybeHandleStockChange = (product, stockBefore, stockAfter, trigger = 'stock_update') => {
  const before = Number(stockBefore) || 0;
  const after = Number(stockAfter) || 0;
  if (before <= 0 && after > 0) {
    processRestockNotifications(product, { previousStock: before, trigger }).catch((err) =>
      console.warn('[restock-notify] send failed:', err.message)
    );
  } else if (before > 0 && after <= 0) {
    reopenSubscriptionsAfterOutOfStock(product).catch((err) =>
      console.warn('[restock-notify] reopen failed:', err.message)
    );
  }
};

export const retryPendingRestockEvents = async (deps = {}) => {
  const { EventModel = RestockEvent, ProductModel = Product, logger = console } = deps;
  const open = await EventModel.find({ status: { $in: ['pending_email', 'processing'] } }).limit(50);
  let retried = 0;
  for (const event of open) {
    const product = await ProductModel.findById(event.productId);
    if (!product || Number(product.stock) <= 0) continue;
    await processRestockNotifications(product, {
      ...deps,
      previousStock: event.previousStock,
      trigger: 'retry_pending',
    });
    retried += 1;
  }
  if (retried) logger.info?.(`[restock-notify] retried ${retried} pending restock event(s)`);
  return { retried };
};
