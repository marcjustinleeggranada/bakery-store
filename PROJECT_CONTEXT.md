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
- Pending (seller): upload QR codes, set shop name (placeholder "The Little Oven"), enter ingredient stock, change admin password.
- Pending (hosting): free database expires 2026-12-29. Upgrade or move data before then.
- Not yet tested: admin login on the live site.
