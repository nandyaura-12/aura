import mongoose from 'mongoose';
import AdminNotification from '../models/AdminNotification.js';

const toPublicNotification = (doc) => ({
  _id: doc._id,
  type: doc.type,
  orderRef: doc.orderRef,
  orderId: doc.orderId,
  title: doc.title,
  message: doc.message,
  customerName: doc.customerName,
  itemCount: doc.itemCount,
  totalAmount: doc.totalAmount,
  deliveredBy: doc.deliveredBy,
  isRead: Boolean(doc.isRead),
  readAt: doc.readAt || null,
  emailStatus: doc.emailStatus,
  emailSentAt: doc.emailSentAt || null,
  emailError: doc.emailError || '',
  createdAt: doc.createdAt,
});

// @desc    Get admin notifications + unread count
// @route   GET /api/admin/notifications
export const getAdminNotifications = async (req, res) => {
  try {
    const rawLimit = Number(req.query?.limit);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
      : 50;
    const unreadOnly = String(req.query?.unreadOnly || '').toLowerCase() === 'true';

    const filter = unreadOnly ? { isRead: false } : {};
    const [notifications, unreadCount] = await Promise.all([
      AdminNotification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      AdminNotification.countDocuments({ isRead: false }),
    ]);

    res.json({
      notifications: notifications.map(toPublicNotification),
      unreadCount,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark a single admin notification as read
// @route   PATCH /api/admin/notifications/:id/read
export const markAdminNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid notification id.' });
    }

    let updated = await AdminNotification.findOneAndUpdate(
      { _id: id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).lean();

    if (!updated) {
      updated = await AdminNotification.findById(id).lean();
    }

    if (!updated) {
      return res.status(404).json({ message: 'Notification not found.' });
    }

    const unreadCount = await AdminNotification.countDocuments({ isRead: false });
    res.json({
      notification: toPublicNotification(updated),
      unreadCount,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark all unread admin notifications as read
// @route   PATCH /api/admin/notifications/read-all
export const markAllAdminNotificationsRead = async (_req, res) => {
  try {
    const now = new Date();
    const result = await AdminNotification.updateMany(
      { isRead: false },
      { $set: { isRead: true, readAt: now } }
    );
    res.json({
      modifiedCount: result.modifiedCount || 0,
      unreadCount: 0,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
