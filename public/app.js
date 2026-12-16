// ---------- shared helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const money = c => 'Rs. ' + Math.round(c / 100).toLocaleString('en-US');  // prices are stored as LKR x 100
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const tints = ['#dcebdc', '#fdeeb8', '#fbdcd5', '#d9e8f5', '#e6dcf3', '#fde3c8'];
const tint = id => tints[(id - 1) % tints.length];

const TAXONOMY = {
  'Plants': ['Indoor Plants', 'Flowering Plants', 'Cactus & Succulents', 'Herb Plants'],
  'Seeds': ['Flower Seeds', 'Vegetable Seeds', 'Herb Seeds'],
  'Planters': ['Ceramic Pots', 'Plastic Pots', 'Hanging Baskets', 'Grow Bags'],
  'Fertilizers': ['Compost', 'Cow Manure', 'Coco Peat', 'Plant Food', 'Potting Mix'],
  'Garden Decor': ['Garden Tools', 'Pot Stands', 'Terrarium Garden', 'Pebbles']
};
const shopLink = (c, s) => `/?category=${encodeURIComponent(c)}${s ? '&sub=' + encodeURIComponent(s) : ''}`;

const store = {
  get cart() { try { return JSON.parse(localStorage.cart || '[]'); } catch { return []; } },
  set cart(v) { localStorage.cart = JSON.stringify(v); },
  get user() { try { return JSON.parse(localStorage.user || 'null'); } catch { return null; } }
};

async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (localStorage.token) headers.Authorization = 'Bearer ' + localStorage.token;
  const res = await fetch(url, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && localStorage.token) logout(false);
    throw new Error(data.error || 'Something went wrong.');
  }
  return data;
}

function toast(msg, isError = false) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg;
  t.className = 'show' + (isError ? ' error' : '');
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.className = ''), 2400);
}

function logout(redirect = true) {
  delete localStorage.token; delete localStorage.user;
  if (redirect) location.href = '/';
}

function addToCart(id, stock) {
  const cart = store.cart;
  const line = cart.find(l => l.id === id);
  if (line) {
    if (line.qty >= stock) return toast('That is all we have in stock.', true);
    line.qty++;
  } else cart.push({ id, qty: 1 });
  store.cart = cart;
  renderHeader();
  toast('Added to cart');
}

function renderHeader() {
  const count = store.cart.reduce((n, l) => n + l.qty, 0);
  const u = store.user;
  const here = p => location.pathname === p ? ' aria-current="page"' : '';
  const q = new URLSearchParams(location.search).get('q') || '';
  const isHome = (location.pathname === '/' || location.pathname === '/index.html') && !location.search;
  $('#top').innerHTML = `
    <div class="hrow">
      <a class="logo" href="/"><span>🌿</span>Fernwick</a>
      <form class="hsearch" action="/" role="search">
        <input name="q" type="search" value="${esc(q)}" placeholder="Search plants, seeds, pots..." aria-label="Search the shop"><button>Search</button>
      </form>
      <nav class="acct">
        ${u && u.role === 'admin' ? `<a href="/admin.html"${here('/admin.html')}>Admin</a>` : ''}
        ${u ? `<a href="/orders.html"${here('/orders.html')}>My orders</a><a href="#" id="out">Log out (${esc(u.name)})</a>` : `<a href="/login.html"${here('/login.html')}>Log in</a>`}
        <a href="/cart.html"${here('/cart.html')}>Cart <span class="badge">${count}</span></a>
      </nav>
    </div>
    <nav class="cats" aria-label="Shop categories"><div class="ci"><a href="/"${isHome ? ' aria-current="page"' : ''}>Home</a></div>${Object.entries(TAXONOMY).map(([c, subs]) =>
      `<div class="ci"><a href="${shopLink(c)}">${c}</a><div class="drop">${subs.map(x => `<a href="${shopLink(c, x)}">${esc(x)}</a>`).join('')}</div></div>`).join('')}</nav>`;
  const out = $('#out');
  if (out) out.onclick = e => { e.preventDefault(); logout(); };
}

// ---------- shop components ----------
// Shows /images/<product-name>.jpg when the file exists, otherwise falls back to the emoji
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const visual = p => `<img src="/images/${slug(p.name)}.jpg" alt="${esc(p.name)}" loading="lazy" onerror="this.outerHTML='<span class=em>${p.emoji}</span>'">`;

const rateHTML = p => p.reviews
  ? `<div class="rate" aria-label="Rated ${p.rating} out of 5"><span class="stars">${stars(p.rating)}</span> ${p.rating} <small>(${p.reviews})</small></div>`
  : '<div class="rate"><small>New arrival</small></div>';
const stars = r => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
const pct = p => p.old_price_cents ? Math.round((1 - p.price_cents / p.old_price_cents) * 100) : 0;
const priceHTML = p => `<span class="price">${money(p.price_cents)}</span>${p.old_price_cents ? ` <s class="was">${money(p.old_price_cents)}</s>` : ''}`;

function badgeHTML(p) {
  if (p.stock === 0) return '<span class="flag">Sold out</span>';
  if (p.old_price_cents) return `<span class="flag sale">Sale -${pct(p)}%</span>`;
  return p.badge ? `<span class="flag">${esc(p.badge)}</span>` : '';
}

function cardHTML(p) {
  return `<article class="card">
    <a class="pic" style="background-color:${tint(p.id)}" href="/product.html?id=${p.id}" aria-label="${esc(p.name)}">${badgeHTML(p)}${visual(p)}</a>
    <div class="body">
      <span class="cat">${esc(p.subcategory || p.category)}</span>
      <h3><a href="/product.html?id=${p.id}">${esc(p.name)}</a></h3>
      ${rateHTML(p)}
      <div>${priceHTML(p)}</div>
      ${p.stock > 0 && p.stock <= 5 ? `<span class="tag">Only ${p.stock} left</span>` : ''}
      <button class="btn" ${p.stock ? '' : 'disabled'} onclick="addToCart(${p.id}, ${p.stock})">${p.stock ? 'Add to cart' : 'Sold out'}</button>
    </div>
  </article>`;
}

document.addEventListener('DOMContentLoaded', () => {
  const isAdmin = document.body.classList.contains('admin');
  if (isAdmin) { renderHeader(); return; }
  const bar = document.createElement('div');
  bar.className = 'announce';
  bar.textContent = 'Free delivery on every order  |  7-day free replacement  |  Healthy on arrival, guaranteed';
  document.body.prepend(bar);
  renderHeader();

  const news = document.createElement('section');
  news.className = 'news';
  news.innerHTML = `<div><h2>Get 10% off your first order</h2><p>Plant care tips and new arrivals, about once a month.</p></div>
    <form id="news"><input type="email" placeholder="Your email address" aria-label="Email address" required><button class="btn sun">Subscribe</button></form>`;
  document.body.append(news);
  news.querySelector('form').onsubmit = e => { e.preventDefault(); e.target.reset(); toast('Thanks for subscribing'); };

  const f = document.createElement('footer');
  f.className = 'site';
  f.innerHTML = `<div class="cols">
      <div><strong>Fernwick</strong><p>Easy houseplants and planters, delivered with a care guide for every plant.</p></div>
      <div><h4>Shop</h4>${Object.keys(TAXONOMY).map(c => `<a href="${shopLink(c)}">${c}</a>`).join('')}</div>
      <div><h4>Help</h4><span>Free delivery on every order</span><span>7-day free replacement</span><span>Care guide in every box</span></div>
      <div><h4>Account</h4><a href="/login.html">Log in</a><a href="/orders.html">My orders</a><a href="/cart.html">Cart</a></div>
    </div><p class="fine">A demo shop built for the CodeAlpha Full Stack internship.</p>`;
  document.body.append(f);
});
