import React, { useEffect, useRef, useState } from 'react';
import {
  fetchInventoryApi,
  updateInventorySettingsApi,
  adjustInventoryApi,
  fetchInventoryMovementsApi,
  fetchDeadStockApi,
  downloadAdminExport,
} from '../services/api';
import StatCard from '../components/StatCard';
import { toast } from '../lib/toast';
import { formatInr } from '../data/catalog';
import { Download, Package, AlertTriangle, Boxes, TrendingDown, ChevronDown, Check } from 'lucide-react';
import '../styles/pages/Inventory.css';

const ACTION_OPTIONS = [
  { value: 'stock_in', label: 'Stock in' },
  { value: 'stock_out', label: 'Stock out' },
  { value: 'adjustment', label: 'Set absolute stock' },
];

const Inventory = () => {
  const [data, setData] = useState(null);
  const [movements, setMovements] = useState([]);
  const [deadStock, setDeadStock] = useState(null);
  const [loading, setLoading] = useState(true);
  const [threshold, setThreshold] = useState(5);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [deadDays, setDeadDays] = useState(90);

  const [adjust, setAdjust] = useState({
    productId: '',
    action: 'stock_in',
    quantity: '',
    reason: '',
  });
  const [adjusting, setAdjusting] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const productDropdownRef = useRef(null);
  const actionDropdownRef = useRef(null);

  useEffect(() => {
    if (!openDropdown) return undefined;
    const onPointerDown = (e) => {
      if (
        openDropdown === 'product' &&
        productDropdownRef.current &&
        !productDropdownRef.current.contains(e.target)
      ) {
        setOpenDropdown(null);
      }
      if (
        openDropdown === 'action' &&
        actionDropdownRef.current &&
        !actionDropdownRef.current.contains(e.target)
      ) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openDropdown]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [invRes, movRes, deadRes] = await Promise.all([
        fetchInventoryApi(),
        fetchInventoryMovementsApi({ limit: 80 }),
        fetchDeadStockApi(deadDays),
      ]);
      setData(invRes.data);
      setThreshold(invRes.data?.settings?.lowStockThreshold ?? 5);
      setMovements(movRes.data || []);
      setDeadStock(deadRes.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load inventory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [deadDays]);

  const saveThreshold = async () => {
    try {
      setSavingThreshold(true);
      await updateInventorySettingsApi({ lowStockThreshold: Number(threshold) });
      toast.success('Low-stock threshold updated');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save threshold');
    } finally {
      setSavingThreshold(false);
    }
  };

  const submitAdjust = async (e) => {
    e.preventDefault();
    if (!adjust.productId) {
      toast.error('Select a product');
      return;
    }
    try {
      setAdjusting(true);
      await adjustInventoryApi({
        productId: adjust.productId,
        action: adjust.action,
        quantity: Number(adjust.quantity),
        reason: adjust.reason,
      });
      toast.success('Stock updated');
      setAdjust((prev) => ({ ...prev, quantity: '', reason: '' }));
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Stock adjustment failed');
    } finally {
      setAdjusting(false);
    }
  };

  const exportCsv = async (type) => {
    try {
      await downloadAdminExport(type);
      toast.success('Export downloaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Export failed');
    }
  };

  const summary = data?.summary || {};

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory &amp; Stock</h1>
          <p className="page-subtitle">
            Thresholds, stock in/out, movements, dead stock, and CSV exports
          </p>
        </div>
        <div className="inventory-export-row">
          <button type="button" className="btn btn-secondary" onClick={() => exportCsv('inventory')}>
            <Download size={16} /> Export inventory
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => exportCsv('low-stock')}>
            <Download size={16} /> Low stock CSV
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => exportCsv('movements')}>
            <Download size={16} /> Movements CSV
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard title="Active products" value={summary.activeProducts || 0} icon={Package} />
        <StatCard title="Total units on hand" value={summary.totalUnits || 0} icon={Boxes} />
        <StatCard title="Low stock" value={summary.lowStockCount || 0} icon={AlertTriangle} />
        <StatCard title="Out of stock" value={summary.outOfStockCount || 0} icon={TrendingDown} />
      </div>

      <div className="card-table-wrapper inventory-threshold-card">
        <div className="inventory-threshold-head">
          <div>
            <h3 className="inventory-section-title" style={{ marginBottom: '0.2rem' }}>
              Low-stock threshold
            </h3>
            <p className="inventory-section-sub">
              Flag items as low stock when available units drop at or below this level
            </p>
          </div>
          <div className="inventory-preset-threshold">
            <label htmlFor="inv-threshold" className="inventory-inline-label">
              Alert when stock &le;
            </label>
            <div className="inventory-num-wrap">
              <input
                id="inv-threshold"
                type="number"
                min={0}
                step={1}
                className="inventory-num-input"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
              <span className="inventory-num-unit">pcs</span>
            </div>
            <button
              type="button"
              className="btn btn-primary inventory-save-btn"
              disabled={savingThreshold}
              onClick={saveThreshold}
            >
              {savingThreshold ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      <div className="card-table-wrapper" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
        <h3 className="inventory-section-title">Stock in / out / adjustment</h3>
        <form className="inventory-adjust-form" onSubmit={submitAdjust}>
          <div className="form-group">
            <label htmlFor="adj-product">Product</label>
            <div className="inventory-select" ref={productDropdownRef}>
              <button
                id="adj-product"
                type="button"
                className={`inventory-select__trigger${openDropdown === 'product' ? ' is-open' : ''}${!adjust.productId ? ' is-placeholder' : ''}`}
                aria-haspopup="listbox"
                aria-expanded={openDropdown === 'product'}
                onClick={() => setOpenDropdown((cur) => (cur === 'product' ? null : 'product'))}
              >
                <span className="inventory-select__text">
                  {(() => {
                    const selected = (data?.products || []).find((p) => p._id === adjust.productId);
                    return selected
                      ? `${selected.name} (${selected.sku || selected._id}) — ${selected.stock} pcs`
                      : 'Select product…';
                  })()}
                </span>
                <ChevronDown size={16} className="inventory-select__chevron" />
              </button>
              {openDropdown === 'product' && (
                <div className="inventory-select__menu" role="listbox" aria-label="Select product">
                  <button
                    type="button"
                    role="option"
                    aria-selected={!adjust.productId}
                    className={`inventory-select__option${!adjust.productId ? ' is-selected' : ''}`}
                    onClick={() => {
                      setAdjust((p) => ({ ...p, productId: '' }));
                      setOpenDropdown(null);
                    }}
                  >
                    <span>Select product…</span>
                    {!adjust.productId && <Check size={15} />}
                  </button>
                  {(data?.products || []).map((p) => {
                    const isSelected = adjust.productId === p._id;
                    return (
                      <button
                        key={p._id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`inventory-select__option${isSelected ? ' is-selected' : ''}`}
                        onClick={() => {
                          setAdjust((prev) => ({ ...prev, productId: p._id }));
                          setOpenDropdown(null);
                        }}
                      >
                        <span className="inventory-select__option-label">
                          {p.name} ({p.sku || p._id}) — {p.stock} pcs
                        </span>
                        {isSelected && <Check size={15} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adj-action">Action</label>
              <div className="inventory-select" ref={actionDropdownRef}>
                <button
                  id="adj-action"
                  type="button"
                  className={`inventory-select__trigger${openDropdown === 'action' ? ' is-open' : ''}`}
                  aria-haspopup="listbox"
                  aria-expanded={openDropdown === 'action'}
                  onClick={() => setOpenDropdown((cur) => (cur === 'action' ? null : 'action'))}
                >
                  <span className="inventory-select__text">
                    {ACTION_OPTIONS.find((opt) => opt.value === adjust.action)?.label || 'Stock in'}
                  </span>
                  <ChevronDown size={16} className="inventory-select__chevron" />
                </button>
                {openDropdown === 'action' && (
                  <div className="inventory-select__menu" role="listbox" aria-label="Select action">
                    {ACTION_OPTIONS.map((opt) => {
                      const isSelected = adjust.action === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`inventory-select__option${isSelected ? ' is-selected' : ''}`}
                          onClick={() => {
                            setAdjust((p) => ({ ...p, action: opt.value }));
                            setOpenDropdown(null);
                          }}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <Check size={15} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="adj-qty">Quantity</label>
              <input
                id="adj-qty"
                type="number"
                min={0}
                className="form-control"
                required
                value={adjust.quantity}
                onChange={(e) => setAdjust((p) => ({ ...p, quantity: e.target.value }))}
              />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="adj-reason">Reason (optional)</label>
            <input
              id="adj-reason"
              type="text"
              className="form-control"
              value={adjust.reason}
              onChange={(e) => setAdjust((p) => ({ ...p, reason: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={adjusting}>
            {adjusting ? 'Updating…' : 'Apply adjustment'}
          </button>
        </form>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap" style={{ marginBottom: '1.25rem' }}>
        <div className="table-header-bar">
          <h3 className="inventory-section-title">Low &amp; out of stock</h3>
        </div>
        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Stock</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem' }}>
                    Loading…
                  </td>
                </tr>
              ) : [...(data?.lowStock || []), ...(data?.outOfStock || [])].length ? (
                [...(data?.lowStock || []), ...(data?.outOfStock || [])].map((p) => (
                  <tr key={p._id}>
                    <td data-label="Item" data-span="full" style={{ fontWeight: 700 }}>
                      {p.name}
                    </td>
                    <td data-label="SKU">{p.sku || '—'}</td>
                    <td data-label="Stock">{p.stock} pcs</td>
                    <td data-label="Status">
                      <span
                        className={`badge badge-${Number(p.stock) <= 0 ? 'cancelled' : 'pending'}`}
                      >
                        {Number(p.stock) <= 0 ? 'Out' : 'Low'}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem' }}>
                    No low or out-of-stock items.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-table-wrapper admin-mobile-table-wrap" style={{ marginBottom: '1.25rem' }}>
        <div className="table-header-bar">
          <h3 className="inventory-section-title">Recent stock movements</h3>
        </div>
        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Product</th>
                <th>Type</th>
                <th>Δ Qty</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {movements.length ? (
                movements.map((m) => (
                  <tr key={m._id}>
                    <td data-label="When" className="orders-table__datetime">
                      {m.createdAt ? new Date(m.createdAt).toLocaleString('en-IN') : '—'}
                    </td>
                    <td data-label="Product" data-span="full">
                      {m.productName}
                      {m.sku ? ` · ${m.sku}` : ''}
                    </td>
                    <td data-label="Type">{m.type}</td>
                    <td data-label="Δ">{m.quantity}</td>
                    <td data-label="After">{m.stockAfter}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }}>
                    No movements yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-table-wrapper inventory-dead-stock admin-mobile-table-wrap">
        <div className="table-header-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <h3 className="inventory-section-title" style={{ margin: 0, flex: 1 }}>
            Dead stock (no paid sales in period)
          </h3>
          <div className="inventory-days-control">
            <label htmlFor="inv-dead-days" className="inventory-inline-label">
              Lookback
            </label>
            <div className="inventory-num-wrap">
              <input
                id="inv-dead-days"
                type="number"
                min={30}
                max={365}
                className="inventory-num-input"
                value={deadDays}
                onChange={(e) => setDeadDays(Number(e.target.value) || 90)}
              />
              <span className="inventory-num-unit">days</span>
            </div>
          </div>
        </div>
        <p style={{ padding: '0 1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {deadStock?.basis || ''} · {deadStock?.count ?? 0} items
        </p>
        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Stock</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              {(deadStock?.products || []).length ? (
                deadStock.products.map((p) => (
                  <tr key={p._id}>
                    <td data-label="Item" data-span="full" style={{ fontWeight: 700 }}>
                      {p.name}
                    </td>
                    <td data-label="SKU">{p.sku || '—'}</td>
                    <td data-label="Stock">{p.stock}</td>
                    <td data-label="Price">{formatInr(p.price)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem' }}>
                    {loading ? 'Loading…' : 'No dead-stock rows for this period.'}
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

export default Inventory;