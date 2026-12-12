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

## Session state (2026-12-12)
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
