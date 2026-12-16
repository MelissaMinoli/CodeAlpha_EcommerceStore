# Fernwick: Simple E-commerce Store

CodeAlpha Full Stack Development Internship, Task 1.

A small online plant shop. Frontend in HTML, CSS and vanilla JavaScript; backend in Express.js with a SQLite database (Node's built-in `node:sqlite`, needs Node 22.13 or newer).

## Features
- Product listing with search
- Product details page
- Shopping cart (kept in the browser, with quantity controls and stock limits)
- User registration and login (bcrypt password hashing, JWT sessions)
- Order processing: the server re-checks prices and stock, saves the order in a transaction, and reduces stock
- Order history for logged-in users
- Shop-style navigation: category menu with sub-categories, filter sidebar (type, availability, price range, indoor/outdoor), sorting, "Show more", breadcrumbs and FAQs
- Sale prices, ratings and badges, with photos from `public/images` (emoji shown if no photo)
- **Admin dashboard** (`/admin.html`): sales stats, add/edit/hide/delete products, manage stock and prices, update order status (cancelling returns stock), view customers

## Run it
```bash
npm install
npm start
```
Open http://localhost:3000. The database file (`store.db`) and sample products are created on first run.

Set `JWT_SECRET` in your environment before deploying anywhere public.

## Product photos
Photos live in `public/images`, named after the product (see `public/images/README.txt`). `npm run photos` downloads a free-to-reuse photo for each product that has none, from Wikimedia Commons, and records credits in `public/images/CREDITS.txt`. Products without a photo show an emoji.

## Admin login
An admin account is created automatically the first time the server starts:

- Email: `admin@fernwick.com`
- Password: `admin123`

After logging in you are taken to the dashboard. Change these before deploying by setting the `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `JWT_SECRET` environment variables before the first start. Admin routes are checked on the server, so a normal customer gets a 403 even if they type the URL.

## API
| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | /api/register | no | Create account |
| POST | /api/login | no | Log in |
| GET | /api/products?q= | no | List or search products |
| GET | /api/products/:id | no | Product details |
| POST | /api/orders | yes | Place an order |
| GET | /api/orders | yes | List your orders |
| GET | /api/admin/stats | admin | Dashboard numbers |
| GET/POST | /api/admin/products | admin | List all / add a product |
| PUT/DELETE | /api/admin/products/:id | admin | Edit / delete a product |
| PUT | /api/admin/products/:id/active | admin | Hide or show a product |
| GET | /api/admin/orders | admin | All orders |
| PUT | /api/admin/orders/:id/status | admin | placed, shipped, delivered, cancelled |
| GET | /api/admin/customers | admin | Customers with order totals |

## Database tables
`users` (with a `role` of customer or admin), `products`, `orders`, `order_items` (see `db.js`).
