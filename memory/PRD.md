# Tableside — Multi-Restaurant iPad Service Request Platform

## Original problem statement
Build a professional, modern, web-based SaaS platform that allows me, the platform owner, to provide restaurant table-service software to multiple restaurants. (Full brief: master admin dashboard; restaurant management dashboard; customer iPad interface with branded menu + water/condiments/napkins/cutlery/waiter/bill/custom requests and status tracking; staff iPad with real-time requests, audible alerts, filters, highlighted bills; strict multi-tenant isolation; device registration with restaurant ID, device ID, table number; no payments/checkout; restaurants cannot edit menus.)
User choices: login with ID number + password; owner = goncaloc007@gmail.com; later: "don't want it too fancy, straight up simple" → plain light mode.

## Architecture
- FastAPI (`/app/backend/server.py`) + MongoDB (collections: admins, restaurants, categories, menu_items, tables, devices, requests, files, login_attempts, meta)
- Custom JWT + bcrypt auth. Roles: admin (email+password), restaurant (6-digit Restaurant ID + password, password_version revokes tokens), device (paired via single-use 6-char code; token_version revokes)
- Real-time: WebSocket `/api/ws?token=` with in-process hub (staff scope = all, customer scope = own table) + 15–20s polling fallback; open sockets are closed on password reset / suspension / device changes
- Images: Emergent object storage, served publicly via `/api/files/...`
- Frontend React: `/admin`, `/restaurant`, `/device` (pair → customer or staff UI), light theme, Figtree font

## Implemented (2026-12-10)
- Owner console: restaurants list + stats, create (credentials dialog), edit profile/logo/currency/brand colour, status active/inactive/suspended, reset password, menu categories/items CRUD with image upload + availability, tables (range input), customer/staff iPad registration, pairing codes, new code/disable/delete, online status, Guided Access setup guide
- Restaurant dashboard: live request board (new/accepted/in progress, completed, cancelled), filters, sound alerts, read-only menu, tables & iPad online status
- Customer iPad: branded menu, cart + note, service dialogs, "Your request has been sent!" overlay, My requests with status progress
- Staff iPad: same live board full-screen, bill cards highlighted amber
- Seeded labeled sample restaurant "Maison Demo (sample)" (ID 100001)
- Tested end-to-end by testing agent (iteration_1); fixed WS revocation, lockout keys (now IP+identifier), blocked-device retry, minor UI
- 2026-12-10: Restaurant dashboard "Menu & Table Order" tab — staff pick a table, tap +, Table Order list, Order notifies the desk (POST /api/staff/requests, marked "placed by staff"); table iPad ordering unchanged. Tested (iteration_2).
- 2026-12-10: Restaurant dashboard simplified to menu-only (Live requests and Tables & iPads tabs removed; live board remains on staff iPad) + "Request waiter" button for the chosen table.
- 2026-12-11: Requests simplified to Waiting → Delivered (one-tap check-off on staff iPad; customer sees Waiting/Delivered). Per-restaurant menu appearance Light/Dark (owner Profile & account → applies to table iPads + restaurant dashboard). Tested (iteration_3).
- 2026-12-11: Removed open-requests counts from owner console; default currency CAD for new restaurants; Delete restaurant in Profile & account (must type the Restaurant ID; POST /api/admin/restaurants/{id}/delete removes menu, tables, iPads, requests).
- 2026-12-11: Home page shows Owner console / Restaurant dashboard / Order Desk (/desk: restaurant sign-in → live board of all orders); "Set up this iPad" link removed (/device still works). Restaurant dashboard hides Restaurant ID; table set/changed only after entering the Restaurant ID (POST /api/staff/verify-code, stored per browser). Home button top-right after sign-in. Instant kick-out on WS 4401. Tested (iterations 4–5).
- 2026-12-11: Order Desk receipts restyled (receipt-like, lightly modern; oldest first). Menu page: Home removed, Sign out in footer and requires Restaurant ID; table is typed (not picked) after entering Restaurant ID.
- 2026-12-11: Owner console Settings page (/admin/settings): personal Light/Dark appearance (per browser), display name (PUT /api/admin/me), change password (POST /api/admin/change-password; DB password wins over ADMIN_PASSWORD env after change).
- 2026-12-11: New-restaurant dialog: preset + custom menu categories, Number of tables (creates 1..N). Menu page table chosen from a grid of the restaurant's tables after Restaurant ID. Order Desk Menu tab with per-item "Sold out" switch (PATCH /api/staff/items/{id}); sold-out items show greyed with SOLD OUT badge on customer menus and can't be ordered; live via WS "menu.updated". Tested (iteration_6).
- 2026-12-11: Owner restaurants list: removed stat boxes and iPads column; shows ID number and the restaurant password (stored encrypted with PASSWORD_ENC_KEY, shown to owner only, eye toggle + copy). Restaurants created before this show "Reset password to see it".
- 2026-12-11: Order Desk shows the Restaurant ID as plain text ("ID: 100001") beside the Orders | Menu tabs.
- 2026-12-11: Menu "Other" tab: removed Water and Call waiter (Request waiter button is above); Request the bill is now first.
- 2026-12-11: Added "Takeout container" request (type `container`, with How many?) to the menu Other tab.
- 2026-12-11: Menu dish cards are now compact rows: photo on the left, name/description/price on the right; dishes without a photo show a soft plate/glass placeholder so rows line up.
- 2026-12-11: Menu restyled with glass buttons (glass / glass-tint / glass-ink in App.css), soft tinted background, press/hover spring feedback, entrance animations; light + dark. Tested (iteration_7).
- 2026-12-11: Tapping Order opens a receipt titled "Request" (items, qty, prices, note, total) with Back / Request; Request sends it to the desk.
- 2026-12-11: Kids section on menu (category kind `kids`; tabs Food, Kids, Drinks, Other); kids items count as Food on the desk. Dishes without a photo show no image box. Tested (iteration_8).
- 2026-12-11: Cart button renamed Order -> Request; menu opens on first tab with items; new categories go to the end of the list.
- 2026-12-11: Removed brand colours. Buttons/logo follow the theme only (--btn/--btn-fg: black in light mode, white in dark mode). Brand colour inputs removed from New restaurant and Profile; red kept only for SOLD OUT.
- 2026-12-11: Add-dish + buttons: white in light mode, black in dark mode. Vegan toggle on dishes (ItemIn.vegan); green leaf beside the title on the menu and owner list. Tested (iteration_10).
- 2026-12-11: Order Desk cancel (X) now opens an in-app confirm dialog ("Keep it" / "Yes, cancel") instead of the browser popup.
- 2026-12-11: Removed blurry drop shadows from all menu buttons (glass, glass-tint/ink, add-btn); light glass buttons get a thin grey border instead.
- 2026-12-11: Order Desk cards: table number is plain bold text (black in light, white in dark), no black box/border.
- 2026-12-11: Order Desk tabs (Orders/Menu and Waiting/Delivered/Cancelled): selected tab is white with black text on a light grey track (light mode); others grey text. Customer menu unchanged.
- 2026-12-11: Order Desk Menu tab: "Mark all available (N sold out)" button (POST /api/staff/items/all-available) clears every sold-out item at once and updates all screens live.
- 2026-12-11: Order Desk dark mode: selected tabs and Mark all available button are dark grey with white text (mirror of light mode's white buttons).
- 2026-12-11: Order Desk "Tables" tab: waiters add their name + tap their tables (one waiter per table; taking a table moves it). Saved waiters show as a simple line "Name · Tables 1, 2" with a pencil to edit name/tables or delete. New orders store waiter_name; desk cards show "Table N · Waiter" and the toast includes the name. API: /api/staff/waiters (POST/PUT/DELETE), waiters in /staff/overview. Tested (iteration_11), stale-row bug fixed.
- 2026-12-11: Menu "Waiting" panel under the cart: read-only list of the table's open orders/requests, removed live when the desk marks Delivered/Cancelled; more orders can still be added. Tested (iteration_12).
- 2026-12-11: On iPad/desktop widths (lg+), the menu (left) and Table Order/Waiting (right) scroll independently; phones keep normal page scroll.
- 2026-12-11: Order Desk Tables tab: table number buttons are one swipeable row (scroll left/right) instead of wrapping onto many lines.

















- 2026-12-10: Temporary password-free entry ("Enter without password" on /admin/login and /restaurant/login), controlled by QUICK_ACCESS="true" in backend/.env (endpoints /api/auth/quick-access, /api/auth/quick/admin, /api/auth/quick/restaurant). Turn off before going live.

## Backlog
- P1: Multi-instance real-time (Redis pub/sub) when scaling beyond one backend process
- P1: Request transition rules, daily auto-archive of old requests
- P2: Per-restaurant analytics (response times), multi-language menus, owner 2FA

## Next tasks
- User review of the simple design and flows
