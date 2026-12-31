# RoyalHost V2

Minecraft Java and Python bot hosting for one trusted machine. Discord · **kinggamer.xyz**

## Install on a Linux VPS

Start with an extracted copy of this release in a dedicated directory. Use a dedicated unprivileged Linux account. The interactive installer uses the current release, installs missing prerequisites and starts the panel with PM2. Package installation may need sudo. The default port is 3000.

```bash
cd RoyalHost
bash royallhost-v2.sh
```

Choose **01** to install. Enter a port, administrator email, username and a new password. Run **bash royallhost-v2.sh status** to check the process. **bash royallhost-v2.sh preview** only prints the menu. The older **install.sh** and **installer.sh** names launch the same V2 menu. The compiled web interface is already included.

Use a reverse proxy with HTTPS for remote access and set APP_URL in .env to your public address. Restrict the panel port to trusted networks. To use an existing panel database, preserve your original .env, database and storage, make a complete offline backup, stop the old service and test this release on a copy first. Do not run a fresh installation over your data.

## Run locally

Use Node.js 22.13+ with npm, Python 3 with venv and pip, and a Java runtime compatible with the selected Minecraft version. Node 24 was used in testing. From this folder run the following in a terminal.

```bash
npm ci
npm run build
npm start
```

For local-only use, copy .env.example to .env and set BIND_HOST=127.0.0.1 before startup. Complete first-admin setup at http://127.0.0.1:3000/auth/setup before exposing the app. With no users, the first visitor can create the administrator. SQLite is the default. Set PYTHON_BIN and DEFAULT_JAVA_PATH to absolute executable paths if the correct runtimes are not on PATH. For MySQL use DB_CONNECTION=mysql and configure the database credentials before running.

## Customize

- Open **Admin Panel → Branding & Settings**. Change Panel Name, logo, favicon, login and dashboard artwork, accent, labels, welcome text, Discord handle, public Minecraft hostname, public registration, two-factor policy and external links. Select **Save Changes**. Uploaded image files can be PNG, JPEG or WebP up to 4 MB. Clearing an image field restores the built-in asset.
- Use **Admin Panel → Users** and **Servers & Bots** to manage accounts, ownership, limits and suspension. Changing ownership gives the new owner access to the service files and the ability to run code with its configured secrets.
- To send reset links, set SMTP_URL, MAIL_FROM and APP_URL in .env, then restart. Without mail, the login form directs people to your Discord contact.
- Support tickets and admin responses are stored locally. Set a knowledge base, support link or external billing portal if available. Members can open the configured billing portal or contact support to arrange payment.
- The optional classic interface is available with ?classic=1. The original theme catalog only affects classic views. The new client source lives in frontend/royal. Rebuild with npm run ui after editing it.

## Member orders

1. New members see Dashboard, Settings, Support and Billing. The **Buy Hosting** button opens Billing. Choose a service and send the order number for review. Keep payment details out of the panel.
2. Open **Admin Panel → Service Orders**. Check the member and reference against your payment records. Approve only trusted accounts. Set RAM and storage in MB and choose a Paper version for Minecraft. Decline a request or revoke an unused approval here.
3. The member gets **Create Server** or **Create Bot** on Dashboard and Billing. Each approval is tied to that account and service type and can be used once. Minecraft requires EULA acceptance and a free port under **Admin Panel → Allocations**. If no port is free, the approval remains available.
4. After creation, the dashboard shows the member’s accessible services, logs and usage. Minecraft tools appear inside Minecraft Servers. Plugin Manager appears for compatible server software. Members with both types can switch the console between them. Administrators can also assign an existing service or create one directly through the Admin Panel.

Payments and refunds happen outside this panel. Approval is manual. No receipt validation, automatic charge or subscription renewal is included. The panel creates its order table on startup. See the operating limits before approving any member.

## Minecraft

1. As an admin, choose **Admin Panel → Create Server**. Pick the owner, version, port and software. Review the Minecraft EULA at https://www.minecraft.net/eula before proceeding. The included installer writes eula=true when it installs game software.
2. Review progress in **Console**. Open the assigned game port in your host network and set the public game hostname in Branding if the panel uses a different domain.
3. For Paper, Purpur, Folia or Spigot, stop the server and open **Plugins**. Search Modrinth inside the panel, open **View versions**, select a compatible release and choose **Install plugin**. Install required dependencies separately. You can also upload a compatible trusted JAR up to 32 MB with a plugin.yml or paper-plugin.yml descriptor. Start the server to load it. Disabling renames the JAR and preserves data. Deleting removes the plugin file only.
4. Back up files before reinstalling, changing versions or restoring a world.

### Plugin Manager

The catalog uses [Modrinth search](https://docs.modrinth.com/api/operations/searchprojects/) and [project versions](https://docs.modrinth.com/api/operations/getprojectversions/). The host needs outbound HTTPS to api.modrinth.com and cdn.modrinth.com. Downloads must match the published SHA-512 value, the server software and the exact game version. The panel reads the installed version from .mc-version or uses the configured Minecraft version. If the version is still unknown, finish installing or choose a specific version. For a manual JAR upgrade, keep the game version in sync. Review plugins before installing them. Checksums cannot establish whether a plugin is trustworthy.

### Player Manager

Open **Players** to read saved player names, whitelist, operators and bans. Start Minecraft and press **Refresh** to request the online list. Select a player or enter a Java username. Choose a moderation, whitelist, operator or game mode action and confirm. Check Console for the result. This requires console permission. The live list uses the English Minecraft list response. A customized server response may leave the list unavailable.

### Subdomains

Open **Subdomains** on a Minecraft server as the owner or administrator. Each server has one saved address.

- For a member-owned domain, leave the Minecraft subdomain suffix empty. Enter a full name such as play.example.com and the public server target. Copy both DNS records into the domain's DNS provider with proxying disabled. Use **Verify DNS** after propagation. Removing a manual reservation leaves external DNS records untouched.
- To offer addresses under your domain, set **Public game hostname or IPv4** and **Minecraft subdomain suffix** in **Admin Panel → Branding & Settings**. Use a dedicated suffix such as mc.example.com. Members choose an available label. The panel builds an A or CNAME record plus a Java SRV record for the assigned port. Ensure the public game port reaches the server.
- For automatic [Cloudflare DNS](https://developers.cloudflare.com/api/dns/records/methods/create/), configure a dedicated suffix and target, then set ROYAL_DNS_ZONE_ID and ROYAL_DNS_API_TOKEN in the host's private .env and restart. Use a token limited to DNS editing for that zone. This is separate from the installer’s panel tunnel. New managed reservations publish both records. Retry publishing after interrupted setup. Remove the managed address before changing the primary port or deleting the server. The panel only removes records tagged for that server. Keep the credentials available until managed records are removed.
- **Use manual DNS if hosting code you do not trust.** Hosted processes share the panel's operating system account and could access files containing DNS credentials. DNS verification checks record resolution. A successful check does not test game connectivity.

## Python and Discord bots

1. As an admin, choose **Admin Panel → Create Bot**. A bot has no Minecraft port. The template includes bot.py and requirements.txt.
2. For the Discord starter, open **Settings**, save the Discord bot token and choose **Install Requirements**. The token is provided as DISCORD_TOKEN. Never paste it into a ticket, command or source file.
3. For your own code, upload it to **Files**, replace requirements.txt, and set the root Python entry file in **Settings**. Stop the bot before installing requirements. A Python environment is created under storage/bots for each bot. Standard-library scripts also work without a virtual environment.
4. Start the bot and check **Logs**. Online indicates that the process is running. Use the bot’s own log messages to verify Discord connectivity.

## Operating limits

This is a single-node process manager. Java servers, plugins, Python scripts and pip installers run under the panel account. A Python virtual environment separates packages only. Code can read other data accessible to that operating system account. **Use only trusted operators and trusted code.** Do not offer untrusted public tenants access to this installation. The supplied panel does not enforce container isolation, hard CPU or disk quotas, or per-bot memory limits. Java heap limits are applied by the launcher. Process metrics rely on Linux /proc.

Registration creates ordinary accounts with no services. Admins can assign services or approve individual member orders. Database records in the client store connection information. The original panel does not create a remote MySQL database or database user. Provision those separately. SSH key storage does not run an SSH or SFTP daemon.

Keep .env, storage/.panel-secrets.json, storage/bots, storage/branding, server data and external database backups private. Bot tokens are stored on disk outside normal service archives. Protect the storage directory and backups. Individual service backups cover service files only.

## Maintenance

Stop hosted processes before upgrades. To refresh from a new extracted release, run the following from the installed folder.

```bash
ROYAL_RELEASE_DIR=/path/to/new/RoyalHost bash royallhost-v2.sh update
```

This backs up local data under ~/.royalhost-backups and refreshes dependencies before restarting. Back up external databases separately. Without a release path it refreshes the installed files. The installer does not pull code from a third-party fork. Option 04 removes the installation and its local data after confirmation.

Run **npm test** for the unit suite and **npm run test:hosting** for isolated SQLite integration checks. See [artwork notes](ARTWORK.md) for asset locations and prompts. Upstream copyright and permission notices are preserved in [LICENSE](LICENSE).
