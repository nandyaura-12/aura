import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Sparkles, LogOut, ChevronDown, Menu, X, CheckCheck } from 'lucide-react';
import { logoutAdmin } from '../data/adminAuth';
import { formatLiveOfferMarquee } from '../data/offerBanner';
import { getStoreSettings, loadStoreSettings, STORE_SETTINGS_CHANGED } from '../data/storeSettings';
import {
  ADMIN_NOTIFICATIONS_CHANGED_EVENT,
  fetchAdminNotificationsApi,
  fetchOffers,
  markAdminNotificationReadApi,
  markAllAdminNotificationsReadApi,
  notifyAdminNotificationsChanged,
} from '../services/api';
import '../styles/components/Navbar.css';

const formatNotificationTime = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const Navbar = ({ searchTerm, setSearchTerm, onSearchSubmit, onToggleSidebar, sidebarOpen }) => {
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [liveOfferBanner, setLiveOfferBanner] = useState('');
  const profileRef = useRef(null);
  const notifRef = useRef(null);

  const loadLiveOfferBanner = useCallback(async () => {
    try {
      const settings = await loadStoreSettings().catch(() => getStoreSettings());
      if (settings.useCustomBanner) {
        setLiveOfferBanner(settings.bannerText || '');
        return;
      }
      const res = await fetchOffers();
      setLiveOfferBanner(formatLiveOfferMarquee(res.data || []));
    } catch {
      /* keep the last live-offer line if offers are temporarily unreachable */
    }
  }, []);

  const loadNotifications = useCallback(async ({ silent = true } = {}) => {
    try {
      if (!silent) setLoadingNotifs(true);
      const res = await fetchAdminNotificationsApi({ limit: 15 });
      setNotifications(res.data?.notifications || []);
      setUnreadCount(Number(res.data?.unreadCount) || 0);
    } catch {
      /* keep navbar resilient if notifications endpoint is temporarily unreachable */
    } finally {
      if (!silent) setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications({ silent: true });
    loadLiveOfferBanner();
    const onChanged = () => loadNotifications({ silent: true });
    const onFocus = () => {
      loadNotifications({ silent: true });
      loadLiveOfferBanner();
    };
    window.addEventListener(ADMIN_NOTIFICATIONS_CHANGED_EVENT, onChanged);
    window.addEventListener('focus', onFocus);
    window.addEventListener(STORE_SETTINGS_CHANGED, loadLiveOfferBanner);
    window.addEventListener('storage', loadLiveOfferBanner);
    const timer = window.setInterval(() => loadNotifications({ silent: true }), 60000);
    const offerTimer = window.setInterval(() => loadLiveOfferBanner(), 60000);
    return () => {
      window.removeEventListener(ADMIN_NOTIFICATIONS_CHANGED_EVENT, onChanged);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(STORE_SETTINGS_CHANGED, loadLiveOfferBanner);
      window.removeEventListener('storage', loadLiveOfferBanner);
      window.clearInterval(timer);
      window.clearInterval(offerTimer);
    };
  }, [loadNotifications, loadLiveOfferBanner]);

  const handleLogout = () => {
    setProfileOpen(false);
    setNotifOpen(false);
    logoutAdmin();
    navigate('/admin/login', { replace: true });
  };

  useEffect(() => {
    if (!profileOpen && !notifOpen) return undefined;
    const onPointerDown = (e) => {
      if (profileOpen && profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen, notifOpen]);

  const handleToggleNotifications = () => {
    setProfileOpen(false);
    setNotifOpen((open) => {
      const next = !open;
      if (next) loadNotifications({ silent: false });
      return next;
    });
  };

  const handleNotificationClick = async (item) => {
    setNotifOpen(false);
    if (!item.isRead) {
      try {
        const res = await markAdminNotificationReadApi(item._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount(Number(res.data?.unreadCount ?? Math.max(0, unreadCount - 1)));
        notifyAdminNotificationsChanged();
      } catch {
        /* ignore */
      }
    }
    if (item.orderId) {
      navigate(`/admin/orders?q=${encodeURIComponent(item.orderId)}`);
    } else {
      navigate('/admin/orders');
    }
  };

  const handleMarkAllRead = async () => {
    if (!unreadCount) return;
    try {
      await markAllAdminNotificationsReadApi();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      notifyAdminNotificationsChanged();
    } catch {
      /* ignore */
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-leading">
        <button
          type="button"
          className="admin-menu-btn"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={Boolean(sidebarOpen)}
        >
          {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <form className="search-box" role="search" onSubmit={onSearchSubmit}>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search pieces, orders, SKU..."
            aria-label="Search admin"
            value={searchTerm || ''}
            onChange={(e) => setSearchTerm && setSearchTerm(e.target.value)}
            enterKeyHint="search"
          />
        </form>
      </div>

      <div className="navbar-actions">
        <div className="gold-rate" title={liveOfferBanner || undefined}>
          <Sparkles size={16} />
          <span>{liveOfferBanner || 'No live offer right now'}</span>
        </div>

        <div className="notif-menu" ref={notifRef}>
          <button
            type="button"
            className="btn-icon notif-bell-btn"
            title="Notifications"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
            aria-haspopup="menu"
            aria-expanded={notifOpen}
            onClick={handleToggleNotifications}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="notif-badge" aria-hidden="true">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="notif-dropdown" role="menu" aria-label="Delivery notifications">
              <div className="notif-dropdown__head">
                <div>
                  <span className="notif-dropdown__title">Delivery Notifications</span>
                  <span className="notif-dropdown__sub">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="notif-dropdown__mark-all"
                    onClick={handleMarkAllRead}
                  >
                    <CheckCheck size={14} /> Mark all read
                  </button>
                )}
              </div>

              <div className="notif-dropdown__list">
                {loadingNotifs && notifications.length === 0 ? (
                  <div className="notif-dropdown__empty">Loading notifications…</div>
                ) : notifications.length === 0 ? (
                  <div className="notif-dropdown__empty">No delivery notifications yet.</div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item._id}
                      type="button"
                      className={`notif-dropdown__item${item.isRead ? '' : ' is-unread'}`}
                      onClick={() => handleNotificationClick(item)}
                      role="menuitem"
                    >
                      <span className="notif-dropdown__dot" aria-hidden="true" />
                      <span className="notif-dropdown__body">
                        <span className="notif-dropdown__item-title">{item.title}</span>
                        <span className="notif-dropdown__item-msg">{item.message}</span>
                        <span className="notif-dropdown__item-meta">
                          <span>{formatNotificationTime(item.createdAt)}</span>
                          <span className={`notif-email-pill is-${item.emailStatus || 'skipped'}`}>
                            Email: {item.emailStatus || 'skipped'}
                          </span>
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>

              <div className="notif-dropdown__foot">
                <button
                  type="button"
                  className="notif-dropdown__view-all"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate('/admin');
                  }}
                >
                  View history on Dashboard
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="admin-profile" ref={profileRef}>
          <button
            type="button"
            className="admin-badge"
            onClick={() => {
              setNotifOpen(false);
              setProfileOpen((open) => !open);
            }}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            title="Account menu"
          >
            <span className="avatar">NA</span>
            <span className="admin-badge__text">
              <span className="admin-badge__name">Nandys Aura</span>
              <span className="admin-badge__role">Store Manager</span>
            </span>
            <ChevronDown
              size={16}
              className={`admin-badge__chevron${profileOpen ? ' is-open' : ''}`}
            />
          </button>

          {profileOpen && (
            <div className="profile-dropdown" role="menu" aria-label="Account">
              <div className="profile-dropdown__head">
                <span className="avatar">NA</span>
                <span className="admin-badge__text">
                  <span className="admin-badge__name">Nandys Aura</span>
                  <span className="admin-badge__role">Store Manager</span>
                </span>
              </div>
              <button
                type="button"
                className="profile-dropdown__item profile-dropdown__item--logout"
                onClick={handleLogout}
                role="menuitem"
              >
                <LogOut size={16} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
