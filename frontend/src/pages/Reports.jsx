import React, { useState, useEffect, useRef } from 'react';
import { fetchReports, fetchProducts } from '../services/api';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import { Calendar, Filter, Download, FileText, IndianRupee, ShoppingBag, Gem, TrendingUp, ChevronDown } from 'lucide-react';
import StatCard from '../components/StatCard';
import { formatInr } from '../data/catalog';
import { downloadSalesReportPdf } from '../lib/reportExportPdf';
import { toast } from '../lib/toast';
import '../styles/pages/Reports.css';

const Reports = () => {
  const todayStr = new Date().toISOString().split('T')[0];
  const thirtyDaysAgoStr = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(thirtyDaysAgoStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [selectedProduct, setSelectedProduct] = useState('All');
  const [productsList, setProductsList] = useState([]);
  const [pieceMenuOpen, setPieceMenuOpen] = useState(false);
  const pieceMenuRef = useRef(null);

  const [reportData, setReportData] = useState({
    summary: {
      totalRevenue: 0,
      totalOrders: 0,
      totalUnitsSold: 0,
      avgOrderValue: 0,
      failedPaymentCount: 0,
      pendingPaymentCount: 0,
      cancelledOrderCount: 0,
      refundAmount: 0,
    },
    salesTrend: [],
    topProducts: [],
    paymentMethods: [],
  });

  const [loading, setLoading] = useState(true);
  const selectedPieceLabel =
    selectedProduct === 'All' ? 'All Antique Pieces' : selectedProduct;

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const res = await fetchProducts();
        setProductsList(res.data);
      } catch (err) {
        console.error('Error loading products list for reports filter:', err);
      }
    };
    loadProducts();
  }, []);

  useEffect(() => {
    if (!pieceMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (!pieceMenuRef.current?.contains(e.target)) setPieceMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setPieceMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pieceMenuOpen]);

  const toInputDate = (d) => d.toISOString().split('T')[0];

  const applyPreset = (presetKey) => {
    const now = new Date();
    const end = toInputDate(now);
    if (presetKey === 'today') {
      setStartDate(end);
      setEndDate(end);
      return;
    }
    if (presetKey === 'week') {
      setStartDate(toInputDate(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000)));
      setEndDate(end);
      return;
    }
    if (presetKey === 'month') {
      setStartDate(toInputDate(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(end);
      return;
    }
    if (presetKey === 'year') {
      setStartDate(toInputDate(new Date(now.getFullYear(), 0, 1)));
      setEndDate(end);
    }
  };

  const loadReport = async () => {
    try {
      setLoading(true);
      const productParam = selectedProduct === 'All' ? '' : selectedProduct;
      const res = await fetchReports(startDate, endDate, productParam);
      setReportData(res.data);
    } catch (err) {
      console.error('Error loading analytics report:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [startDate, endDate, selectedProduct]);

  const hasReportRows = (reportData.topProducts || []).length > 0;

  const handleExportCSV = () => {
    if (!hasReportRows) {
      toast.error('No filtered sales data to export. Adjust date or piece filter.');
      return;
    }

    const pieceLabel = selectedProduct === 'All' ? 'All Antique Pieces' : selectedProduct;
    const lines = [
      'Nandys Aura — Sales Report',
      `Date Range,${startDate},${endDate}`,
      `Antique Piece Filter,${pieceLabel}`,
      `Period Revenue,${reportData.summary?.totalRevenue || 0}`,
      `Orders Placed,${reportData.summary?.totalOrders || 0}`,
      `Units Sold,${reportData.summary?.totalUnitsSold || 0}`,
      `Avg Order Value,${reportData.summary?.avgOrderValue || 0}`,
      '',
      'Antique Piece,Revenue (₹),Units Sold,Orders',
    ];

    (reportData.topProducts || []).forEach((p) => {
      const safeName = String(p.name || '').replace(/"/g, '""');
      lines.push(`"${safeName}",${p.revenue},${p.units},${p.orders}`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Aura_Sales_Report_${startDate}_to_${endDate}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success('CSV report downloaded');
  };

  /**
   * Excel-compatible export without npm packages: SpreadsheetML XML saved as .xls
   * (Microsoft Excel opens it natively — same rows as CSV breakdown).
   */
  const handleExportXLS = () => {
    if (!hasReportRows) {
      toast.error('No filtered sales data to export. Adjust date or piece filter.');
      return;
    }
    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const summary = reportData.summary || {};
    const rows = [
      ['Nandys Aura — Sales Report'],
      ['Date range', `${startDate} to ${endDate}`],
      ['Period revenue', summary.totalRevenue],
      ['Orders (paid)', summary.totalOrders],
      ['Failed payments', summary.failedPaymentCount],
      ['Pending payments', summary.pendingPaymentCount],
      ['Cancelled orders', summary.cancelledOrderCount],
      ['Refund amount', summary.refundAmount],
      [],
      ['Antique piece', 'Revenue', 'Units', 'Orders'],
      ...(reportData.topProducts || []).map((p) => [p.name, p.revenue, p.units, p.orders]),
    ];

    const cell = (value) => `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`;
    const rowXml = rows
      .map((cols) => `<Row>${cols.map((c) => cell(c)).join('')}</Row>`)
      .join('');

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Sales"><Table>${rowXml}</Table></Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Aura_Sales_Report_${startDate}_to_${endDate}.xls`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success('Excel (.xls) report downloaded');
  };

  const handleExportPDF = async () => {
    if (!hasReportRows && !(reportData.salesTrend || []).length) {
      toast.error('No filtered sales data to export. Adjust date or piece filter.');
      return;
    }
    try {
      await downloadSalesReportPdf({
        startDate,
        endDate,
        productFilter: selectedProduct,
        summary: reportData.summary,
        salesTrend: reportData.salesTrend,
        topProducts: reportData.topProducts,
      });
      toast.success('PDF report downloaded');
    } catch (err) {
      toast.error(err.message || 'Could not export PDF report.');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales & Revenue Analytics</h1>
          <p className="page-subtitle">
            Filter by date range and antique piece, then download CSV or PDF with charts
          </p>
        </div>
        <div className="reports-export-actions">
          <button type="button" className="btn btn-secondary" onClick={handleExportCSV}>
            <Download size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportXLS}>
            <Download size={16} /> Export Excel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExportPDF}>
            <FileText size={16} /> Export PDF
          </button>
        </div>
      </div>

      {/* Date Range & Product Filter Bar */}
      <div className="filter-bar reports-filter-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Calendar size={18} style={{ color: 'var(--primary-gold)' }} />
          <span style={{ fontSize: '0.85rem', fontWeight: '700' }}>Date Range:</span>
        </div>

        <div className="date-picker-group">
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div className="date-picker-group">
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>To:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <div className="reports-preset-group" role="group" aria-label="Quick date range">
          {[
            { key: 'today', label: 'Today' },
            { key: 'week', label: 'Week' },
            { key: 'month', label: 'Month' },
            { key: 'year', label: 'Year' },
          ].map((p) => (
            <button
              key={p.key}
              type="button"
              className="btn btn-secondary reports-preset-btn"
              onClick={() => applyPreset(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="reports-piece-filter">
          <Filter size={18} style={{ color: 'var(--primary-gold)' }} />
          <span style={{ fontSize: '0.85rem', fontWeight: '700' }}>Antique Piece Filter:</span>
          <div className="reports-piece-dropdown" ref={pieceMenuRef}>
            <button
              type="button"
              className={`reports-piece-dropdown__trigger${pieceMenuOpen ? ' is-open' : ''}`}
              onClick={() => setPieceMenuOpen((open) => !open)}
              aria-haspopup="listbox"
              aria-expanded={pieceMenuOpen}
            >
              <span>{selectedPieceLabel}</span>
              <ChevronDown size={16} aria-hidden />
            </button>
            {pieceMenuOpen && (
              <ul className="reports-piece-dropdown__menu" role="listbox">
                <li role="option" aria-selected={selectedProduct === 'All'}>
                  <button
                    type="button"
                    className={`reports-piece-dropdown__option${selectedProduct === 'All' ? ' is-active' : ''}`}
                    onClick={() => {
                      setSelectedProduct('All');
                      setPieceMenuOpen(false);
                    }}
                  >
                    All Antique Pieces
                  </button>
                </li>
                {productsList.map((p) => (
                  <li key={p._id || p.name} role="option" aria-selected={selectedProduct === p.name}>
                    <button
                      type="button"
                      className={`reports-piece-dropdown__option${selectedProduct === p.name ? ' is-active' : ''}`}
                      onClick={() => {
                        setSelectedProduct(p.name);
                        setPieceMenuOpen(false);
                      }}
                    >
                      {p.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="stats-grid">
        <StatCard
          title="Period Revenue"
          value={formatInr(reportData.summary?.totalRevenue)}
          icon={IndianRupee}
        />
        <StatCard
          title="Orders Placed"
          value={reportData.summary?.totalOrders || 0}
          icon={ShoppingBag}
        />
        <StatCard
          title="Units Sold"
          value={reportData.summary?.totalUnitsSold || 0}
          icon={Gem}
        />
        <StatCard
          title="Avg Order Value"
          value={formatInr(reportData.summary?.avgOrderValue)}
          icon={TrendingUp}
        />
      </div>

      <div className="stats-grid">
        <StatCard
          title="Failed payments"
          value={reportData.summary?.failedPaymentCount || 0}
          icon={ShoppingBag}
        />
        <StatCard
          title="Pending payments"
          value={reportData.summary?.pendingPaymentCount || 0}
          icon={ShoppingBag}
        />
        <StatCard
          title="Cancelled orders"
          value={reportData.summary?.cancelledOrderCount || 0}
          icon={ShoppingBag}
        />
        <StatCard
          title="Refunds (₹)"
          value={formatInr(reportData.summary?.refundAmount)}
          icon={IndianRupee}
        />
      </div>

      {reportData.paymentMethods?.length > 0 && (
        <div className="card-table-wrapper admin-mobile-table-wrap" style={{ marginBottom: '1.5rem' }}>
          <div className="table-header-bar">
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Payment methods (paid orders)</h3>
          </div>
          <div className="table-container">
            <table className="custom-table admin-mobile-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Orders</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {reportData.paymentMethods.map((row) => (
                  <tr key={row.method}>
                    <td data-label="Method">{row.method}</td>
                    <td data-label="Orders">{row.count}</td>
                    <td data-label="Revenue">{formatInr(row.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Chart Section */}
      <div className="reports-charts-grid">
        <div className="card-table-wrapper reports-chart-card">
          <h3 className="reports-chart-title">
            Revenue Trend ({startDate} to {endDate})
          </h3>
          <div className="reports-chart-canvas">
            {reportData.salesTrend && reportData.salesTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={reportData.salesTrend}>
                  <defs>
                    <linearGradient id="colorRevGold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d4af37" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#d4af37" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a253c" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#13111c', borderColor: '#2a253c', color: '#fff' }}
                    formatter={(value) => [formatInr(value), 'Revenue']}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#d4af37" fillOpacity={1} fill="url(#colorRevGold)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="reports-chart-empty">
                No sales data recorded for the selected date range.
              </div>
            )}
          </div>
        </div>

        {/* Top Product Bar Chart */}
        <div className="card-table-wrapper reports-chart-card">
          <h3 className="reports-chart-title">Top Pieces Sales</h3>
          <div className="reports-chart-canvas">
            {reportData.topProducts && reportData.topProducts.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reportData.topProducts.slice(0, 5)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a253c" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tick={false} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#13111c', borderColor: '#2a253c', color: '#fff' }}
                    formatter={(value) => [formatInr(value), 'Revenue']}
                  />
                  <Bar dataKey="revenue" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="reports-chart-empty">
                No item data available.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Breakdown Data Table */}
      <div className="card-table-wrapper admin-mobile-table-wrap">
        <div className="table-header-bar">
          <h3 style={{ fontSize: '1.1rem', fontWeight: '800' }}>Antique Sales Performance Breakdown</h3>
        </div>
        <div className="table-container">
          <table className="custom-table admin-mobile-table">
            <thead>
              <tr>
                <th>Antique Item</th>
                <th>Revenue Generated</th>
                <th>Units Sold</th>
                <th>Total Orders</th>
              </tr>
            </thead>
            <tbody>
              {reportData.topProducts && reportData.topProducts.length > 0 ? (
                reportData.topProducts.map((prod, idx) => (
                  <tr key={idx}>
                    <td data-label="Item" data-span="full" style={{ fontWeight: '700' }}>{prod.name}</td>
                    <td data-label="Revenue" style={{ fontWeight: '800', color: 'var(--primary-gold)' }}>
                      {formatInr(prod.revenue)}
                    </td>
                    <td data-label="Units">{prod.units} pcs</td>
                    <td data-label="Orders">{prod.orders} orders</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }}>
                    No breakdown data found for this selection.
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

export default Reports;
