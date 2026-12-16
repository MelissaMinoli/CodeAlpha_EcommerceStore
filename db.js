const { DatabaseSync } = require('node:sqlite'); // built into Node 22.13+, nothing to compile
const db = new DatabaseSync('store.db');
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  emoji TEXT NOT NULL DEFAULT '🪴',
  category TEXT NOT NULL DEFAULT 'Plants',
  subcategory TEXT NOT NULL DEFAULT '',
  space TEXT NOT NULL DEFAULT '',
  rating REAL NOT NULL DEFAULT 4.5,
  reviews INTEGER NOT NULL DEFAULT 0,
  old_price_cents INTEGER,
  badge TEXT,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  total_cents INTEGER NOT NULL,
  address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'placed',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL,
  price_cents INTEGER NOT NULL
);
`);

// Upgrade databases from earlier versions of the project (keeps users and orders)
function addColumn(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col))
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
[['category', "TEXT NOT NULL DEFAULT 'Plants'"], ['rating', 'REAL NOT NULL DEFAULT 4.5'], ['reviews', 'INTEGER NOT NULL DEFAULT 0'],
 ['old_price_cents', 'INTEGER'], ['subcategory', "TEXT NOT NULL DEFAULT ''"], ['space', "TEXT NOT NULL DEFAULT ''"], ['badge', 'TEXT'], ['active', 'INTEGER NOT NULL DEFAULT 1']]
  .forEach(([c, d]) => addColumn('products', c, d));
addColumn('users', 'role', "TEXT NOT NULL DEFAULT 'customer'");

// name, description, price in LKR x100 (so 245000 = Rs. 2,450), stock, emoji, category, subcategory, space (Indoor/Outdoor/Both), rating, reviews, old price, badge
const seed = [
  ["Monstera Deliciosa","A bold climber with split leaves. Happy in bright, indirect light; water when the top inch of soil is dry.",245000,12,"🌿","Plants","Indoor Plants","Indoor",4.8,214,295000,null],
  ["Snake Plant","Nearly unkillable. Tolerates low light and forgets to be thirsty for weeks.",195000,25,"🪴","Plants","Indoor Plants","Indoor",4.9,389,null,"Bestseller"],
  ["Peace Lily","Glossy leaves and white blooms. Droops dramatically when it needs water, then recovers within hours.",195000,9,"🌼","Plants","Flowering Plants","Indoor",4.6,98,null,null],
  ["Cactus Trio","Three small cacti in a hand-glazed pot. Full sun and a drink once a fortnight.",165000,18,"🌵","Plants","Cactus & Succulents","Indoor",4.7,156,null,null],
  ["Fiddle Leaf Fig","The statement tree. Needs steady light and a spot where it will not be moved.",480000,5,"🌳","Plants","Indoor Plants","Indoor",4.5,72,null,null],
  ["Golden Pothos","Trailing vines that grow fast and root in water. The easiest plant to share with friends.",125000,30,"🍃","Plants","Indoor Plants","Both",4.9,301,null,"New"],
  ["ZZ Plant","Shiny, upright stems that store water. Thrives on neglect and dim corners.",235000,14,"🎋","Plants","Indoor Plants","Indoor",4.8,187,null,null],
  ["Aloe Vera","Spiky and sun-loving, with gel inside the leaves for kitchen burns.",65000,22,"🌱","Plants","Cactus & Succulents","Both",4.7,142,80000,null],
  ["Rubber Plant","Deep burgundy-green leaves on a sturdy stem. Wipe the leaves now and then to keep them glossy.",175000,8,"🌴","Plants","Indoor Plants","Indoor",4.6,64,null,"New"],
  ["Spider Plant","Arching striped leaves and baby plantlets. Safe for cats and very forgiving.",95000,28,"🌾","Plants","Indoor Plants","Indoor",4.8,221,null,null],
  ["Ceramic Planter, Moss","Matte green stoneware, 18 cm, with a drainage hole and saucer.",295000,14,"🏺","Planters","Ceramic Pots","Both",4.8,109,null,"Bestseller"],
  ["Terracotta Duo","Two classic clay pots, 12 cm and 15 cm. Porous, so roots stay healthy.",240000,20,"🍯","Planters","Ceramic Pots","Both",4.7,88,290000,null],
  ["Hanging Macrame Planter","Hand-knotted cotton hanger with a 15 cm pot. Brings plants up to eye level.",145000,16,"🪢","Planters","Hanging Baskets","Both",4.6,59,null,null],
  ["Brass Mister","Fine-spray plant mister with a refillable 300 ml brass body.",245000,30,"💧","Garden Decor","Garden Tools","Both",4.8,133,null,null],
  ["Copper Watering Can","Long-spout can that reaches under leaves. 1.2 litres.",490000,11,"🫗","Garden Decor","Garden Tools","Both",4.7,76,null,null],
  ["Plant Food Pack","Liquid feed for a full growing season. Just add a capful to the watering can.",85000,40,"🧪","Fertilizers","Plant Food","Both",4.5,203,null,null],
  ["Succulent Soil Mix","Gritty, fast-draining mix for cacti and succulents. 5 litre bag.",75000,3,"🪨","Fertilizers","Potting Mix","Both",4.6,51,null,null],
  ["Herb Starter Kit","Basil, parsley and thyme seeds with pots, soil discs and a labelled tray.",245000,20,"🌿","Seeds","Herb Seeds","Both",4.7,117,null,null],
  ["Terrarium Kit","A glass jar, layered substrate, moss and two mini plants. Build it in twenty minutes.",550000,7,"🫙","Garden Decor","Terrarium Garden","Indoor",4.9,45,null,"New"],
  ["Hibiscus Plant","Big trumpet flowers that open daily in full sun. A tropical favourite for balconies and gardens.",65000,15,"🌺","Plants","Flowering Plants","Outdoor",4.7,64,null,"New"],
  ["Jasmine Climber","A fragrant climber with white star flowers. Train it along a fence or railing.",85000,12,"🌸","Plants","Flowering Plants","Outdoor",4.8,97,null,null],
  ["Mint Plant","Fast-growing and fragrant. Pick leaves for tea and cooking; keep it in its own pot.",35000,26,"🍃","Plants","Herb Plants","Both",4.7,83,null,null],
  ["Marigold Seeds","Bright orange and yellow blooms that also keep garden pests away. About 50 seeds.",25000,60,"🌼","Seeds","Flower Seeds","Outdoor",4.6,71,null,null],
  ["Tomato Seeds","A reliable salad tomato for pots and beds. About 30 seeds.",30000,45,"🍅","Seeds","Vegetable Seeds","Outdoor",4.7,58,38000,null],
  ["Basil Seeds","Sweet basil that sprouts in a week. Grows well on a sunny windowsill.",22000,50,"🌱","Seeds","Herb Seeds","Both",4.8,112,null,"Bestseller"],
  ["Plastic Pot Set","Five lightweight pots in graduating sizes, each with drainage holes.",120000,22,"🪣","Planters","Plastic Pots","Both",4.5,140,null,null],
  ["Grow Bag 5-Pack","Breathable fabric bags that stop roots circling. 10 litres each.",135000,18,"🛍️","Planters","Grow Bags","Outdoor",4.6,77,160000,null],
  ["Organic Compost 2kg","Dark, crumbly compost for beds and pots. Mix in at planting time.",48000,35,"🍂","Fertilizers","Compost","Both",4.8,164,null,"Bestseller"],
  ["Cow Manure 1kg","Well-rotted manure that feeds soil slowly. Best for outdoor beds and large pots.",35000,0,"🐄","Fertilizers","Cow Manure","Outdoor",4.5,49,null,null],
  ["Coco Peat Block","Compressed coco peat that expands to about 15 litres of light, moisture-holding soil.",48000,40,"🥥","Fertilizers","Coco Peat","Both",4.7,126,null,null],
  ["Seaweed Liquid Feed","Concentrated organic seaweed extract. Dilute and water in every two weeks. 250 ml.",115000,24,"🌊","Fertilizers","Plant Food","Both",4.9,88,140000,null],
  ["Wooden Pot Stand","Solid wood stand that lifts pots off the floor and lets water drain freely.",225000,10,"🪑","Garden Decor","Pot Stands","Both",4.6,41,null,null],
  ["Decorative Pebbles","Smooth white pebbles for topping soil and filling terrariums. 1 kg bag.",65000,30,"⚪","Garden Decor","Pebbles","Both",4.5,36,null,null]
];
const find = db.prepare('SELECT id FROM products WHERE name = ?');
const ins = db.prepare('INSERT INTO products (name, description, price_cents, stock, emoji, category, subcategory, space, rating, reviews, old_price_cents, badge) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
const upd = db.prepare('UPDATE products SET description=?, price_cents=?, emoji=?, category=?, subcategory=?, space=?, rating=?, reviews=?, old_price_cents=?, badge=? WHERE id=?');
const taxo = db.prepare('UPDATE products SET category=?, subcategory=?, space=? WHERE id=?');

// The sample catalogue is loaded by database version. After that the admin dashboard owns the products, so
// restarting never undoes the admin's edits. Version 3 only re-files existing products into the new
// categories (prices and stock are left alone) and adds the new sample products.
const version = db.prepare('PRAGMA user_version').get().user_version;
if (version < 3) {
  seed.forEach(([name, desc, price, stock, emoji, cat, sub, space, rating, reviews, old, badge]) => {
    const row = find.get(name);
    if (!row) ins.run(name, desc, price, stock, emoji, cat, sub, space, rating, reviews, old, badge);
    else if (version < 2) upd.run(desc, price, emoji, cat, sub, space, rating, reviews, old, badge, row.id);
    else taxo.run(cat, sub, space, row.id);
  });
}

// Version 4: sample prices set to realistic Sri Lankan rupee prices (one-time; later admin edits are kept)
const setPrice = db.prepare('UPDATE products SET price_cents = ?, old_price_cents = ? WHERE name = ?');
if (version < 4) {
  seed.forEach(([name, _d, price, _s, _e, _c, _sub, _sp, _r, _rv, old]) => setPrice.run(price, old, name));
  db.exec('PRAGMA user_version = 4');
}

module.exports = db;
