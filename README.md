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

1. Settings: upload the bank and e-wallet QR codes, set account names, shop name and Messenger link.
2. Menu and recipes: prices, recipes and batch sizes are filled in. Prices are a pack (4 pieces for ₱140) plus a price per extra piece.
3. Ingredients: enter current stock in grams (eggs, graham crackers and marshmallows in pieces). Everything starts at 0.

## How customers pay

Customers scan the QR code, place the order, then send their payment screenshot and order number on Messenger. The seller matches the order number and approves the order, then messages the customer with the pickup or delivery time.

## Data

- Local: `data/store.json`, with uploaded QR images in `uploads/`. Back these up.
- Online: a Postgres database when `DATABASE_URL` (the database connection string) is set, since the host wipes local files on every restart.

## Online (Render)

`render.yaml` defines the web service and a free Postgres database. Pushes to `main` redeploy automatically.

- `DATABASE_URL`: filled in from the database by `render.yaml`.
- `ADMIN_PASSWORD` (optional): starting admin password. Without it, the first start prints a random one in the Render logs.

The free web service sleeps after 15 minutes idle, so the first visit after that takes 30 to 60 seconds. The free database expires 30 days after creation unless upgraded.
