import React, { useEffect, useRef, useState } from 'react';
import { fetchAdminPaymentsApi, reconcileAdminPaymentApi } from '../services/api';
import { toast } from '../lib/toast';
import { formatInr } from '../data/catalog';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { formatOrderDateTime } from '../lib/orderInvoicePdf';

const PAYMENT_FILTERS = ['All', 'Pending', 'Failed', 'Paid'];

const Payments = () => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [reconcilingId, setReconcilingId] = useState('');
  const [payload, setPayload] = useState({
    orders: [],
    summary: {},
    paymentMethodsObserved: [],
    refundPolicy: '',
    settlementNote: '',
  });

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminPaymentsApi(statusFilter);
      setPayload(res.data || {});
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => {
      if (!menuRef.current?.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const reconcile = async (orderId) => {
    try {
      setReconcilingId(orderId);
      const res = await reconcileAdminPaymentApi(orderId);
      const msg =
        res.data?.message ||
        (res.data?.reconciled ? 'Payment reconciled as Paid' : 'No change from Cashfree');
      toast.success(msg);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Reconcile failed');
    } finally {
      setReconcilingId('');
    }
  };

  const summary = payload.summary || {};

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Payment reconciliation</h1>
          <p className="page-subtitle">
            Cashfree orders — refresh pending payments against the gateway
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="status-dropdown" ref={menuRef}>
          <button
            type="button"
            className={`status-dropdown__trigger${menuOpen ? ' is-open' : ''}`}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span>{statusFilter === 'All' ? 'All statuses' : statusFilter}</span>
            <ChevronDown size={15} aria-hidden />
          </button>
          {menuOpen && (
            <ul className="status-dropdown__menu" role="listbox">
              {PAYMENT_FILTERS.map((s) => (
                <li key={s} role="option">
                  <button
                    type="button"
                    className={`status-dropdown__option${statusFilter === s ? ' is-active' : ''}`}
                    onClick={() => {
                      setStatusFilter(s);
                      setMenuOpen(false);
                    }}
                  >
                    {s === 'All' ? 'All statuses' : s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: '1rem' }}>
        <div className="card-table-wrapper" style={{ padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Listed</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.total ?? 0}</div>
        </div>
        <div className="card-table-wrapper" style={{ padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Pending</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.pending ?? 0}</div>
        </div>
        <div className="card-table-wrapper" style={{ padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Failed</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.failed ?? 0}</div>
        </div>
        <div className="card-table-wrapper" style={{ padding: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Paid</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{summary.paid ?? 0}</div>
        </div>
      </div>

      {(payload.refundPolicy || payload.settlementNote) && (
        <div
          className="card-table-wrapper"
          style={{ marginBottom: '1rem', padding: '1rem', fontSize: '0.82rem', lineHeight: 1.5 }}
        >
          {payload.refundPolicy && <p style={{ margin: '0 0 0.5rem' }}>{payload.refundPolicy}</p>}
          {payload.settlementNote && (
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{payload.settlementNote}</p>
          )}
        </div>
      )}

      {payload.paymentMethodsObserved?.length > 0 && (
        <div className="card-table-wrapper admin-mobile-table-wrap" style={{ marginBottom: '1rem' }}>
          <div className="table-header-bar">
            <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>Payment methods (this list)</h3>
          </div>
          <div className="table-container">
            <table className="custom-table admin-mobile-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Orders</th>
                </tr>
              </thead>
              <tbody>
                {payload.paymentMethodsObserved.map((row) => (
                  <tr key={row.method}>
                    <td data-label="Method">{row.method}</td>
                    <td data-label="Orders">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Order status</th>
                <th>Date</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payload.orders?.length ? (
                payload.orders.map((order) => (
                  <tr key={order._id || order.orderId}>
                    <td data-label="Order" data-span="full" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {order.orderId}
                    </td>
                    <td data-label="Customer">
                      <div style={{ fontWeight: 600 }}>{order.customerName}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {order.customerEmail}
                      </div>
                    </td>
                    <td data-label="Amount">{formatInr(order.totalAmount)}</td>
                    <td data-label="Payment">
                      <span className={`badge badge-${order.paymentStatus?.toLowerCase()}`}>
                        {order.paymentStatus}
                      </span>
                    </td>
                    <td data-label="Order status">{order.orderStatus}</td>
                    <td data-label="Date">{formatOrderDateTime(order.createdAt)}</td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      {(order.paymentStatus === 'Pending' || order.paymentStatus === 'Failed') && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={reconcilingId === order.orderId}
                          onClick={() => reconcile(order.orderId)}
                        >
                          <RefreshCw size={14} />{' '}
                          {reconcilingId === order.orderId ? 'Checking…' : 'Reconcile'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>
                    {loading ? 'Loading payments…' : 'No matching payments.'}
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

export default Payments;