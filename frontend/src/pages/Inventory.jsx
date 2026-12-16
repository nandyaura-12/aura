import React, { useEffect, useState } from 'react';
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
import { Download, Package, AlertTriangle, Boxes, TrendingDown } from 'lucide-react';
import '../styles/pages/Inventory.css';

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

      <div className="card-table-wrapper" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
        <h3 className="inventory-section-title">Low-stock threshold</h3>
        <div className="inventory-preset-threshold">
          <label htmlFor="inv-threshold">Alert when stock ≤</label>
          <input
            id="inv-threshold"
            type="number"
            min={0}
            step={1}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={savingThreshold}
            onClick={saveThreshold}
          >
            {savingThreshold ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <div className="card-table-wrapper" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
        <h3 className="inventory-section-title">Stock in / out / adjustment</h3>
        <form className="inventory-adjust-form" onSubmit={submitAdjust}>
          <div className="form-group">
            <label htmlFor="adj-product">Product</label>
            <select
              id="adj-product"
              className="form-control"
              value={adjust.productId}
              onChange={(e) => setAdjust((p) => ({ ...p, productId: e.target.value }))}
              required
            >
              <option value="">Select product…</option>
              {(data?.products || []).map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.sku || p._id}) — {p.stock} pcs
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adj-action">Action</label>
              <select
                id="adj-action"
                className="form-control"
                value={adjust.action}
                onChange={(e) => setAdjust((p) => ({ ...p, action: e.target.value }))}
              >
                <option value="stock_in">Stock in</option>
                <option value="stock_out">Stock out</option>
                <option value="adjustment">Set absolute stock</option>
              </select>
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
          <label style={{ fontSize: '0.8rem' }}>
            Days{' '}
            <input
              type="number"
              min={30}
              max={365}
              value={deadDays}
              onChange={(e) => setDeadDays(Number(e.target.value) || 90)}
              style={{ width: '4rem', marginLeft: '0.35rem' }}
            />
          </label>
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