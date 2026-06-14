const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'laundry.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    type TEXT NOT NULL DEFAULT 'Home',
    line TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    rating REAL DEFAULT 0,
    reviews INTEGER DEFAULT 0,
    distance_km REAL,
    eta_hours INTEGER,
    verified INTEGER DEFAULT 0,
    has_guarantee INTEGER DEFAULT 0,
    price_range TEXT,
    price_value REAL,
    years_in_op INTEGER DEFAULT 0,
    photo TEXT,
    guarantee TEXT,
    orders_completed INTEGER DEFAULT 0,
    on_time_rate INTEGER DEFAULT 0,
    issue_rate REAL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS vendor_services (
    id TEXT NOT NULL,
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    name TEXT NOT NULL,
    price REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'piece',
    eta TEXT NOT NULL,
    PRIMARY KEY (id, vendor_id)
  );

  CREATE TABLE IF NOT EXISTS vendor_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    label TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    vendor_id TEXT NOT NULL REFERENCES vendors(id),
    status TEXT NOT NULL DEFAULT 'pending',
    pickup_date TEXT,
    pickup_slot TEXT,
    address_type TEXT,
    address_line TEXT,
    payment_method TEXT DEFAULT 'UPI',
    subtotal REAL DEFAULT 0,
    service_fee REAL DEFAULT 20,
    delivery_fee REAL DEFAULT 30,
    tax REAL DEFAULT 0,
    total REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id),
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id),
    event TEXT NOT NULL,
    icon TEXT DEFAULT 'fa-circle',
    color TEXT DEFAULT '#2563EB',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed vendors if empty
const vendorCount = db.prepare('SELECT COUNT(*) as c FROM vendors').get();
if (vendorCount.c === 0) {
  const insertVendor = db.prepare(`
    INSERT INTO vendors (id, name, rating, reviews, distance_km, eta_hours, verified, has_guarantee,
      price_range, price_value, years_in_op, photo, guarantee, orders_completed, on_time_rate, issue_rate)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertService = db.prepare(`
    INSERT INTO vendor_services (id, vendor_id, name, price, unit, eta) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertSlot = db.prepare(`INSERT INTO vendor_slots (vendor_id, label) VALUES (?, ?)`);

  const seedMany = db.transaction(() => {
    insertVendor.run('v1','Sparkle Clean Laundry',4.8,342,1.2,24,1,1,'₹10-15/piece',10,5,
      'https://images.unsplash.com/photo-1545173168-9f1947eebb7f?auto=format&fit=crop&w=600&h=400&q=80',
      'Up to ₹5,000 compensation for lost or damaged items.',2840,97,0.8);
    insertService.run('s1','v1','Basic Wash',10,'piece','48 hours');
    insertService.run('s2','v1','Dry Clean',80,'piece','72 hours');
    insertService.run('s3','v1','Ironing',7,'piece','24 hours');
    insertService.run('s4','v1','Shoe Wash',60,'pair','72 hours');
    insertSlot.run('v1','Today 4–6 PM');
    insertSlot.run('v1','Today 6–8 PM');
    insertSlot.run('v1','Tomorrow 10–12 PM');

    insertVendor.run('v2','Fresh Fold Hub',4.5,128,2.5,48,1,1,'₹8-12/piece',8,3,
      'https://images.unsplash.com/photo-1517677208171-0bc6725a3e60?auto=format&fit=crop&w=600&h=400&q=80',
      'Up to ₹2,500 compensation for lost or damaged items.',940,91,1.4);
    insertService.run('s1','v2','Basic Wash',8,'piece','48 hours');
    insertService.run('s3','v2','Ironing',6,'piece','24 hours');
    insertSlot.run('v2','Tomorrow 8–10 AM');
    insertSlot.run('v2','Tomorrow 4–6 PM');
    insertSlot.run('v2','Wed 10–12 PM');

    insertVendor.run('v3','Premium Dry Cleaners',4.9,512,3.1,72,1,1,'₹50-100/piece',50,10,
      'https://images.unsplash.com/photo-1582735689369-4fe89db7114c?auto=format&fit=crop&w=600&h=400&q=80',
      'Full replacement value guarantee on premium garments.',4200,98,0.3);
    insertService.run('s2','v3','Dry Clean',100,'piece','72 hours');
    insertService.run('s4','v3','Shoe Wash',299,'pair','96 hours');
    insertService.run('s5','v3','Wedding Wear',599,'piece','7 days');
    insertSlot.run('v3','Today 6–8 PM');
    insertSlot.run('v3','Tomorrow 2–4 PM');
    insertSlot.run('v3','Thu 10–12 PM');
  });
  seedMany();
}

module.exports = db;
