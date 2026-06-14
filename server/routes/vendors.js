const express = require('express');
const db = require('../db');

const router = express.Router();

function buildVendor(row) {
  const services = db.prepare('SELECT * FROM vendor_services WHERE vendor_id = ?').all(row.id);
  const slots = db.prepare('SELECT label FROM vendor_slots WHERE vendor_id = ?').all(row.id).map(s => s.label);
  return {
    id: row.id,
    name: row.name,
    rating: row.rating,
    reviews: row.reviews,
    distance: `${row.distance_km} km`,
    distanceValue: row.distance_km,
    eta: `${row.eta_hours}h`,
    etaValue: row.eta_hours,
    verified: !!row.verified,
    hasGuarantee: !!row.has_guarantee,
    priceRange: row.price_range,
    priceValue: row.price_value,
    yearsInOp: row.years_in_op,
    photo: row.photo,
    guarantee: row.guarantee,
    stats: {
      ordersCompleted: row.orders_completed,
      onTimeRate: row.on_time_rate,
      issueRate: row.issue_rate
    },
    services: [...new Set(services.map(s => s.name))],
    serviceList: services.map(s => ({
      id: s.id,
      name: s.name,
      price: s.price,
      unit: s.unit,
      eta: s.eta
    })),
    slots
  };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM vendors').all();
  res.json(rows.map(buildVendor));
});

router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM vendors WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Vendor not found.' });
  res.json(buildVendor(row));
});

module.exports = router;
