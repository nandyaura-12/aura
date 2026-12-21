import { jsPDF } from 'jspdf';
import { drawPdfLeftBrandLogo } from './pdfBrandHeader';

const OLIVE = [61, 67, 30];
const OLIVE_SOFT = [122, 130, 88];
const GOLD = [212, 175, 55];
const INK = [40, 40, 35];
const MUTED = [120, 115, 100];
const LINE = [180, 175, 160];

const money = (amount) =>
  `Rs ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const truncate = (text, max) => {
  const value = String(text || '');
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
};

const toDateKey = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};

const formatShortDate = (dateKey) => {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey || '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const buildDailyTrend = (salesTrend = [], startDate, endDate) => {
  const byDate = new Map(
    (salesTrend || []).map((row) => [toDateKey(row.date), Number(row.revenue) || 0])
  );

  let start = startDate ? new Date(`${startDate}T12:00:00`) : null;
  let end = endDate ? new Date(`${endDate}T12:00:00`) : null;

  if (!start || Number.isNaN(start.getTime())) {
    const keys = [...byDate.keys()].sort();
    start = keys[0] ? new Date(`${keys[0]}T12:00:00`) : new Date();
  }
  if (!end || Number.isNaN(end.getTime())) {
    const keys = [...byDate.keys()].sort();
    end = keys[keys.length - 1] ? new Date(`${keys[keys.length - 1]}T12:00:00`) : new Date(start);
  }
  if (end < start) {
    const tmp = start;
    start = end;
    end = tmp;
  }

  // Cap very long ranges so the chart stays readable
  const maxDays = 62;
  const days = Math.min(
    maxDays,
    Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1
  );

  const series = [];
  for (let i = 0; i < days; i += 1) {
    const day = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    const key = toDateKey(day);
    series.push({ date: key, revenue: byDate.get(key) || 0 });
  }
  return series;
};

const niceMax = (value) => {
  const n = Math.max(Number(value) || 0, 1);
  const magnitude = 10 ** Math.floor(Math.log10(n));
  const normalized = n / magnitude;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return nice * magnitude;
};

/**
 * Download filtered sales analytics as a PDF (summary + bar chart + table).
 */
export const downloadSalesReportPdf = ({
  startDate,
  endDate,
  productFilter = 'All',
  summary = {},
  salesTrend = [],
  topProducts = [],
} = {}) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 14;

  const ensureSpace = (needed) => {
    if (y + needed <= pageH - 14) return;
    doc.addPage();
    y = 16;
  };

  const hr = () => {
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
  };

  // Header — Nandys Aura logo on the left, report metadata on the right
  const logoBottomY = drawPdfLeftBrandLogo(doc, { x: margin, topY: y, height: 21 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...OLIVE);
  doc.text('Sales & Revenue Report', pageW - margin, y + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageW - margin, y + 12, {
    align: 'right',
  });

  y = Math.max(logoBottomY, y + 16) + 5;
  hr();
  y += 7;

  // Filters applied
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...OLIVE);
  doc.text('Filters applied', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(`Date range: ${startDate || '—'} to ${endDate || '—'}`, margin, y);
  y += 4.5;
  doc.text(
    `Antique piece: ${productFilter === 'All' ? 'All Antique Pieces' : productFilter}`,
    margin,
    y
  );

  y += 8;

  // Summary strip
  const cards = [
    { label: 'Period Revenue', value: money(summary.totalRevenue) },
    { label: 'Orders Placed', value: String(summary.totalOrders || 0) },
    { label: 'Units Sold', value: String(summary.totalUnitsSold || 0) },
    { label: 'Avg Order Value', value: money(summary.avgOrderValue) },
  ];
  const gap = 3;
  const cardW = (contentW - gap * 3) / 4;
  const cardH = 18;

  cards.forEach((card, i) => {
    const x = margin + i * (cardW + gap);
    doc.setFillColor(248, 246, 240);
    doc.setDrawColor(...LINE);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(card.label, x + 2.5, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...OLIVE);
    doc.text(truncate(card.value, 16), x + 2.5, y + 12);
  });

  y += cardH + 10;

  // Top pieces bar chart
  const chartProducts = (topProducts || []).slice(0, 8);
  ensureSpace(70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...OLIVE);
  doc.text('Top Pieces Sales (Bar Chart)', margin, y);
  y += 4;

  const chartH = 48;
  const chartTop = y;
  const chartBottom = chartTop + chartH;
  const labelH = 14;
  const chartInnerW = contentW;

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  doc.line(margin, chartBottom, margin + chartInnerW, chartBottom);

  if (chartProducts.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No item data for this filter.', margin, chartTop + chartH / 2);
  } else {
    const maxRev = Math.max(...chartProducts.map((p) => Number(p.revenue) || 0), 1);
    const barGap = 4;
    const barW = Math.min(22, (chartInnerW - barGap * (chartProducts.length + 1)) / chartProducts.length);

    chartProducts.forEach((product, i) => {
      const revenue = Number(product.revenue) || 0;
      const barH = Math.max(2, (revenue / maxRev) * (chartH - 4));
      const x =
        margin +
        barGap +
        i * (barW + barGap) +
        (chartInnerW - barGap * 2 - chartProducts.length * barW - (chartProducts.length - 1) * barGap) / 2;
      const barY = chartBottom - barH;

      doc.setFillColor(...GOLD);
      doc.roundedRect(x, barY, barW, barH, 0.8, 0.8, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...INK);
      doc.text(money(revenue), x + barW / 2, barY - 1.5, { align: 'center' });

      const nameLines = doc.splitTextToSize(truncate(product.name, 22), barW + 6);
      doc.setTextColor(...MUTED);
      doc.setFontSize(6);
      nameLines.slice(0, 2).forEach((line, li) => {
        doc.text(line, x + barW / 2, chartBottom + 3.5 + li * 3.2, { align: 'center' });
      });
    });
  }

  y = chartBottom + labelH + 6;

  // Revenue trend chart — full date range, axes, daily bars + line
  const trend = buildDailyTrend(salesTrend, startDate, endDate);
  const hasTrendRevenue = trend.some((d) => Number(d.revenue) > 0);

  ensureSpace(72);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...OLIVE);
  doc.text('Revenue Trend', margin, y);
  y += 3;

  const axisLeft = margin + 18;
  const axisRight = pageW - margin;
  const plotW = axisRight - axisLeft;
  const trendH = 42;
  const trendTop = y + 2;
  const trendBottom = trendTop + trendH;
  const labelBand = 8;

  // Chart frame
  doc.setFillColor(252, 251, 247);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.35);
  doc.roundedRect(axisLeft, trendTop, plotW, trendH, 1.2, 1.2, 'FD');

  if (!hasTrendRevenue) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No sales trend for this date range.', axisLeft + 4, trendTop + trendH / 2);
  } else {
    const maxTrend = niceMax(Math.max(...trend.map((d) => Number(d.revenue) || 0), 1));
    const gridLines = 4;

    // Horizontal grid + Y labels
    for (let g = 0; g <= gridLines; g += 1) {
      const gy = trendBottom - (g / gridLines) * trendH;
      doc.setDrawColor(220, 216, 205);
      doc.setLineWidth(0.2);
      doc.line(axisLeft, gy, axisRight, gy);

      const tickValue = (maxTrend * g) / gridLines;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...MUTED);
      doc.text(money(tickValue), axisLeft - 1.5, gy + 1.2, { align: 'right' });
    }

    const slot = plotW / Math.max(trend.length, 1);
    const barW = Math.max(1.2, Math.min(6, slot * 0.62));
    const points = [];

    trend.forEach((day, i) => {
      const revenue = Number(day.revenue) || 0;
      const barH = revenue > 0 ? Math.max(1.5, (revenue / maxTrend) * (trendH - 2)) : 0;
      const cx = axisLeft + slot * i + slot / 2;
      const barX = cx - barW / 2;
      const barY = trendBottom - barH;
      const py = revenue > 0 ? barY : trendBottom;

      if (barH > 0) {
        doc.setFillColor(212, 175, 55);
        doc.roundedRect(barX, barY, barW, barH, 0.4, 0.4, 'F');
      }
      points.push([cx, py]);
    });

    // Soft trend line over bars
    if (points.length > 1) {
      doc.setDrawColor(...OLIVE);
      doc.setLineWidth(0.7);
      for (let i = 1; i < points.length; i += 1) {
        doc.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
      }
      points.forEach(([px, py], i) => {
        if ((Number(trend[i].revenue) || 0) <= 0) return;
        doc.setFillColor(...OLIVE);
        doc.circle(px, py, 0.7, 'F');
      });
    } else if (points.length === 1 && (Number(trend[0].revenue) || 0) > 0) {
      doc.setFillColor(...OLIVE);
      doc.circle(points[0][0], points[0][1], 1, 'F');
    }

    // X-axis date labels (evenly spaced)
    const labelCount = Math.min(6, trend.length);
    const labelIndexes = new Set([0, trend.length - 1]);
    if (labelCount > 2) {
      for (let i = 1; i < labelCount - 1; i += 1) {
        labelIndexes.add(Math.round((i * (trend.length - 1)) / (labelCount - 1)));
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    [...labelIndexes]
      .sort((a, b) => a - b)
      .forEach((idx) => {
        const cx = axisLeft + slot * idx + slot / 2;
        const align = idx === 0 ? 'left' : idx === trend.length - 1 ? 'right' : 'center';
        const tx = idx === 0 ? axisLeft : idx === trend.length - 1 ? axisRight : cx;
        doc.text(formatShortDate(trend[idx].date), tx, trendBottom + 5, { align });
      });
  }

  y = trendBottom + labelBand + 6;

  // Breakdown table
  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...OLIVE);
  doc.text('Sales Performance Breakdown', margin, y);
  y += 5;

  const cols = [
    { key: 'name', label: 'Antique Item', w: contentW * 0.42 },
    { key: 'revenue', label: 'Revenue', w: contentW * 0.24 },
    { key: 'units', label: 'Units', w: contentW * 0.16 },
    { key: 'orders', label: 'Orders', w: contentW * 0.18 },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(...OLIVE);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    let x = margin + 2;
    cols.forEach((col) => {
      doc.text(col.label, x, y + 4.6);
      x += col.w;
    });
    y += 7;
  };

  drawTableHeader();

  const rows = topProducts || [];
  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No breakdown data found for this selection.', margin, y + 6);
  } else {
    rows.forEach((row, idx) => {
      ensureSpace(8);
      if (y < 24) drawTableHeader();

      if (idx % 2 === 0) {
        doc.setFillColor(248, 246, 240);
        doc.rect(margin, y, contentW, 7, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK);

      let x = margin + 2;
      doc.text(truncate(row.name, 36), x, y + 4.6);
      x += cols[0].w;
      doc.setTextColor(...OLIVE);
      doc.setFont('helvetica', 'bold');
      doc.text(money(row.revenue), x, y + 4.6);
      x += cols[1].w;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK);
      doc.text(String(row.units ?? 0), x, y + 4.6);
      x += cols[2].w;
      doc.text(String(row.orders ?? 0), x, y + 4.6);
      y += 7;
    });
  }

  // Footer
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `Nandys Aura · Filtered sales report · Page ${p} of ${pages}`,
      pageW / 2,
      pageH - 8,
      { align: 'center' }
    );
  }

  const safeStart = startDate || 'start';
  const safeEnd = endDate || 'end';
  doc.save(`Aura_Sales_Report_${safeStart}_to_${safeEnd}.pdf`);
};
