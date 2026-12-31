# RoyalHost migration notes

This release uses the Node.js single-node schema from the supplied project. The default database for a new installation is SQLite. The Express backend serves React from frontend/royal, the classic client from frontend/public/assets, and EJS administrator templates from backend/src/views/admin. It runs native Java and Python processes. See README.md for runtime and trust restrictions.

## Moving from the supplied Node.js panel

1. Stop all hosted services and the panel. Keep a complete rollback copy of the old installation, private environment, storage tree and database, including any paths configured outside the app directory.
2. Extract this release separately. Copy the backed-up environment and storage to a staging instance. Update paths and point it at a cloned database. For MariaDB or MySQL explicitly set DB_CONNECTION=mysql and ALLOW_SQLITE_DEV_FALLBACK=false.
3. Install the production dependencies with npm ci --omit=dev. Run npm start on an isolated port. Startup applies migrations and adds the Python bot template, support ticket table and missing settings.
4. Verify administrator access, owners, servers, allocations, scheduled tasks and backups. Existing company names are preserved. Change the panel name in Branding & Settings.
5. Only after a successful test, schedule the changeover. Keep the previous panel offline while this one is running against its database. Do not start both against the same server files or game ports.

This procedure covers the original Node.js project. PHP and Wings installations use a different runtime and need separate migration planning.
