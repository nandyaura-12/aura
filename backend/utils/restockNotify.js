import RestockSubscription from '../models/RestockSubscription.js';

/**
 * Mark active restock subscriptions as notified when stock becomes available.
 * Email sending is best-effort and only runs when SMTP is configured.
 * Never sends to customers during automated tests without SMTP.
 */
export const processRestockNotifications = async (product) => {
  if (!product?._id) return { notified: 0, skipped: true };
  const stock = Number(product.stock) || 0;
  if (stock <= 0) return { notified: 0, skipped: true, reason: 'still_oos' };

  const pending = await RestockSubscription.find({
    productId: product._id,
    status: 'active',
  }).limit(500);

  if (!pending.length) return { notified: 0 };

  const smtpReady = Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM
  );

  let notified = 0;
  for (const sub of pending) {
    // Prevent duplicate notifications for the same restock wave.
    if (sub.notifiedAt && sub.lastNotifiedStock != null && sub.lastNotifiedStock > 0) {
      continue;
    }

    // Without SMTP, leave subscriptions active for a later configured send — never fake "notified".
    if (!smtpReady) {
      continue;
    }

    try {
      // Dynamic import keeps nodemailer optional until installed + configured.
      const nodemailer = await import('nodemailer').catch(() => null);
      if (!nodemailer?.createTransport) {
        console.warn('[restock-notify] nodemailer not installed; subscription left active.');
        continue;
      }
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: sub.email,
        subject: `${product.name} is back in stock — Nandys Aura`,
        text: `"${product.name}" is available again (${stock} in stock).\n\nVisit: ${process.env.PUBLIC_SITE_URL || 'https://www.nandysaura.com'}/product/${product.slug || product._id}\n`,
      });
    } catch (err) {
      console.warn('[restock-notify] email failed:', err.message);
      continue;
    }

    sub.status = 'notified';
    sub.notifiedAt = new Date();
    sub.lastNotifiedStock = stock;
    await sub.save();
    notified += 1;
  }

  return { notified, emailConfigured: smtpReady };
};
