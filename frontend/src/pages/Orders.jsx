import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchOrders, updateOrderStatusApi } from '../services/api';
import Modal from '../components/Modal';
import { toast } from '../lib/toast';
import { Eye, Search, ChevronDown } from 'lucide-react';
import { formatInr } from '../data/catalog';
import '../styles/pages/Orders.css';

const STATUS_FILTERS = ['All', 'Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

const statusLabel = (status) => (status === 'All' ? 'All Statuses' : status);

const Orders = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [loading, setLoading] = useState(true);
  const statusMenuRef = useRef(null);

  useEffect(() => {
    setSearch(searchParams.get('q') || '');
  }, [searchParams]);

  const updateSearch = (value) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value.trim());
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  // Invoice Modal
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    if (!statusMenuOpen) return;
    const onPointerDown = (e) => {
      if (!statusMenuRef.current?.contains(e.target)) setStatusMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setStatusMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [statusMenuOpen]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const res = await fetchOrders(statusFilter, search);
      setOrders(res.data);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter, search]);

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      await updateOrderStatusApi(orderId, { orderStatus: newStatus });
      toast.success(`Order status updated to ${newStatus}`);
      loadOrders();
    } catch (err) {
      toast.error('Error updating order status: ' + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Antique Orders</h1>
          <p className="page-subtitle">Track antique piece orders, update delivery statuses, and inspect purchase invoices</p>
        </div>
      </div>

      <div className="filter-bar orders-filter-bar">
        <div className="search-box search-box--grow">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search order or customer…"
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
          />
        </div>

        <div className="status-dropdown" ref={statusMenuRef}>
          <button
            type="button"
            className={`status-dropdown__trigger${statusMenuOpen ? ' is-open' : ''}`}
            aria-haspopup="listbox"
            aria-expanded={statusMenuOpen}
            onClick={() => setStatusMenuOpen((open) => !open)}
          >
            <span>{statusLabel(statusFilter)}</span>
            <ChevronDown size={15} aria-hidden />
          </button>
          {statusMenuOpen && (
            <ul className="status-dropdown__menu" role="listbox" aria-label="Filter by status">
              {STATUS_FILTERS.map((status) => (
                <li key={status} role="option" aria-selected={statusFilter === status}>
                  <button
                    type="button"
                    className={`status-dropdown__option${statusFilter === status ? ' is-active' : ''}`}
                    onClick={() => {
                      setStatusFilter(status);
                      setStatusMenuOpen(false);
                    }}
                  >
                    {statusLabel(status)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-container">
          <table className="custom-table admin-mobile-table orders-table">
            <colgroup>
              <col className="col-order-id" />
              <col className="col-customer" />
              <col className="col-payment" />
              <col className="col-status" />
              <col className="col-total" />
              <col className="col-date" />
              <col className="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Payment Status</th>
                <th>Order Status</th>
                <th>Total</th>
                <th>Date</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.length > 0 ? (
                orders.map((order) => (
                  <tr key={order._id || order.orderId}>
                    <td data-label="Order ID" data-span="full" style={{ fontFamily: 'var(--font-mono)', fontWeight: '700' }}>
                      {order.orderId}
                    </td>
                    <td data-label="Customer" data-span="full">
                      <div style={{ fontWeight: '600' }}>{order.customerName}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{order.customerEmail}</div>
                    </td>
                    <td data-label="Payment">
                      <span className={`badge badge-${order.paymentStatus?.toLowerCase()}`}>
                        {order.paymentStatus}
                      </span>
                    </td>
                    <td data-label="Status">
                      <label className="status-select-wrap">
                        <select
                          className="status-select"
                          value={order.orderStatus}
                          onChange={(e) => handleStatusChange(order._id, e.target.value)}
                          aria-label={`Status for ${order.orderId}`}
                        >
                          {ORDER_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} aria-hidden />
                      </label>
                    </td>
                    <td data-label="Total" style={{ fontWeight: '700' }}>{formatInr(order.totalAmount)}</td>
                    <td data-label="Date" style={{ color: 'var(--text-muted)' }}>
                      {new Date(order.createdAt || Date.now()).toLocaleDateString()}
                    </td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      <button className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={() => setSelectedOrder(order)}>
                        <Eye size={14} /> View Invoice
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>
                    {loading ? 'Loading orders...' : 'No orders found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Details Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Order Details - ${selectedOrder?.orderId}`}
      >
        {selectedOrder && (
          <div className="order-invoice">
            <div className="order-invoice__meta">
              <div>
                <div className="order-invoice__label">Customer</div>
                <div className="order-invoice__name">{selectedOrder.customerName}</div>
                <div className="order-invoice__muted">{selectedOrder.customerPhone}</div>
              </div>
              <div>
                <div className="order-invoice__label">Shipping Address</div>
                <div className="order-invoice__muted">{selectedOrder.shippingAddress}</div>
              </div>
            </div>

            <h4 className="order-invoice__section-title">Line Items</h4>
            <div className="order-invoice__items">
              {selectedOrder.items?.map((item, idx) => (
                <div key={idx} className="order-invoice__row">
                  <div className="order-invoice__item">
                    <div className="order-invoice__item-name">{item.productName}</div>
                    <div className="order-invoice__muted">
                      Qty: {item.quantity} × {formatInr(item.price)}
                    </div>
                  </div>
                  <div className="order-invoice__item-total">
                    {formatInr(item.quantity * item.price)}
                  </div>
                </div>
              ))}
            </div>

            {(selectedOrder.shippingAmount > 0 || selectedOrder.destinationPincode) && (
              <div className="order-invoice__total order-invoice__total--sub">
                <span>
                  Delivery
                  {selectedOrder.destinationPincode
                    ? ` · PIN ${selectedOrder.destinationPincode}`
                    : ''}
                  {selectedOrder.shippingDistanceKm != null
                    ? ` · ~${selectedOrder.shippingDistanceKm} km`
                    : ''}
                </span>
                <span>
                  {selectedOrder.shippingAmount > 0
                    ? formatInr(selectedOrder.shippingAmount)
                    : 'Free'}
                </span>
              </div>
            )}

            <div className="order-invoice__total">
              <span>Total Amount</span>
              <span>{formatInr(selectedOrder.totalAmount)}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Orders;
