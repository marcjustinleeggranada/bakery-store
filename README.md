# Bakery ordering store

Customers order cookies, brownies, cheese rolls and donuts, pay by bank or e-wallet QR, and upload their payment screenshot.
The seller logs in at `/admin` to approve payments, see whether ingredients are enough for each order, and manage stock, menu and prices.

## Run it

Needs Node.js 22 or newer. No packages to install.

```
node server.js
```

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin (or click **Seller login** at the top or bottom of the shop)

The first start prints the admin password in the terminal. Change it under **Settings**.
Forgot it? Run `node server.js --reset-password` to print a new one.

## How the ingredient check works

Approved orders are checked oldest first against the stock on the **Ingredients** page.
Each order that can be made "reserves" its ingredients; ✔ means there is enough, **!** means something is short (the order card says what and by how much).
An order that can't be made doesn't reserve anything, so a later, smaller order can still get a ✔.
Clicking **Mark completed** deducts that order's ingredients from stock.

## Setup checklist for the seller

1. **Settings** → upload the bank and e-wallet QR codes, account names.
2. **Menu and recipes** → prices, recipes and batch sizes are filled in. Change them there if a recipe changes.
   Prices are set as a pack (e.g. 4 pcs for ₱140) plus a price for each extra piece.
3. **Ingredients** → enter how much of each ingredient she has (grams; eggs, graham crackers and marshmallows in pieces). Everything starts at 0.

## Data

Everything is stored in `data/store.json`; screenshots and images are in `uploads/`. Back these up.
Payment screenshots can only be viewed when logged in as admin.

## Online (Render)

The online copy runs on Render. It needs two settings (environment variables):

- `DATABASE_URL`: the Render Postgres connection string. With it set, orders, settings and uploaded images are saved in the database instead of local files.
- `ADMIN_PASSWORD` (optional): a starting password. Without it, the first start prints a random password in the Render logs.

Run locally without `DATABASE_URL` and it uses `data/store.json` as before (`npm install` once first).

## How customers pay

Customers scan the QR code, place the order, then send their payment screenshot and order number on Messenger (link set under **Settings**). The seller matches the order number and approves it.
