const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

const router = express.Router();

router.post('/register', async (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'Name, email and password are required.' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already registered.' });

  const hash = await bcrypt.hash(password, 10);
  const result = db.prepare(
    'INSERT INTO users (name, email, password, phone) VALUES (?, ?, ?, ?)'
  ).run(name, email, hash, phone || null);

  const userId = result.lastInsertRowid;

  // Default addresses
  db.prepare('INSERT INTO addresses (user_id, type, line) VALUES (?, ?, ?)').run(
    userId, 'Home', '123, 4th Cross, 19th Main, HSR Layout, Bangalore 560102'
  );
  db.prepare('INSERT INTO addresses (user_id, type, line) VALUES (?, ?, ?)').run(
    userId, 'Work', '91 Springboard, Koramangala, Bangalore 560034'
  );

  const token = jwt.sign({ userId, email }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.status(201).json({ token, user: { id: userId, name, email, phone } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required.' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(401).json({ error: 'Invalid email or password.' });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid email or password.' });

  const token = jwt.sign({ userId: user.id, email }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone } });
});

router.get('/me', require('../middleware/auth'), (req, res) => {
  const user = db.prepare('SELECT id, name, email, phone, created_at FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const addresses = db.prepare('SELECT type, line FROM addresses WHERE user_id = ?').all(req.userId);
  res.json({ ...user, addresses });
});

module.exports = router;
