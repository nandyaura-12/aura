import React, { useCallback, useEffect, useState } from 'react';
import StatCard from '../components/StatCard';
import { IndianRupee, ShoppingBag, Gem, Users, ArrowUpRight, Sparkles, Bell, CheckCheck } from 'lucide-react';
import {
  ADMIN_NOTIFICATIONS_CHANGED_EVENT,
  fetchOrders,
  fetchProducts,
  fetchCustomers,
  fetchAdminNotificationsApi,
  markAdminNotificationReadApi,
  markAllAdminNotificationsReadApi,
  notifyAdminNotificationsChanged,
} from '../services/api';
import { formatInr } from '../data/catalog';
import { Link } from 'react-router-dom';

const Dashboard = () => {
  const [stats, setStats] = useState({
    totalRevenue: 7496,
    totalOrders: 3,
    totalProducts: 5,
    totalCustomers: 3,
  });
  const [recentOrders, setRecentOrders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notifLoading, setNotifLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      setNotifLoading(true);
      const res = await fetchAdminNotificationsApi({ limit: 20 });
      setNotifications(res.data?.notifications || []);
      setUnreadCount(Number(res.data?.unreadCount) || 0);
    } catch (err) {
      console.error('Error fetching delivery notifications:', err);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const [ordersRes, productsRes, customersRes] = await Promise.allSettled([
          fetchOrders(),
          fetchProducts(),
          fetchCustomers(),
        ]);

        let ordersData = ordersRes.status === 'fulfilled' ? ordersRes.value.data : [];
        let productsData = productsRes.status === 'fulfilled' ? productsRes.value.data : [];
        let customersData = customersRes.status === 'fulfilled' ? customersRes.value.data : [];

        setRecentOrders(ordersData.slice(0, 5));
        const rev = ordersData.reduce((acc, curr) => acc + (curr.totalAmount || 0), 0);

        setStats({
          totalRevenue: rev || 7496,
          totalOrders: ordersData.length || 3,
          totalProducts: productsData.length || 5,
          totalCustomers: customersData.length || 3,
        });
      } catch (err) {
        console.error('Error fetching dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
    loadNotifications();

    window.addEventListener(ADMIN_NOTIFICATIONS_CHANGED_EVENT, loadNotifications);
    return () => window.removeEventListener(ADMIN_NOTIFICATIONS_CHANGED_EVENT, loadNotifications);
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      const res = await markAdminNotificationReadApi(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount(Number(res.data?.unreadCount ?? Math.max(0, unreadCount - 1)));
      notifyAdminNotificationsChanged();
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    if (!unreadCount) return;
    try {
      await markAllAdminNotificationsReadApi();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      notifyAdminNotificationsChanged();
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Antique Jewellery Dashboard</h1>
          <p className="page-subtitle">Welcome to Nandys Aura — antique &amp; temple jewellery boutique portal</p>
        </div>
        <Link to="/admin/products" className="btn btn-primary">
          <Sparkles size={18} /> + Add New Antique Piece
        </Link>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Total Antique Revenue"
          value={formatInr(stats.totalRevenue)}
          icon={IndianRupee}
          trend="18.5%"
        />
        <StatCard
          title="Antique Orders"
          value={stats.totalOrders}
          icon={ShoppingBag}
          trend="12.0%"
        />
        <StatCard
          title="Catalogue Collection"
          value={`${stats.totalProducts} Pieces`}
          icon={Gem}
        />
        <StatCard
          title="Valued Clients"
          value={stats.totalCustomers}
          icon={Users}
          trend="15.4%"
        />
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-header-bar">
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: '800' }}>Recent Antique Purchases</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Temple, nakshi and heritage piece orders
            </p>
          </div>
          <Link to="/admin/orders" className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
            View All Orders <ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Client</th>
                <th>Total Value</th>
                <th>Payment</th>
                <th>Delivery Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length > 0 ? (
                recentOrders.map((order) => (
                  <tr key={order._id || order.orderId}>
                    <td data-label="Order ID" data-span="full" style={{ fontWeight: '700', fontFamily: 'var(--font-mono)', color: 'var(--primary-gold)' }}>
                      {order.orderId}
                    </td>
                    <td data-label="Client" data-span="full">
                      <div style={{ fontWeight: '700' }}>{order.customerName}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{order.customerEmail}</div>
                    </td>
                    <td data-label="Total" style={{ fontWeight: '800' }}>{formatInr(order.totalAmount)}</td>
                    <td data-label="Payment">
                      <span className={`badge badge-${order.paymentStatus?.toLowerCase()}`}>
                        {order.paymentStatus}
                      </span>
                    </td>
                    <td data-label="Delivery">
                      <span className={`badge badge-${order.orderStatus?.toLowerCase()}`}>
                        {order.orderStatus}
                      </span>
                    </td>
                    <td data-label="Date" style={{ color: 'var(--text-muted)' }}>
                      {new Date(order.createdAt || Date.now()).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>
                    {loading ? 'Loading recent antique purchases...' : 'No recent orders yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap" style={{ marginTop: '1.5rem' }}>
        <div className="table-header-bar">
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Bell size={18} />
              Delivery Notifications
              {unreadCount > 0 && (
                <span className="badge badge-processing" style={{ fontSize: '0.75rem' }}>
                  {unreadCount} unread
                </span>
              )}
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Automatic admin alerts recorded when orders are marked Delivered
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: '0.85rem' }}
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={16} /> Mark All Read
            </button>
          )}
        </div>

        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Summary</th>
                <th>Email Alert</th>
                <th>Status</th>
                <th>Notified At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {notifications.length > 0 ? (
                notifications.map((item) => (
                  <tr
                    key={item._id}
                    style={item.isRead ? undefined : { background: 'rgba(61, 67, 30, 0.04)' }}
                  >
                    <td data-label="Order ID" style={{ fontWeight: '700', fontFamily: 'var(--font-mono)' }}>
                      <Link
                        to={`/admin/orders?q=${encodeURIComponent(item.orderId || '')}`}
                        style={{ color: 'var(--primary-gold)', textDecoration: 'none' }}
                      >
                        {item.orderId}
                      </Link>
                    </td>
                    <td data-label="Summary">
                      <div style={{ fontWeight: item.isRead ? '600' : '800' }}>{item.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{item.message}</div>
                    </td>
                    <td data-label="Email Alert">
                      <span
                        className={`badge ${
                          item.emailStatus === 'sent'
                            ? 'badge-delivered'
                            : item.emailStatus === 'failed'
                              ? 'badge-cancelled'
                              : 'badge-pending'
                        }`}
                        title={item.emailError || ''}
                      >
                        {item.emailStatus || 'skipped'}
                      </span>
                    </td>
                    <td data-label="Status">
                      <span className={`badge ${item.isRead ? 'badge-delivered' : 'badge-processing'}`}>
                        {item.isRead ? 'Read' : 'Unread'}
                      </span>
                    </td>
                    <td data-label="Notified At" style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {new Date(item.createdAt || Date.now()).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td data-label="Action">
                      {!item.isRead ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                          onClick={() => handleMarkRead(item._id)}
                        >
                          Mark read
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    {notifLoading
                      ? 'Loading delivery notifications...'
                      : 'No delivery notifications recorded yet. Mark an order as Delivered to create one.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
