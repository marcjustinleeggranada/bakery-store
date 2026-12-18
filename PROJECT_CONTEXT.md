# Project context

## Summary
Online ordering site for a home bakery. Customers order and pay by QR (Quick Response) code; the seller approves payments and checks ingredient stock per order.

## Stack
- Node.js 22 `http` server, no framework (`server.js`)
- Storage: JSON file locally, Postgres online (`storage.js`)
- Plain HTML, CSS (Cascading Style Sheets) and JavaScript in `public/`
- Hosting: Render free web service and Postgres, Singapore region (`render.yaml`)

## Live site
- Shop and admin addresses: see the bakery-store service in the Render dashboard (kept out of this public repo)

## Session state (2026-12-18, walk-in orders)
- Added a Walk-in tab to the admin page, after Orders, for sales made in person. Each line has Box and Per pc chips, a stepper, an editable price (prefilled with the box price from `linePrice`) and the split with "N pcs from stock". Pieces short on ingredients are flagged on the line.
- New endpoint POST /api/admin/walkin (admin only). Payment is cash, bank or ewallet. Status is completed ("Handed over now") or approved ("To prepare"). Hidden products can be sold too. When the price was changed, the order item keeps `listPrice` next to `price`.
- Walk-in orders are normal orders with `source: 'walkin'`, customer name "Walk-in" unless one is typed, and no phone. They count in Sales, reserve ingredients while active, and show "Sold: Walk-in, in person" on the order card. Cash shows as `cash` in the `validation_sales` view.
- Stock deduction moved into `takeStock(o, now)` in server.js, used by the status change and by completed walk-in sales, so both deduct the same way.
- No data version change, no database table changes.

## Session state (2026-12-18, box pricing)
- Changed (seller's request): every full pack now counts as another box at the pack price, and only the pieces that don't fill a box are charged per piece. Example: Oatmeal Cookies, boxes of 4 for ₱140 and ₱35 a piece: 9 pieces are 2 boxes + 1 pc = ₱315. Before, everything past the first box was charged per piece.
- The server and the shop use the same math (`packSplit` and `linePrice` in server.js, `split` and `linePrice` in public/shop.js), so the shop total and the order total can't disagree.
- A product with no price per piece (0) is sold in whole boxes only: the shop steps by boxes and the server refuses other amounts. The Sampler is set up this way now.
- Shop menu: each product shows pack chips (Box, Per pc) that pick what + and − add, the line total, and the split ("2 boxes + 1 pc"). The bag shows the split too. The minimum order is still one box.
- New order items store `pack` (size, boxes, extra); the admin order cards and the tracking page show the split. Older orders have no `pack`, keep their stored prices and totals, and show only the piece count.
- Ingredient check is unchanged: it counts pieces, and the boxes ingredient is not in any recipe, so box stock is not deducted per order.
- Menu editor: the per-piece field is now "Per piece, for leftovers", with an explanation on the page. No data version change, no database table changes.

## Session state (2026-12-18, README)
- README now opens with a short client-facing summary (what the site does and its stack). The setup and seller sections below it are unchanged.
- Live shop and admin addresses and the voucher code were taken out of this file and the README, since the repo is public. The code itself still sits in `server.js`.

## Session state (2026-12-16, menu saves that didn't go through)
- Problem: the seller added a product and it did not save. Nothing new reached the database. Likely cause: admin logins were kept in server memory, and the free host puts the server to sleep after 15 minutes without visits and starts it again on the next visit (it restarted at 8:26 PM and 9:09 PM Manila time). After a restart her login was gone, Save menu got "Please log in again", and logging in reloaded the menu without her new product.
- Fixed: login cookies are now signed (expiry plus a signature made with a secret kept in the store record, sessionSecret, and the current password hash), so a restart no longer logs her out. Changing the password still logs out other devices. Logins made before this change end once.
- Fixed: the menu editor keeps unsaved changes in the browser and offers them back after a lost login, a reload or a closed tab. A bar at the bottom says when changes are not saved yet and has its own Save menu button. A failed save says "The menu was not saved" and why.
- Fixed: a product with no name now gives an error instead of being dropped without a word; an upload that is too large gets a clear message instead of a cut connection; a lost connection says so.

## Session state (2026-12-16, brownie cookies and adding products)
- Done: Brownie Cookies added from the seller's recipe costing app (base and crumb, 24 pieces a batch). Recipe for one batch: all-purpose flour 180 g, butter 120 g, dark chocolate 42.5 g, light brown sugar 125 g, white sugar 37.5 g, salt 2.5 g, baking soda 3 g, vanilla 1 g, oil 1.4 g (1.5 ml), egg 0.04 pcs (2 g of a 50 g egg).
- Brownie Cookies start hidden with a pack of 6 and no price. The seller sets the pack and price under Menu and recipes, then ticks "Show on the shop".
- Done: the Menu and recipes page has an Add product button, so the seller adds her own products (name, pack, price per extra piece, description, photo, recipe) without a code change. Products stay in the store record in the database, as before.
- The server refuses to show a product on the shop with a pack price of 0. Product photos are shrunk in the browser to at most 1200 px (JPEG) before upload.
- Data version 6: on first start, Brownie Cookies are added if no product with that id or name exists. Her other products, prices and orders are kept. No database table changes.
- Pending (seller): set the Brownie Cookies pack and price, then show it on the shop.

## Session state (2026-12-15, voucher)
- Done: one permanent voucher (code in `VOUCHERS` in `server.js`), 17% off the whole order. Customers enter it in step 3 of checkout; capital letters don't matter. The server checks the code again when the order is placed and rejects an unknown code.
- Done: each voucher order stores subtotal (price before the discount), voucher (code, percent, discount) and total (what the customer pays). Each item keeps its list price and gets netPrice, its share after the discount; the last item takes any centavo rounding so the items add up to the total.
- Sales use the discounted total everywhere: the Sales tab totals, graphs and projection, what sold (from netPrice), and a Voucher discounts figure when any order in the range used one. Order cards and the tracking page show the voucher and the amount taken off.
- Database: the Supabase view validation_sales now passes netPrice as the item price when an order has one. Orders without a voucher read the same as before. No table changes; data version stays 5.
- Older orders have no voucher fields and are read as full price.

## Session state (2026-12-12, order tracking and sales)
- Done: order statuses (Waiting for payment, Fully paid, Preparing, Ready for pickup, Out for delivery, Completed, Cancelled), an All tab and search in the admin Orders page. Status ids "unapproved", "approved", "rejected" and "completed" are kept from the first version.
- Done: reference numbers (LN- plus 6 characters) on every order, shown on the confirmation, and a public tracking page at /track (status, steps, items, total only).
- Done: Sales tab with range totals, a daily or monthly graph, what sold, a yearly projection (28-day daily average times days in each month, optional monthly growth) and a past sales list for totals from before the site.
- Data version 5: on first start, existing orders get a reference number and a status history; the store record gains pastSales. No database table changes.
- Pending (seller): add past sales from the old sales app so the projection has more history.

## Session state (2026-12-12, hosting)
- Done: menu with pack pricing, checkout (name, number, notes), Messenger screenshot step, admin approval queue, ingredient check, recipe and stock editor, online deploy.
- Done: shop name "Love, Nam" with logo, GoTyme and GCash QR codes with a save button, stock loaded from the seller's count, chocolate merged into one "Dark chocolate" ingredient, graham crackers and marshmallows tracked in grams (7 g per piece).
- Stock coverage at load: oatmeal 13 pcs (cornstarch), s'mores 25 pcs (all-purpose flour), brownies 0 pcs (no icing sugar), cheese rolls 46 pcs (cheese), donuts 6 pcs (cornstarch).
- Pending (seller): confirm 7 g per graham cracker and marshmallow, buy icing sugar for brownies, change admin password.
- Done (hosting, 2026-12-12): data moved from the free Render database bakery-store-db to the Supabase project bakery-store (ap-southeast-1, Postgres 17). The store record matched on both databases before the switch (2 orders, next order no. 1003, no images). Row Level Security is on for app_store and app_images; the site connects as the table owner, so it is not blocked.
- Hosting settings: DATABASE_URL is the Supabase Session pooler string and PGSSL is require, both set in the Render dashboard. render.yaml no longer defines a Render database.
- Old database: bakery-store-db stays as a read-only fallback until Render suspends it on 2026-12-29; it is no longer written to.
- Watch: a free Supabase project pauses after about a week with no database activity. Resume it from the Supabase dashboard if the site stops loading data.
- Not yet tested: admin login on the live site.
- Repo maintenance (2026-12-12): local git author set to the owner, no tool trailers in commits.
