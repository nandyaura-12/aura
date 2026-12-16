import Order from '../models/Order.js';

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const endOfDay = (d) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};

const resolveDateRange = (req) => {
  const { startDate, endDate, preset } = req.query;
  const now = new Date();

  if (preset) {
    const end = endOfDay(now);
    let start;
    switch (String(preset).toLowerCase()) {
      case 'daily':
      case 'today':
        start = startOfDay(now);
        break;
      case 'weekly':
      case 'week':
        start = startOfDay(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
        break;
      case 'monthly':
      case 'month':
        start = startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
        break;
      case 'yearly':
      case 'year':
        start = startOfDay(new Date(now.getFullYear(), 0, 1));
        break;
      default:
        start = null;
    }
    if (start) return { start, end, preset: String(preset).toLowerCase() };
  }

  if (startDate && endDate) {
    return { start: startOfDay(startDate), end: endOfDay(endDate), preset: 'custom' };
  }

  // Default: last 30 days
  return {
    start: startOfDay(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)),
    end: endOfDay(now),
    preset: 'custom',
  };
};

const itemMatchesProduct = (item, productId) => {
  if (!productId || productId === 'All') return true;
  return item.productId === productId || item.productName === productId;
};

// @desc    Sales / payment reports — Paid revenue only for money metrics
// @route   GET /api/reports
export const getReports = async (req, res) => {
  try {
    const { productId } = req.query;
    const { start, end, preset } = resolveDateRange(req);

    const dateFilter = { createdAt: { $gte: start, $lte: end } };
    const orders = await Order.find(dateFilter).sort({ createdAt: -1 }).lean();

    const paidOrders = orders.filter((o) => o.paymentStatus === 'Paid');
    const pendingOrders = orders.filter((o) => o.paymentStatus === 'Pending');
    const failedOrders = orders.filter((o) => o.paymentStatus === 'Failed');
    const refundedOrders = orders.filter((o) => o.paymentStatus === 'Refunded');
    const cancelledOrders = orders.filter((o) => o.orderStatus === 'Cancelled');

    let totalRevenue = 0;
    let totalUnitsSold = 0;
    let paidOrderCountForFilter = 0;
    const salesByDateMap = {};
    const productSalesMap = {};
    const paymentMethodMap = {};

    paidOrders.forEach((order) => {
      let orderHasMatch = !productId || productId === 'All';
      const dateKey = new Date(order.createdAt).toISOString().split('T')[0];
      if (!salesByDateMap[dateKey]) {
        salesByDateMap[dateKey] = { date: dateKey, revenue: 0, ordersCount: 0, units: 0 };
      }

      let orderRevenue = 0;
      let orderUnits = 0;

      order.items.forEach((item) => {
        if (!itemMatchesProduct(item, productId)) return;
        orderHasMatch = true;
        const itemTotal = Number(item.price) * Number(item.quantity);
        if (!Number.isFinite(itemTotal)) return;
        orderRevenue += itemTotal;
        orderUnits += Number(item.quantity) || 0;

        const pName = item.productName || 'Unknown Product';
        if (!productSalesMap[pName]) {
          productSalesMap[pName] = { name: pName, revenue: 0, units: 0, orders: 0 };
        }
        productSalesMap[pName].revenue += itemTotal;
        productSalesMap[pName].units += Number(item.quantity) || 0;
        productSalesMap[pName].orders += 1;
      });

      if (!orderHasMatch) return;

      // Prefer order.totalAmount when not filtering a single product (includes shipping).
      const revenueForOrder =
        !productId || productId === 'All'
          ? Number(order.totalAmount) || orderRevenue
          : orderRevenue;

      totalRevenue += revenueForOrder;
      totalUnitsSold += orderUnits;
      paidOrderCountForFilter += 1;
      salesByDateMap[dateKey].revenue += revenueForOrder;
      salesByDateMap[dateKey].units += orderUnits;
      salesByDateMap[dateKey].ordersCount += 1;

      const method = String(order.paymentMethod || 'Unknown').trim() || 'Unknown';
      if (!paymentMethodMap[method]) {
        paymentMethodMap[method] = { method, count: 0, revenue: 0 };
      }
      paymentMethodMap[method].count += 1;
      paymentMethodMap[method].revenue += revenueForOrder;
    });

    // Refund amounts only from actual Refunded paymentStatus records in range
    const refundAmount = refundedOrders.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    );

    const salesTrend = Object.values(salesByDateMap).sort(
      (a, b) => new Date(a.date) - new Date(b.date)
    );
    const topProducts = Object.values(productSalesMap).sort((a, b) => b.revenue - a.revenue);
    const paymentMethods = Object.values(paymentMethodMap).sort((a, b) => b.revenue - a.revenue);
    const avgOrderValue =
      paidOrderCountForFilter > 0
        ? Number((totalRevenue / paidOrderCountForFilter).toFixed(2))
        : 0;

    res.json({
      summary: {
        totalRevenue,
        grossRevenue: totalRevenue,
        // Net requires gateway fee data — not available; expose null explicitly.
        netRevenue: null,
        netRevenueNote:
          'Net revenue unavailable: Cashfree settlement fees are not stored in orders.',
        totalOrders: paidOrderCountForFilter,
        totalUnitsSold,
        avgOrderValue,
        failedPaymentCount: failedOrders.length,
        pendingPaymentCount: pendingOrders.length,
        cancelledOrderCount: cancelledOrders.length,
        refundAmount,
        refundCount: refundedOrders.length,
        allOrdersInRange: orders.length,
      },
      paymentMethods,
      salesTrend,
      topProducts,
      matchingOrdersCount: paidOrderCountForFilter,
      range: {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        preset,
      },
      revenueBasis: 'Paid orders only (paymentStatus === Paid)',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
