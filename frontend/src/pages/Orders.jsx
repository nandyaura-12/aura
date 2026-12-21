import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchOrders, updateOrderStatusApi, notifyAdminNotificationsChanged } from '../services/api';
import Modal from '../components/Modal';
import { toast } from '../lib/toast';
import { Eye, Search, ChevronDown, Download } from 'lucide-react';
import { formatInr } from '../data/catalog';
import { downloadOrderInvoicePdf, formatOrderDateTime } from '../lib/orderInvoicePdf';
import '../styles/pages/Orders.css';

const STATUS_FILTERS = ['All', 'Pending', 'Processing', 'On Hold', 'Shipped', 'Delivered', 'Cancelled'];
const PAYMENT_FILTERS = ['All', 'Paid', 'Pending', 'Failed'];
const ORDER_STATUSES = ['Pending', 'Processing', 'On Hold', 'Shipped', 'Delivered', 'Cancelled'];

const statusLabel = (status) => (status === 'All' ? 'All Statuses' : status);

const Orders = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [paymentMenuOpen, setPaymentMenuOpen] = useState(false);
  const [rowStatusOpenId, setRowStatusOpenId] = useState(null);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [loading, setLoading] = useState(true);
  const statusMenuRef = useRef(null);
  const paymentMenuRef = useRef(null);
  const rowStatusRef = useRef(null);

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

  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    if (!statusMenuOpen && !paymentMenuOpen && !rowStatusOpenId) return undefined;
    const onPointerDown = (e) => {
      if (statusMenuOpen && !statusMenuRef.current?.contains(e.target)) {
        setStatusMenuOpen(false);
      }
      if (paymentMenuOpen && !paymentMenuRef.current?.contains(e.target)) {
        setPaymentMenuOpen(false);
      }
      if (rowStatusOpenId && !rowStatusRef.current?.contains(e.target)) {
        setRowStatusOpenId(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setStatusMenuOpen(false);
        setPaymentMenuOpen(false);
        setRowStatusOpenId(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [statusMenuOpen, paymentMenuOpen, rowStatusOpenId]);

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
      setRowStatusOpenId(null);
      await updateOrderStatusApi(orderId, { orderStatus: newStatus });
      toast.success(`Order status updated to ${newStatus}`);
      if (newStatus === 'Delivered') {
        notifyAdminNotificationsChanged();
      }
      loadOrders();
    } catch (err) {
      toast.error('Error updating order status: ' + (err.response?.data?.message || err.message));
    }
  };

  const visibleOrders =
    paymentFilter === 'All'
      ? orders
      : orders.filter((order) => order.paymentStatus === paymentFilter);

  const handleExportPdf = async (order) => {
    try {
      await downloadOrderInvoicePdf(order);
      toast.success(`Invoice ${order.orderId} downloaded`);
    } catch (err) {
      toast.error(err.message || 'Could not export invoice PDF.');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Antique Orders</h1>
          <p className="page-subtitle">
            Track antique piece orders, see when customers ordered, and export PDF invoices
          </p>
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

        <div className="status-dropdown" ref={paymentMenuRef}>
          <button
            type="button"
            className={`status-dropdown__trigger${paymentMenuOpen ? ' is-open' : ''}`}
            aria-haspopup="listbox"
            aria-expanded={paymentMenuOpen}
            onClick={() => setPaymentMenuOpen((open) => !open)}
          >
            <span>
              {paymentFilter === 'All' ? 'All payments' : `${paymentFilter} payment`}
            </span>
            <ChevronDown size={15} aria-hidden />
          </button>
          {paymentMenuOpen && (
            <ul className="status-dropdown__menu" role="listbox" aria-label="Filter by payment">
              {PAYMENT_FILTERS.map((status) => (
                <li key={status} role="option" aria-selected={paymentFilter === status}>
                  <button
                    type="button"
                    className={`status-dropdown__option${paymentFilter === status ? ' is-active' : ''}`}
                    onClick={() => {
                      setPaymentFilter(status);
                      setPaymentMenuOpen(false);
                    }}
                  >
                    {status === 'All' ? 'All payments' : status}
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
                <th>Ordered at</th>
                <th className="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.length > 0 ? (
                visibleOrders.map((order) => (
                  <tr key={order._id || order.orderId}>
                    <td
                      data-label="Order ID"
                      data-span="full"
                      style={{ fontFamily: 'var(--font-mono)', fontWeight: '700' }}
                    >
                      {order.orderId}
                    </td>
                    <td data-label="Customer" data-span="full">
                      <div style={{ fontWeight: '600' }}>{order.customerName}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {order.customerEmail}
                      </div>
                    </td>
                    <td data-label="Payment">
                      <span className={`badge badge-${order.paymentStatus?.toLowerCase()}`}>
                        {order.paymentStatus}
                      </span>
                    </td>
                    <td data-label="Status">
                      <div
                        className="status-dropdown status-dropdown--row"
                        ref={rowStatusOpenId === order._id ? rowStatusRef : null}
                      >
                        <button
                          type="button"
                          className={`status-dropdown__trigger${
                            rowStatusOpenId === order._id ? ' is-open' : ''
                          }`}
                          aria-haspopup="listbox"
                          aria-expanded={rowStatusOpenId === order._id}
                          aria-label={`Status for ${order.orderId}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setStatusMenuOpen(false);
                            setRowStatusOpenId((id) =>
                              id === order._id ? null : order._id
                            );
                          }}
                        >
                          <span>{order.orderStatus}</span>
                          <ChevronDown size={14} aria-hidden />
                        </button>
                        {rowStatusOpenId === order._id && (
                          <ul
                            className="status-dropdown__menu"
                            role="listbox"
                            aria-label={`Update status for ${order.orderId}`}
                          >
                            {ORDER_STATUSES.map((status) => (
                              <li
                                key={status}
                                role="option"
                                aria-selected={order.orderStatus === status}
                              >
                                <button
                                  type="button"
                                  className={`status-dropdown__option${
                                    order.orderStatus === status ? ' is-active' : ''
                                  }`}
                                  onClick={() => handleStatusChange(order._id, status)}
                                >
                                  {status}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </td>
                    <td data-label="Total" style={{ fontWeight: '700' }}>
                      {formatInr(order.totalAmount)}
                    </td>
                    <td data-label="Ordered at" className="orders-table__datetime">
                      <span className="orders-table__date-main">
                        {formatOrderDateTime(order.createdAt)}
                      </span>
                    </td>
                    <td className="td-actions mobile-actions" data-label="Actions">
                      <div className="orders-table__actions">
                        <button
                          type="button"
                          className="btn btn-secondary orders-table__action-btn"
                          onClick={() => setSelectedOrder(order)}
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary orders-table__action-btn"
                          onClick={() => handleExportPdf(order)}
                        >
                          <Download size={14} /> PDF
                        </button>
                      </div>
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

      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Order Details - ${selectedOrder?.orderId}`}
      >
        {selectedOrder && (
          <div className="order-invoice">
            <div className="order-invoice__toolbar">
              <div className="order-invoice__placed">
                <div className="order-invoice__label">Ordered at</div>
                <div className="order-invoice__name">
                  {formatOrderDateTime(selectedOrder.createdAt)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleExportPdf(selectedOrder)}
              >
                <Download size={15} /> Download PDF Invoice
              </button>
            </div>

            <div className="order-invoice__meta">
              <div>
                <div className="order-invoice__label">Customer</div>
                <div className="order-invoice__name">{selectedOrder.customerName}</div>
                <div className="order-invoice__muted">{selectedOrder.customerEmail}</div>
                <div className="order-invoice__muted">{selectedOrder.customerPhone}</div>
              </div>
              <div>
                <div className="order-invoice__label">Shipping Address</div>
                <div className="order-invoice__muted">{selectedOrder.shippingAddress}</div>
              </div>
            </div>

            <div className="order-invoice__meta order-invoice__meta--status">
              <div>
                <div className="order-invoice__label">Payment</div>
                <div className="order-invoice__muted">
                  {selectedOrder.paymentStatus} · {selectedOrder.paymentMethod || '—'}
                </div>
              </div>
              <div>
                <div className="order-invoice__label">Order status</div>
                <div className="order-invoice__muted">{selectedOrder.orderStatus}</div>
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
