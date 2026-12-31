// Integration tests run against a temporary SQLite panel on loopback.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import 'tsx/esm';
const { generateTotpCode } = await import('../backend/src/utils/totp.ts');
const root = mkdtempSync(path.join(os.tmpdir(), 'royalhost-'));
const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const port = socket.address().port;
socket.close();
const url = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, ['scripts/start.mjs'], {
    env: {
        ...process.env,
        BIND_HOST: '127.0.0.1',
        PORT: String(port),
        APP_URL: url,
        DB_CONNECTION: 'sqlite',
        SQLITE_PATH: path.join(root, 'db.sqlite'),
        STORAGE_DIR: root,
        SERVERS_DIR: path.join(root, 'servers'),
        BACKUPS_DIR: path.join(root, 'backups'),
        LOGS_DIR: path.join(root, 'logs'),
        SMTP_URL: '',
        SESSION_COOKIE_NAME: 'rh_test',
        ROYAL_DNS_ZONE_ID: '',
        ROYAL_DNS_API_TOKEN: '',
    },
    stdio: 'inherit',
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
    for (let i = 0; i < 50; i++) {
        if (await fn()) return;
        await wait(240);
    }
    throw Error('Timeout: ' + fn.toString());
}
function session() {
    const cookies = {};
    return async (route, data, expect = 200, method = data === undefined ? 'GET' : 'POST') => {
        const form = data instanceof FormData || data instanceof URLSearchParams;
        const r = await fetch(url + route, {
            redirect: 'manual',
            method,
            headers: {
                Cookie: Object.entries(cookies)
                    .map(([k, v]) => k + '=' + v)
                    .join('; '),
                'X-CSRF-Token': cookies['XSRF-TOKEN'] || '',
                Accept: 'application/json',
                ...(form ? {} : { 'Content-Type': 'application/json' }),
            },
            body: form ? data : JSON.stringify(data),
        });
        for (const c of r.headers.getSetCookie()) {
            const [k, v] = c.split(';')[0].split('=');
            cookies[k] = v;
        }
        const text = await r.text();
        assert.equal(r.status, expect, route + ' ' + r.status + ' ' + text.slice(0, 180));
        if (r.status === 302) return r.headers.get('location');
        return r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
    };
}
const password = crypto.randomUUID(),
    profile = {
        username: 'operator',
        email: 'operator@example.invalid',
        password,
        password_confirmation: password,
    };
const a = session(),
    user = session();
try {
    await until(async () => {
        try {
            return (await fetch(url + '/healthz')).ok;
        } catch {
            return false;
        }
    });
    await a('/auth/setup');
    await a('/auth/setup', profile);
    await user('/auth/register');
    await user('/auth/register', {
        ...profile,
        username: 'member',
        email: 'member@example.invalid',
        root_admin: 1,
    });
    await user('/admin', undefined, 403);
    const newMC = await a('/admin/servers/new'),
        newPy = await a('/admin/servers/new?type=python');
    const egg = (html) => html.match(/name="egg_id" required><option value="(\d+)"/)[1];
    const mcPage = await a(
        '/admin/servers/new',
        {
            name: 'Test Server',
            owner_id: 1,
            allocation_id: 1,
            egg_id: egg(newMC),
            skip_scripts: '1',
            minecraft_version: '1.21.8',
        },
        302,
    );
    const botPage = await a('/admin/servers/new', { name: 'Test Bot', owner_id: 1, egg_id: egg(newPy) }, 302);
    const mc = mcPage.split('/')[2],
        py = botPage.split('/')[2];
    const server = '/api/client/servers/' + py,
        bot = '/api/hosting/' + py,
        plugins = '/api/hosting/' + mc + '/plugins';
    assert.equal((await a('/api/client')).data.length, 2);
    assert.equal((await user('/api/client')).data.length, 0);
    await user(bot + '/python', undefined, 403);
    await user(plugins, undefined, 403);
    await a(bot + '/plugins', undefined, 400);
    await a('/admin');
    await a('/admin/users/view/1');
    await a('/admin/servers/view/2');
    console.log('PASS admin views, registration, permissions, both service types');
    const zip = new AdmZip();
    zip.addFile('plugin.yml', Buffer.from('name: Fixture\nversion: 1.0\nmain: test.Fixture'));
    const jar = new FormData();
    jar.append('jar', new Blob([zip.toBuffer()]), 'Fixture.jar');
    await a(plugins, jar, 204);
    await a(plugins, jar, 400);
    await a(plugins + '/manage', { action: 'disable', file: 'Fixture.jar' }, 204);
    assert.equal((await a(plugins)).plugins[0].enabled, false);
    await a(plugins + '/manage', { action: 'enable', file: 'Fixture.jar.disabled' }, 204);
    await a(plugins + '/manage', { action: 'delete', file: 'Fixture.jar' }, 204);
    assert.equal((await a(plugins)).plugins.length, 0);
    console.log('PASS plugin install, duplicate prevention, disable, enable, delete');
    const game = '/api/hosting/' + mc;
    await user(plugins + '/catalog', undefined, 403);
    await user(plugins + '/install', {}, 403);
    await a(plugins + '/install', { project: 'bad id', version: 'A1' }, 400);
    await a(bot + '/plugins/catalog', undefined, 400);
    await user(game + '/players', undefined, 403);
    await a(bot + '/players', undefined, 400);
    await a(bot + '/subdomains', undefined, 403);
    await a(game + '/players', { action: 'kick', name: 'Sky' }, 409);
    assert.equal((await a(game + '/players')).running, false);
    const dns = game + '/subdomains';
    await user(dns, undefined, 403);
    await user(dns, { action: 'create', name: 'sky.example.com' }, 403);
    await a(
        '/admin/settings',
        new URLSearchParams({
            'app:name': 'RoyalHost',
            'brand[host]': 'games.example.com',
            'brand[dnsSuffix]': 'mc.example.com',
        }),
        302,
    );
    await a(dns, { action: 'create', name: 'bad.name' }, 400);
    await a(dns, { action: 'create', name: 'Sky', target: 'unapproved.invalid', port: 10001 }, 204);
    const answer = await a(dns);
    assert.equal(answer.domain.hostname, 'sky.mc.example.com');
    assert.equal(answer.domain.records[0].content, 'games.example.com');
    assert.equal(answer.domain.records[1].data.port, 25565);
    assert.equal(answer.domain.automatic, false);
    await a(dns, { action: 'create', name: 'survival' }, 400);
    await a(dns, { action: 'delete' }, 204);
    assert.equal((await a(dns)).domain, null);
    console.log('PASS catalog and player permissions, bot exclusion, reserved hostnames and DNS records');
    const file = server + '/files/';
    const files = (await a(file + 'list')).data;
    assert.ok(files.find((x) => x.attributes.name === 'bot.py'));
    const token = crypto.randomUUID();
    await a(bot + '/python', { action: 'token', token }, 204);
    assert.equal((await a(bot + '/python')).configured, true);
    await a(
        file + 'write?file=main.py',
        {
            content:
                'import os,sys\nprint("Bot connected", os.getenv("DISCORD_TOKEN"))\nfor line in sys.stdin: print("received",line.strip())\n',
        },
        204,
    );
    await a(server + '/startup/variable', { key: 'BOT_FILE', value: 'main.py' }, 200, 'PUT');
    await a(file + 'write?file=requirements.txt', { content: '# no external dependencies' }, 204);
    await a(bot + '/python', { action: 'install' }, 204);
    const power = (signal) => a(server + '/power', { signal }, 204);
    const logs = async () => (await a(bot + '/logs')).lines.join('\n');
    await power('start');
    await until(async () => (await logs()).includes('Bot connected'));
    assert.ok(!(await logs()).includes(token));
    await a(server + '/command', { command: 'hello' }, 204);
    await until(async () => (await logs()).includes('received hello'));
    await power('restart');
    await until(async () => (await logs()).split('Bot connected').length >= 3);
    await power('stop');
    await until(async () => (await a(server + '/resources')).attributes.current_state === 'offline');
    console.log(
        'PASS Python venv, pip, token redaction, file editing, start/stop/restart, logs, console commands',
    );
    const orders = '/api/hosting/orders';
    const other = session();
    await other('/auth/register');
    await other('/auth/register', { ...profile, username: 'second', email: 'second@example.invalid' });
    await user(orders, { kind: 'other' }, 422);
    const order = (await user(orders, { kind: 'python', receipt: 'Invoice A', owner_id: 1 }, 201)).id;
    const claim = orders + '/' + order;
    await user(orders, { kind: 'python' }, 409);
    await user(claim + '/approve', { memory: 1, disk: 1 }, 403);
    await user(claim + '/create', { name: 'early' }, 409);
    assert.equal((await other(orders)).rows.length, 0);
    assert.equal((await a(orders)).rows[0].username, 'member');
    await a(claim + '/approve', { memory: 0, disk: 2 }, 422);
    await a(claim + '/approve', { memory: 512, disk: 1024 }, 204);
    await user(orders, { kind: 'python' }, 409);
    await other(claim + '/create', { name: 'wrong account' }, 404);
    await user(claim + '/create', { name: '   ' }, 422);
    const created = await user(
        claim + '/create',
        { name: 'My Bot', kind: 'minecraft', owner_id: 1, memory: 0, egg_id: egg(newMC), allocation_id: 1 },
        201,
    );
    await user(claim + '/create', { name: 'retry' }, 409);
    const additional = await user(orders, { kind: 'python' }, 201);
    await user(orders + '/' + additional.id + '/cancel', {}, 204);
    const assigned = (await user('/api/client?type=admin-all')).data;
    assert.equal(assigned.length, 1);
    assert.equal(assigned[0].attributes.software, 'python');
    assert.equal(assigned[0].attributes.identifier, created.identifier);
    assert.equal(assigned[0].attributes.limits.memory, 512);
    assert.equal((await other('/api/client')).data.length, 0);
    const mcOrder = orders + '/' + (await other(orders, { kind: 'minecraft' }, 201)).id;
    await a(mcOrder + '/approve', { memory: 2048, disk: 10240, version: '1.21.8' }, 204);
    await other(mcOrder + '/create', { name: 'EULA required' }, 422);
    await a(mcOrder + '/cancel', {}, 204);
    await other(mcOrder + '/create', { name: 'Revoked', eula: true }, 409);
    const pending = orders + '/' + (await other(orders, { kind: 'python' }, 201)).id;
    await user(pending + '/cancel', {}, 409);
    await other(pending + '/cancel', {}, 204);
    console.log('PASS account-scoped service orders, approvals, limits, cancellation and one-time creation');
    const ticket = '/api/hosting/tickets';
    await user(ticket, { subject: 'Test', message: 'Hello' }, 204);
    const id = (await a(ticket)).rows[0].id;
    await a(ticket + '/' + id + '/reply', { reply: 'Answered' }, 204);
    assert.equal((await user(ticket)).rows[0].reply, 'Answered');
    const brand = new FormData();
    brand.append('image', new Blob([readFileSync('frontend/public/royal/banner.webp')]), 'brand.webp');
    const logo = (await a('/api/hosting/brand-image', brand)).url;
    await a(
        '/admin/settings',
        new URLSearchParams({ 'app:name': 'CustomPanel', 'brand[registration]': '0', 'brand[logo]': logo }),
        302,
    );
    const login = await session()('/auth/login');
    assert.ok(login.includes('CustomPanel') && login.includes(logo));
    await user('/auth/register', profile, 403);
    console.log('PASS tickets, branding upload, customization, registration switch');
    await a(
        '/admin/settings',
        new URLSearchParams({ 'app:name': 'CustomPanel', 'pterodactyl:auth:2fa_required': '1' }),
        302,
    );
    assert.equal(await a('/admin', undefined, 302), '/account?setup2fa=1');
    const two = '/api/client/account/two-factor';
    const {
        data: { secret },
    } = await a(two);
    const codes = await a(two, { password, code: generateTotpCode(secret) });
    assert.equal(codes.attributes.tokens.length, 8);
    await a('/admin');
    await a('/auth/logout', {}, 204);
    const challenge = await a('/auth/login', { user: 'operator', password });
    assert.equal(challenge.data.complete, false);
    await a('/auth/login/checkpoint', {
        confirmation_token: challenge.data.confirmation_token,
        authentication_code: generateTotpCode(secret),
    });
    await a('/admin');
    console.log('PASS required two-factor enrollment and login');
} finally {
    if (child.exitCode === null) {
        child.kill();
        await once(child, 'exit');
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 500 });
}
