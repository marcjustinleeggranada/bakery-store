# Bakery ordering store

Customers order cookies, brownies, cheese rolls and donuts, pay by bank or e-wallet QR (Quick Response) code, and send the payment screenshot on Messenger.
The seller logs in at `/admin` to approve payments, check whether ingredients cover each order, and manage stock, menu and prices.

## Run it

Needs Node.js 22 or newer.

```
npm install
node server.js
```

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin (or **Seller login** at the top or bottom of the shop)

The first start prints the admin password in the terminal. Change it under Settings.
Forgot it? `node server.js --reset-password` prints a new one.

## Ingredient check

Approved orders are checked oldest first against the stock on the Ingredients page.
Each order that can be made reserves its ingredients. A check mark means there is enough; "!" means something is short, and the order card says what and by how much.
An order that cannot be made reserves nothing, so a later, smaller order can still get a check mark.
Mark completed deducts that order's ingredients from stock.

Example: oats for one oatmeal batch (8 pieces) and three approved orders of 4 pieces each give check, check, "!".

## Seller setup

1. Settings: the GoTyme (bank) and GCash (e-wallet) QR codes, account name, shop name and Messenger link are filled in. Replace a QR code there if it changes.
2. Menu and recipes: prices, recipes and batch sizes are filled in. Prices are a pack (4 pieces for ₱140) plus a price per extra piece.
3. Ingredients: stock is loaded from the 2026-11-30 count. Amounts are in grams except eggs and boxes (pieces). Graham crackers and marshmallows are counted at 7 g per piece in the s'mores recipe.

## How customers pay

Customers scan the QR code, place the order, then send their payment screenshot and order number on Messenger. The seller matches the order number and approves the order, then messages the customer with the pickup or delivery time.

## Data

- Local: `data/store.json`, with uploaded QR images in `uploads/`. Back these up.
- Online: a Postgres database when `DATABASE_URL` (the database connection string) is set, since the host wipes local files on every restart.

## Online (Render)

`render.yaml` defines the web service. The data lives in a free Supabase Postgres project (Singapore region). Pushes to `main` redeploy automatically.

- `DATABASE_URL`: the Supabase Session pooler connection string, set in the Render dashboard. Render cannot reach Supabase's direct connection address.
- `PGSSL`: `require`, since Supabase only accepts encrypted connections.
- `ADMIN_PASSWORD` (optional): starting admin password. Without it, the first start prints a random one in the Render logs.

The free web service sleeps after 15 minutes idle, so the first visit after that takes 30 to 60 seconds. A free Supabase project pauses after about a week with no database activity; resume it from the Supabase dashboard if that happens.
