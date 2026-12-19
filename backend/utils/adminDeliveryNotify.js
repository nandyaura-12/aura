import AdminNotification from '../models/AdminNotification.js';
import AdminSettings from '../models/AdminSettings.js';
import { getConfiguredAdminEmail } from './adminCredentials.js';

export const buildOrderDeliveredDedupeKey = (order) => {
  const key = order?._id ? String(order._id) : String(order?.orderId || '').trim();
  return `order_delivered:${key}`;
};

const formatInrPlain = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString('en-IN')}`;

const isSmtpConfigured = (env = process.env) =>
  Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);

export const resolveAdminNotificationRecipient = async ({
  env = process.env,
  findSettings = () => AdminSettings.findOne({ key: 'default' }).select('email').lean(),
} = {}) => {
  const dedicated = String(env.ADMIN_NOTIFICATION_EMAIL || '').trim().toLowerCase();
  if (dedicated) return dedicated;

  try {
    const settings = await findSettings();
    const dbEmail = String(settings?.email || '').trim().toLowerCase();
    if (dbEmail) return dbEmail;
  } catch {
    /* fallback to configured env email */
  }

  return getConfiguredAdminEmail();
};

const defaultSendMail = async ({ to, subject, text, html, env = process.env }) => {
  const nodemailerModule = await import('nodemailer');
  const nodemailer = nodemailerModule.default || nodemailerModule;
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: String(env.SMTP_SECURE || '').toLowerCase() === 'true',
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  });
};

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const buildDeliveryEmailPayload = (order, deliveredBy = 'admin', env = process.env) => {
  const orderId = String(order?.orderId || 'Order').trim();
  const customerName = String(order?.customerName || 'Customer').trim();
  const items = Array.isArray(order?.items) ? order.items : [];
  const itemCount = items.reduce((sum, item) => sum + (Number(item?.quantity) || 1), 0);
  const totalAmount = Number(order?.totalAmount) || 0;
  const deliveredAt = new Date().toISOString();
  const siteBase = String(env.PUBLIC_SITE_URL || env.STOREFRONT_URL || 'https://www.nandysaura.com')
    .trim()
    .replace(/\/+$/, '');
  const adminOrderUrl = `${siteBase}/admin/orders?q=${encodeURIComponent(orderId)}`;

  const subject = `Order Delivered: ${orderId} — Nandys Aura`;
  const text = [
    `Order ${orderId} has been marked as Delivered.`,
    '',
    `Order ID: ${orderId}`,
    `Customer: ${customerName}`,
    `Items: ${itemCount}`,
    `Order Total: ${formatInrPlain(totalAmount)}`,
    `Updated By: ${deliveredBy}`,
    `Timestamp (UTC): ${deliveredAt}`,
    '',
    `View in Admin Panel: ${adminOrderUrl}`,
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1a1a14; max-width: 560px; margin: 0 auto; border: 1px solid #e5dfd3; border-radius: 10px; overflow: hidden;">
      <div style="background: #2f3418; color: #f9f7f2; padding: 16px 20px;">
        <h2 style="margin: 0; font-size: 18px;">Order Delivered — Nandys Aura</h2>
      </div>
      <div style="padding: 20px; background: #ffffff; line-height: 1.55; font-size: 14px;">
        <p style="margin-top: 0;">Order <strong>${escapeHtml(orderId)}</strong> has been marked as <strong>Delivered</strong>.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 14px 0;">
          <tr><td style="padding: 6px 0; color: #6f6b63;">Order ID</td><td style="padding: 6px 0; font-weight: 700;">${escapeHtml(orderId)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6f6b63;">Customer</td><td style="padding: 6px 0;">${escapeHtml(customerName)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6f6b63;">Items</td><td style="padding: 6px 0;">${itemCount}</td></tr>
          <tr><td style="padding: 6px 0; color: #6f6b63;">Order Total</td><td style="padding: 6px 0; font-weight: 700;">${escapeHtml(formatInrPlain(totalAmount))}</td></tr>
          <tr><td style="padding: 6px 0; color: #6f6b63;">Marked By</td><td style="padding: 6px 0;">${escapeHtml(deliveredBy)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6f6b63;">Timestamp (UTC)</td><td style="padding: 6px 0;">${escapeHtml(deliveredAt)}</td></tr>
        </table>
        <p style="margin: 18px 0 0;">
          <a href="${escapeHtml(adminOrderUrl)}" style="display: inline-block; background: #2f3418; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 999px; font-weight: 700; font-size: 13px;">
            View Order in Admin Panel
          </a>
        </p>
      </div>
    </div>
  `.trim();

  return { subject, text, html, itemCount, totalAmount, customerName, orderId };
};

/**
 * Create a deduplicated AdminNotification and send an admin email when an order
 * transitions to Delivered. Never throws — email or notification failures must
 * never interrupt order status updates.
 */
export const notifyAdminOrderDelivered = async (
  order,
  deliveredBy = 'admin',
  deps = {}
) => {
  const {
    NotificationModel = AdminNotification,
    env = process.env,
    resolveRecipient = () => resolveAdminNotificationRecipient({ env }),
    sendMail = defaultSendMail,
    logger = console,
    backgroundEmail = false,
  } = deps;

  if (!order || (!order._id && !order.orderId)) {
    return { created: false, duplicate: false, emailStatus: 'skipped', reason: 'invalid_order' };
  }

  const dedupeKey = buildOrderDeliveredDedupeKey(order);
  const { subject, text, html, itemCount, totalAmount, customerName, orderId } =
    buildDeliveryEmailPayload(order, deliveredBy, env);

  const title = `Order ${orderId} delivered`;
  const message = `${customerName} · ${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${formatInrPlain(totalAmount)}`;

  const smtpConfigured = isSmtpConfigured(env);

  let notification;
  try {
    const existing = await NotificationModel.findOne({ dedupeKey });
    if (existing) {
      return {
        created: false,
        duplicate: true,
        notification: existing,
        emailStatus: existing.emailStatus,
      };
    }

    notification = await NotificationModel.create({
      type: 'ORDER_DELIVERED',
      dedupeKey,
      orderRef: order._id,
      orderId,
      title,
      message,
      customerName,
      itemCount,
      totalAmount,
      deliveredBy: String(deliveredBy || 'admin').trim(),
      isRead: false,
      emailStatus: smtpConfigured ? 'pending' : 'skipped',
      emailError: smtpConfigured ? '' : 'SMTP not configured.',
    });
  } catch (error) {
    // Unique index guard against concurrent duplicate delivery transitions.
    if (error?.code === 11000 || /duplicate key/i.test(String(error?.message || ''))) {
      return { created: false, duplicate: true, emailStatus: 'skipped' };
    }
    logger.warn?.('[admin-delivery-notify] failed to persist notification:', error?.message || error);
    return { created: false, duplicate: false, emailStatus: 'failed', error: error?.message || String(error) };
  }

  if (!smtpConfigured) {
    return { created: true, duplicate: false, notification, emailStatus: 'skipped' };
  }

  const dispatchEmail = async () => {
    try {
      const recipient = await resolveRecipient();
      if (!recipient) {
        notification.emailStatus = 'skipped';
        notification.emailError = 'No admin recipient email configured.';
        await notification.save();
        return { created: true, duplicate: false, notification, emailStatus: 'skipped' };
      }

      notification.emailRecipient = recipient;

      await sendMail({ to: recipient, subject, text, html, env });
      notification.emailStatus = 'sent';
      notification.emailSentAt = new Date();
      notification.emailError = '';
      await notification.save();

      return { created: true, duplicate: false, notification, emailStatus: 'sent' };
    } catch (error) {
      const reason = String(error?.message || 'Email delivery failed').slice(0, 300);
      logger.warn?.(`[admin-delivery-notify] email failed for order ${orderId}: ${reason}`);
      try {
        notification.emailStatus = 'failed';
        notification.emailError = reason;
        await notification.save();
      } catch (saveErr) {
        logger.warn?.('[admin-delivery-notify] failed to record email error:', saveErr?.message || saveErr);
      }
      return { created: true, duplicate: false, notification, emailStatus: 'failed', error: reason };
    }
  };

  if (backgroundEmail) {
    dispatchEmail().catch(() => {});
    return { created: true, duplicate: false, notification, emailStatus: 'pending' };
  }

  return dispatchEmail();
};
