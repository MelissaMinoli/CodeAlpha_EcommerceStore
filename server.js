const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./db');

const app = express();
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const PORT = process.env.PORT || 3000;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@fernwick.com').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const STATUSES = ['placed', 'shipped', 'delivered', 'cancelled'];
const CATEGORIES = ['Plants', 'Seeds', 'Planters', 'Fertilizers', 'Garden Decor'];

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------
// node:sqlite has no built-in transaction helper, so wrap one ourselves
function transaction(fn) {
  return (...args) => {
    db.exec('BEGIN');
    try { const r = fn(...args); db.exec('COMMIT'); return r; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
}

const sign = u => jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });
const publicUser = u => ({ id: Number(u.id), name: u.name, role: u.role });

// Create the admin account on first start (it never overwrites an existing password)
(function ensureAdmin() {
  const row = db.prepare('SELECT id FROM users WHERE email = ?').get(ADMIN_EMAIL);
  if (row) db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(row.id);
  else db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,'admin')")
    .run('Store Admin', ADMIN_EMAIL, bcrypt.hashSync(ADMIN_PASSWORD, 10));
})();

function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(payload.id);
    if (!user) throw new Error('no user');
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Log in to continue.' });
  }
}
function adminOnly(req, res, next) {
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only.' });
}
const admin = [requireAuth, adminOnly];

// ---------- auth ----------
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase()))
    return res.status(409).json({ error: 'An account with that email already exists.' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,'customer')").run(name.trim(), email.toLowerCase(), hash);
  const user = { id: Number(info.lastInsertRowid), name: name.trim(), role: 'customer' };
  res.status(201).json({ token: sign(user), user });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase());
  if (!row || !bcrypt.compareSync(password || '', row.password_hash))
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json({ token: sign(row), user: publicUser(row) });
});

// ---------- products (public: only visible ones) ----------
app.get('/api/products', (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  const cat = req.query.category || '';
  const order = { price_asc: 'price_cents ASC', price_desc: 'price_cents DESC', rating: 'rating DESC', new: 'id DESC' }[req.query.sort] || 'id';
  res.json(db.prepare(`SELECT * FROM products WHERE active = 1 AND (name LIKE ? OR description LIKE ?) AND (? = '' OR category = ?) ORDER BY ${order}`).all(q, q, cat, cat));
});

app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(req.params.id);
  p ? res.json(p) : res.status(404).json({ error: 'Product not found.' });
});

// ---------- orders (customer) ----------
// The server recalculates prices from the database; it never trusts prices sent by the browser.
app.post('/api/orders', requireAuth, (req, res) => {
  const { items, address } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Your cart is empty.' });
  if (!address || !address.trim()) return res.status(400).json({ error: 'Enter a delivery address.' });

  const place = transaction(() => {
    let total = 0;
    const lines = items.map(({ id, qty }) => {
      const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      qty = parseInt(qty, 10);
      if (!p || !p.active || !(qty > 0)) throw new Error('An item in your cart is no longer available.');
      if (p.stock < qty) throw new Error(`Only ${p.stock} left of ${p.name}.`);
      total += p.price_cents * qty;
      return { p, qty };
    });
    const order = db.prepare('INSERT INTO orders (user_id, total_cents, address) VALUES (?,?,?)').run(req.user.id, total, address.trim());
    const insItem = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price_cents) VALUES (?,?,?,?)');
    const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    lines.forEach(({ p, qty }) => { insItem.run(order.lastInsertRowid, p.id, qty, p.price_cents); dec.run(qty, p.id); });
    return { id: Number(order.lastInsertRowid), total_cents: total };
  });

  try { res.status(201).json(place()); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

const itemsQ = () => db.prepare(`SELECT oi.quantity, oi.price_cents, p.name, p.emoji
  FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`);

app.get('/api/orders', requireAuth, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const q = itemsQ();
  res.json(orders.map(o => ({ ...o, items: q.all(o.id) })));
});

// ---------- admin ----------
app.get('/api/admin/stats', ...admin, (req, res) => {
  const one = sql => db.prepare(sql).get().n;
  res.json({
    revenue_cents: one("SELECT COALESCE(SUM(total_cents), 0) AS n FROM orders WHERE status != 'cancelled'"),
    orders: one('SELECT COUNT(*) AS n FROM orders'),
    customers: one("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'"),
    products: one('SELECT COUNT(*) AS n FROM products WHERE active = 1'),
    by_status: db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all(),
    low_stock: db.prepare('SELECT id, name, stock, emoji FROM products WHERE active = 1 AND stock <= 5 ORDER BY stock, name').all(),
    recent: db.prepare(`SELECT o.id, o.total_cents, o.status, o.created_at, u.name AS customer
      FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 5`).all()
  });
});

function readProduct(b) {
  const name = String(b.name || '').trim(), description = String(b.description || '').trim();
  const price = Math.round(Number(b.price) * 100), stock = parseInt(b.stock, 10);
  const old = b.old_price ? Math.round(Number(b.old_price) * 100) : null;
  if (!name || !description) throw new Error('Name and description are required.');
  if (!(price > 0)) throw new Error('Enter a price above 0.');
  if (!(stock >= 0)) throw new Error('Stock cannot be negative.');
  if (old !== null && !(old > price)) throw new Error('The old price must be higher than the price.');
  return {
    name, description, price_cents: price, stock, old_price_cents: old,
    emoji: String(b.emoji || '').trim() || '🪴',
    category: CATEGORIES.includes(b.category) ? b.category : 'Plants',
    subcategory: String(b.subcategory || '').trim().slice(0, 40),
    space: ['Indoor', 'Outdoor', 'Both'].includes(b.space) ? b.space : '',
    badge: ['New', 'Bestseller'].includes(b.badge) ? b.badge : null
  };
}

app.get('/api/admin/products', ...admin, (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY id DESC').all());
});

app.post('/api/admin/products', ...admin, (req, res) => {
  try {
    const p = readProduct(req.body || {});
    const info = db.prepare(`INSERT INTO products (name, description, price_cents, stock, emoji, category, subcategory, space, rating, reviews, old_price_cents, badge)
      VALUES (?,?,?,?,?,?,?,?,0,0,?,?)`).run(p.name, p.description, p.price_cents, p.stock, p.emoji, p.category, p.subcategory, p.space, p.old_price_cents, p.badge);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/admin/products/:id', ...admin, (req, res) => {
  try {
    const p = readProduct(req.body || {});
    const info = db.prepare(`UPDATE products SET name=?, description=?, price_cents=?, stock=?, emoji=?, category=?, subcategory=?, space=?, old_price_cents=?, badge=? WHERE id=?`)
      .run(p.name, p.description, p.price_cents, p.stock, p.emoji, p.category, p.subcategory, p.space, p.old_price_cents, p.badge, req.params.id);
    info.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Product not found.' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/admin/products/:id/active', ...admin, (req, res) => {
  db.prepare('UPDATE products SET active = ? WHERE id = ?').run(req.body && req.body.active ? 1 : 0, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/admin/products/:id', ...admin, (req, res) => {
  if (db.prepare('SELECT id FROM order_items WHERE product_id = ? LIMIT 1').get(req.params.id))
    return res.status(409).json({ error: 'This product has been ordered, so it cannot be deleted. Hide it instead.' });
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/orders', ...admin, (req, res) => {
  const orders = db.prepare(`SELECT o.*, u.name AS customer, u.email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC`).all();
  const q = itemsQ();
  res.json(orders.map(o => ({ ...o, items: q.all(o.id) })));
});

app.put('/api/admin/orders/:id/status', ...admin, (req, res) => {
  const status = req.body && req.body.status;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status === 'cancelled') return res.status(400).json({ error: 'A cancelled order cannot be changed.' });

  transaction(() => {
    if (status === 'cancelled') {   // put the stock back
      db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(order.id)
        .forEach(i => db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(i.quantity, i.product_id));
    }
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
  })();
  res.json({ ok: true });
});

app.get('/api/admin/customers', ...admin, (req, res) => {
  res.json(db.prepare(`SELECT u.id, u.name, u.email, u.created_at, COUNT(o.id) AS orders,
      COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_cents END), 0) AS spent
    FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE u.role = 'customer' GROUP BY u.id ORDER BY u.id DESC`).all());
});

app.listen(PORT, () => {
  console.log(`Fernwick running at http://localhost:${PORT}`);
  console.log(`Admin login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}  (dashboard at /admin.html)`);
});
