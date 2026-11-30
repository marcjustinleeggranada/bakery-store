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

## Session state (2026-11-30)
- Done: menu with pack pricing, checkout (name, number, notes), Messenger screenshot step, admin approval queue, ingredient check, recipe and stock editor, online deploy.
- Done: shop name "Love, Nam" with logo, GoTyme and GCash QR codes with a save button, stock loaded from the seller's count, chocolate merged into one "Dark chocolate" ingredient, graham crackers and marshmallows tracked in grams (7 g per piece).
- Stock coverage at load: oatmeal 13 pcs (cornstarch), s'mores 25 pcs (all-purpose flour), brownies 0 pcs (no icing sugar), cheese rolls 46 pcs (cheese), donuts 6 pcs (cornstarch).
- Pending (seller): confirm 7 g per graham cracker and marshmallow, buy icing sugar for brownies, change admin password.
- Pending (hosting): free database expires 2026-12-29. Upgrade or move data before then.
- Not yet tested: admin login on the live site.
