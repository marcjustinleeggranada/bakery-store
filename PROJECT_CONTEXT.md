# Project context

## Summary
Online ordering site for a home bakery. Customers order and pay by QR (Quick Response) code; the seller approves payments and checks ingredient stock per order.

## Stack
- Node.js 22 `http` server, no framework (`server.js`)
- Storage: JSON file locally, Postgres online (`storage.js`)
- Plain HTML, CSS (Cascading Style Sheets) and JavaScript in `public/`
- Hosting: Render free web service and Postgres, Singapore region (`render.yaml`)

## Live site
- Shop: https://bakery-store-8ihd.onrender.com
- Admin: https://bakery-store-8ihd.onrender.com/admin

## Session state (2026-12-10)
- Done: menu with pack pricing, checkout (name, number, notes), Messenger screenshot step, admin approval queue, ingredient check, recipe and stock editor, online deploy.
- Done: shop name "Love, Nam" with logo, GoTyme and GCash QR codes with a save button, stock loaded from the seller's count, chocolate merged into one "Dark chocolate" ingredient, graham crackers and marshmallows tracked in grams (7 g per piece).
- Stock coverage at load: oatmeal 13 pcs (cornstarch), s'mores 25 pcs (all-purpose flour), brownies 0 pcs (no icing sugar), cheese rolls 46 pcs (cheese), donuts 6 pcs (cornstarch).
- Pending (seller): confirm 7 g per graham cracker and marshmallow, buy icing sugar for brownies, change admin password.
- Pending (hosting): free database bakery-store-db (dpg-dc63atff3r2c738q9hk0-a, Singapore, Postgres 17) expires 2026-12-29 at 14:23 UTC (22:23 Manila). Status on 2026-12-10: available, not suspended. Upgrade it or move data to another Postgres before then (see Database plan below).
- Database plan:
  1. Decide between upgrading this instance on Render (keeps DATABASE_URL and render.yaml unchanged) or moving to a new Postgres host.
  2. Take a backup with pg_dump from the current database (the Render dashboard shows the external connection string; the IP allow list is empty, so the connection may need to be allowed first).
  3. Restore into the new database and check the orders, stock and menu pages on a staging run before switching.
  4. Update DATABASE_URL on the web service if the host changes, then redeploy and confirm /api/shop responds.
  5. Keep the backup file outside the repo.
- Not yet tested: admin login on the live site.
- Repo maintenance (2026-12-10): local git author set to the owner, no tool trailers in commits.
