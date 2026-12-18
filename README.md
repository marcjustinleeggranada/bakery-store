# Home Bakery Ordering Site

An online ordering site built for a real home bakery in the Philippines. Customers order cookies, brownies, cheese rolls and donuts, pay by bank or e-wallet QR (Quick Response) code, and track their order with a reference number. The seller runs the shop from one admin page.

## What it does

- Shop with packs and per-piece prices, a checkout with a discount code, and order tracking that never shows customer details
- Admin page to confirm payments and move orders through 7 statuses
- Walk-in tab to record in-person sales (cash, bank or e-wallet) with the same box pricing, an editable price and the ingredient check
- Ingredient check: paid orders reserve stock oldest first, and the page shows what is short and by how much
- Sales totals, a daily sales graph and a yearly projection from the last 28 days of sales
- Menu editor for products, photos, prices and recipes

## Stack

Node.js 22 with no framework, plain HTML, CSS (Cascading Style Sheets) and JavaScript, PostgreSQL on Supabase, hosted on Render.

## Run it

Needs Node.js 22 or newer.

```
npm install
node server.js
```

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin (or **Seller login** at the top or bottom of the shop)
- Order tracking: http://localhost:3000/track

The first start prints the admin password in the terminal. Change it under Settings.
Forgot it? `node server.js --reset-password` prints a new one.

## Order statuses

Waiting for payment, Fully paid, Preparing, Ready for pickup, Out for delivery, Completed, Cancelled.
Each order card has a button for the usual next step and a list to pick any status.
Moving an order to Completed takes its ingredients out of stock once; moving it out of Completed puts them back.

## Order tracking

Every order gets a reference number like `LN-7K3QXP` (letters and digits, no 0, O, 1 or I). The order confirmation shows it with a tracking link.
The tracking page shows the order's status, its steps with times, the items and the total. It never shows the customer's name, number or notes. Lookups are limited to 30 per 10 minutes per visitor.

## Sales and projection

The Sales tab counts every order from Fully paid onward, by the day it was placed (Philippine time).
- Totals for 7 days, 2 weeks, 30 days, 90 days or 12 months, with the change from the period before, number of sales, average sale and best day.
- A graph of sales by day (by month for 12 months) and a table of what sold.
- Projection for a chosen year: months already over show actual sales; the rest use the average sales per day from the last 28 days (or since the first sale), times the days in each month, with an optional growth rate per month.
- Past sales: add totals from before the site (a date range, amount and number of sales). They are spread evenly over those dates and count in the totals, graphs and projection.

## Voucher

The shop has one permanent voucher for 17% off the whole order. Customers type it in checkout step 3 (capital letters don't matter) and the order and payment amount update before they pay.
The server checks the code again when the order is placed. The order keeps its subtotal, the voucher and the discount, and its total is the amount after the discount, so every sales figure counts what the customer paid.
To change the code or the percent, edit `VOUCHERS` in `server.js`.

## Ingredient check

Paid orders that are not completed yet (Fully paid, Preparing, Ready for pickup, Out for delivery) are checked oldest first against the stock on the Ingredients page.
Each order that can be made reserves its ingredients. A check mark means there is enough; "!" means something is short, and the order card says what and by how much.
An order that cannot be made reserves nothing, so a later, smaller order can still get a check mark.
Mark completed deducts that order's ingredients from stock.

Example: oats for one oatmeal batch (8 pieces) and three paid orders of 4 pieces each give check, check, "!".

## Seller setup

1. Settings: the GoTyme (bank) and GCash (e-wallet) QR codes, account name, shop name and Messenger link are filled in. Replace a QR code there if it changes.
2. Menu and recipes: prices, recipes and batch sizes are filled in. Prices are a pack (4 pieces for ₱140) and a price per piece. Every full pack counts as another box at the pack price, and leftover pieces are charged per piece, so 9 pieces are 2 boxes + 1 pc (₱315). A price per piece of 0 sells whole boxes only.
   Press **Add product** to add a new item, fill in its name, pack, prices, description, photo and recipe, tick **Show on the shop**, then press **Save menu**. A product can't be shown with a pack price of 0. Untick **Show on the shop** to hide an item without losing it.
   Brownie Cookies are added hidden with no price; set the pack and price there before showing them.
3. Ingredients: stock is loaded from the 2026-11-30 count. Amounts are in grams except eggs and boxes (pieces). Graham crackers and marshmallows are counted at 7 g per piece in the s'mores recipe.
4. Walk-in: record a sale made in person. Add products, step by box or by piece, change the price if you gave a discount, pick how they paid, then **Save walk-in sale**. **Handed over now** saves it as completed and takes the ingredients from stock right away. **To prepare** saves it as fully paid so it waits in Orders like a shop order.

## How customers pay

Customers scan the QR code, place the order, then send their payment screenshot and order number on Messenger. The seller matches the order number and marks the order fully paid, then messages the customer with the pickup or delivery time.

## Data

- Local: `data/store.json`, with uploaded QR images in `uploads/`. Back these up.
- Online: a Postgres database when `DATABASE_URL` (the database connection string) is set, since the host wipes local files on every restart.

## Online (Render)

`render.yaml` defines the web service. The data lives in a free Supabase Postgres project (Singapore region). Pushes to `main` redeploy automatically.

- `DATABASE_URL`: the Supabase Session pooler connection string, set in the Render dashboard. Render cannot reach Supabase's direct connection address.
- `PGSSL`: `require`, since Supabase only accepts encrypted connections.
- `ADMIN_PASSWORD` (optional): starting admin password. Without it, the first start prints a random one in the Render logs.

The free web service sleeps after 15 minutes idle, so the first visit after that takes 30 to 60 seconds. A free Supabase project pauses after about a week with no database activity; resume it from the Supabase dashboard if that happens.
