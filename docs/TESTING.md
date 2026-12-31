# Verification

Install development dependencies with npm ci under Node 22.13 or later. Run npm run build, npm test and npm run test:hosting. Set PYTHON_BIN if Python 3 is not on PATH. The hosting test creates and cleans an independent temporary SQLite panel on loopback, installs an empty requirements file into a temporary venv and uses a disposable Python script and a plugin archive fixture. It does not use a real Discord token, send email or launch Minecraft.

For a visual check, test /auth/setup, /auth/login, /auth/register, /, /minecraft, /bots, /plugins, /support, /account, /admin, /admin/settings and the management tabs at desktop and phone widths.

For live acceptance, use a staging Linux host. Check the installer, PM2 restart, network routing, Java selection and game downloads, backups, the chosen Minecraft plugin versions, your Discord login and your SMTP configuration. Never use real customer data for testing.
