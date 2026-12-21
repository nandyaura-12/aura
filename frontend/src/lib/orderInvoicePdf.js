import { jsPDF } from 'jspdf';
import { SALES_POLICY, SUPPORT_EMAIL } from '../data/storePolicies';
import { drawPdfLeftBrandLogo } from './pdfBrandHeader';

const money = (amount) =>
  `Rs ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export const formatOrderDateTime = (value) => {
  const date = new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

/**
 * Build and download a neat invoice PDF for an admin order.
 */
export const downloadOrderInvoicePdf = (order) => {
  if (!order) return;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 16;
  let y = 14;

  const line = (x1, y1, x2) => {
    doc.setDrawColor(180, 175, 160);
    doc.setLineWidth(0.3);
    doc.line(x1, y1, x2, y1);
  };

  // Header — Nandys Aura logo on the left, invoice metadata on the right
  const logoBottomY = drawPdfLeftBrandLogo(doc, { x: margin, topY: y, height: 21 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(61, 67, 30);
  doc.text('Tax Invoice / Order Receipt', pageW - margin, y + 5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(120, 115, 100);
  doc.text(`Invoice #: ${order.orderId || '—'}`, pageW - margin, y + 11, { align: 'right' });
  doc.text(`Placed: ${formatOrderDateTime(order.createdAt)}`, pageW - margin, y + 16, {
    align: 'right',
  });

  y = Math.max(logoBottomY, y + 18) + 6;
  line(margin, y, pageW - margin);
  y += 8;

  // Customer + shipping
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(61, 67, 30);
  doc.text('Bill To', margin, y);
  doc.text('Ship To', pageW / 2 + 4, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 35);

  const leftBlock = [
    order.customerName || '—',
    order.customerEmail || '',
    order.customerPhone || '',
  ].filter(Boolean);

  const shipLines = doc.splitTextToSize(String(order.shippingAddress || '—'), pageW / 2 - margin - 8);

  leftBlock.forEach((row, i) => {
    doc.text(row, margin, y + i * 4.5);
  });
  shipLines.forEach((row, i) => {
    doc.text(row, pageW / 2 + 4, y + i * 4.5);
  });

  y += Math.max(leftBlock.length, shipLines.length) * 4.5 + 6;

  // Status row
  doc.setFontSize(9);
  doc.setTextColor(90, 85, 70);
  doc.text(`Payment: ${order.paymentStatus || '—'}`, margin, y);
  doc.text(`Order: ${order.orderStatus || '—'}`, pageW / 2 + 4, y);
  doc.text(`Method: ${order.paymentMethod || '—'}`, pageW - margin, y, { align: 'right' });

  y += 6;
  line(margin, y, pageW - margin);
  y += 7;

  // Table header
  doc.setFillColor(61, 67, 30);
  doc.rect(margin, y - 4.5, pageW - margin * 2, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('Item', margin + 2, y);
  doc.text('Qty', pageW - margin - 52, y, { align: 'right' });
  doc.text('Price', pageW - margin - 28, y, { align: 'right' });
  doc.text('Amount', pageW - margin - 2, y, { align: 'right' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(35, 35, 30);
  const items = Array.isArray(order.items) ? order.items : [];

  items.forEach((item, index) => {
    if (y > 270) {
      doc.addPage();
      y = 18;
    }
    const name = String(item.productName || 'Item');
    const nameLines = doc.splitTextToSize(name, pageW - margin * 2 - 70);
    const qty = Number(item.quantity) || 0;
    const price = Number(item.price) || 0;
    const amount = qty * price;

    if (index % 2 === 0) {
      doc.setFillColor(248, 246, 240);
      doc.rect(margin, y - 3.5, pageW - margin * 2, Math.max(nameLines.length, 1) * 4.5 + 2, 'F');
    }

    doc.setFontSize(9);
    doc.text(nameLines, margin + 2, y);
    doc.text(String(qty), pageW - margin - 52, y, { align: 'right' });
    doc.text(money(price), pageW - margin - 28, y, { align: 'right' });
    doc.text(money(amount), pageW - margin - 2, y, { align: 'right' });
    y += Math.max(nameLines.length, 1) * 4.5 + 3;
  });

  y += 3;
  line(margin, y, pageW - margin);
  y += 8;

  // Totals
  const addTotalRow = (label, value, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9);
    doc.setTextColor(bold ? 61 : 70, bold ? 67 : 65, bold ? 30 : 55);
    doc.text(label, pageW - margin - 55, y);
    doc.text(value, pageW - margin - 2, y, { align: 'right' });
    y += bold ? 7 : 5.5;
  };

  if (order.shippingAmount != null && Number(order.shippingAmount) >= 0) {
    addTotalRow(
      'Delivery',
      Number(order.shippingAmount) > 0 ? money(order.shippingAmount) : 'Free'
    );
    if (order.destinationPincode) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 115, 100);
      doc.text(`PIN ${order.destinationPincode}`, pageW - margin - 55, y);
      y += 5;
    }
  }

  addTotalRow('Grand Total', money(order.totalAmount), true);

  y += 8;
  if (y > 230) {
    doc.addPage();
    y = 18;
  }

  line(margin, y, pageW - margin);
  y += 8;

  // Terms & Conditions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(61, 67, 30);
  doc.text('Terms & Conditions', margin, y);
  y += 6;

  const terms = [
    'All sales of Nandys Aura jewellery are final.',
    'Returns are not available on any product once the order is placed or delivered.',
    'Exchange option is not available for any product or order.',
    'Refunds are not available under any circumstance.',
    'All payments are non-refundable / non-returnable.',
    'Please check product details, size, and finish carefully before completing payment.',
    'For order support only (not returns/refunds), contact nandys.aura@gmail.com.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(70, 65, 55);

  terms.forEach((term, index) => {
    if (y > 280) {
      doc.addPage();
      y = 18;
    }
    const wrapped = doc.splitTextToSize(`${index + 1}. ${term}`, pageW - margin * 2 - 2);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 1.5;
  });

  y += 6;
  if (y > 285) {
    doc.addPage();
    y = 18;
  }
  line(margin, y, pageW - margin);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 115, 100);
  doc.text(
    'Thank you for shopping with Nandys Aura.',
    pageW / 2,
    y,
    { align: 'center' }
  );
  y += 4;
  doc.text('This is a computer-generated invoice.', pageW / 2, y, { align: 'center' });

  const safeId = String(order.orderId || 'order').replace(/[^\w-]+/g, '_');
  doc.save(`NandysAura-Invoice-${safeId}.pdf`);
};
