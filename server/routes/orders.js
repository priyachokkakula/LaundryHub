const express = require('express');
const db = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

function generateOrderId() {
  return 'LDY-' + Math.floor(10000 + Math.random() * 90000);
}

const ORDER_STATUSES = [
  { key: 'collected',  label: 'Clothes Collected' },
  { key: 'arrived',   label: 'Arrived at Vendor' },
  { key: 'washing',   label: 'Washing in Progress' },
  { key: 'drying',    label: 'Drying' },
  { key: 'ironing',   label: 'Ironing' },
  { key: 'packed',    label: 'Packed' },
  { key: 'out',       label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' }
];

router.post('/', (req, res) => {
  const { vendorId, items, pickupDate, pickupSlot, addressType, addressLine, paymentMethod } = req.body;

  if (!vendorId || !items || !items.length || !pickupDate || !pickupSlot)
    return res.status(400).json({ error: 'Missing required fields.' });

  const vendor = db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
  if (!vendor) return res.status(404).json({ error: 'Vendor not found.' });

  let subtotal = 0;
  const resolvedItems = [];
  for (const item of items) {
    const svc = db.prepare('SELECT * FROM vendor_services WHERE id = ? AND vendor_id = ?').get(item.serviceId, vendorId);
    if (!svc) return res.status(400).json({ error: `Service ${item.serviceId} not found for this vendor.` });
    subtotal += svc.price * item.quantity;
    resolvedItems.push({ ...svc, quantity: item.quantity });
  }

  const serviceFee = 20;
  const deliveryFee = 30;
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + serviceFee + deliveryFee + tax;
  const orderId = generateOrderId();

  const address = db.prepare('SELECT line FROM addresses WHERE user_id = ? AND type = ?').get(req.userId, addressType || 'Home');

  const createOrder = db.transaction(() => {
    db.prepare(`
      INSERT INTO orders (id, user_id, vendor_id, status, pickup_date, pickup_slot,
        address_type, address_line, payment_method, subtotal, service_fee, delivery_fee, tax, total)
      VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(orderId, req.userId, vendorId, pickupDate, pickupSlot,
      addressType || 'Home', addressLine || (address ? address.line : ''), paymentMethod || 'UPI',
      subtotal, serviceFee, deliveryFee, tax, total);

    for (const item of resolvedItems) {
      db.prepare(`
        INSERT INTO order_items (order_id, service_id, service_name, quantity, unit_price)
        VALUES (?, ?, ?, ?, ?)
      `).run(orderId, item.id, item.name, item.quantity, item.price);
    }

    db.prepare(`
      INSERT INTO order_events (order_id, event, icon, color) VALUES (?, ?, ?, ?)
    `).run(orderId, 'Order placed successfully.', 'fa-circle-check', '#16A34A');
  });

  createOrder();
  res.status(201).json({ orderId, total, status: 'pending' });
});

router.get('/', (req, res) => {
  const orders = db.prepare(`
    SELECT o.*, v.name as vendor_name FROM orders o
    JOIN vendors v ON o.vendor_id = v.id
    WHERE o.user_id = ? ORDER BY o.created_at DESC
  `).all(req.userId);

  const result = orders.map(o => ({
    id: o.id,
    vendorName: o.vendor_name,
    date: new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    total: o.total,
    status: o.status
  }));

  res.json(result);
});

router.get('/active', (req, res) => {
  const order = db.prepare(`
    SELECT o.*, v.name as vendor_name FROM orders o
    JOIN vendors v ON o.vendor_id = v.id
    WHERE o.user_id = ? AND o.status != 'delivered' ORDER BY o.created_at DESC LIMIT 1
  `).get(req.userId);

  if (!order) return res.json(null);

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC').all(order.id);

  const statusIndex = ORDER_STATUSES.findIndex(s => s.key === order.status);
  const steps = ORDER_STATUSES.map((s, i) => ({
    ...s,
    status: i < statusIndex ? 'completed' : i === statusIndex ? 'active' : 'upcoming',
    time: i <= statusIndex ? events.find(e => e.event.toLowerCase().includes(s.label.toLowerCase().split(' ')[0]))?.created_at || '' : ''
  }));

  res.json({
    id: order.id,
    vendorName: order.vendor_name,
    status: order.status,
    pickupDate: order.pickup_date,
    pickupSlot: order.pickup_slot,
    addressType: order.address_type,
    addressLine: order.address_line,
    paymentMethod: order.payment_method,
    subtotal: order.subtotal,
    serviceFee: order.service_fee,
    deliveryFee: order.delivery_fee,
    tax: order.tax,
    total: order.total,
    items,
    steps,
    events: events.map(e => ({
      time: new Date(e.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      icon: e.icon,
      color: e.color,
      text: e.event
    }))
  });
});

router.get('/:id', (req, res) => {
  const order = db.prepare(`
    SELECT o.*, v.name as vendor_name FROM orders o
    JOIN vendors v ON o.vendor_id = v.id
    WHERE o.id = ? AND o.user_id = ?
  `).get(req.params.id, req.userId);

  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC').all(order.id);

  const statusIndex = ORDER_STATUSES.findIndex(s => s.key === order.status);
  const steps = ORDER_STATUSES.map((s, i) => ({
    ...s,
    status: i < statusIndex ? 'completed' : i === statusIndex ? 'active' : 'upcoming'
  }));

  res.json({
    id: order.id,
    vendorName: order.vendor_name,
    status: order.status,
    subtotal: order.subtotal,
    serviceFee: order.service_fee,
    deliveryFee: order.delivery_fee,
    tax: order.tax,
    total: order.total,
    items,
    steps,
    events: events.map(e => ({
      time: new Date(e.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      icon: e.icon,
      color: e.color,
      text: e.event
    }))
  });
});

module.exports = router;
