import { nativeCommand, playerCommand, players, refreshPlayers } from '../minecraft/players';
import {
    initDomains,
    getDomain,
    domainSettings,
    publicDomain,
    checkDNS,
    changeDomain,
} from '../minecraft/domains';
import * as catalog from '../minecraft/catalog';
import orders, { initOrders } from './orders';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { requireAdmin, requireAuth, requireServerAccess } from '../middleware/auth';
import { processManager as manager } from '../processes/ServerProcessManager';
import { botPaths, installing } from '../processes/python';
import { resolveServerPath } from '../files/pathSafety';
import { logActivity } from '../services/activityService';
import { config } from '../config/index';
import { db } from '../database/connection';

const router = Router();
router.use(requireAuth);
router.use('/orders', orders);
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 32 * 1024 * 1024, files: 1, fields: 0 },
});

router.post(
    '/brand-image',
    requireAdmin,
    multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0 } }).single('image'),
    (req, res) => {
        const buf = req.file?.buffer;
        const ext =
            buf?.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
                ? 'png'
                : buf?.subarray(0, 3).toString('hex') === 'ffd8ff'
                  ? 'jpg'
                  : buf?.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
                    ? 'webp'
                    : null;
        if (!buf || !ext) {
            res.status(422).json({ error: 'Use a PNG, JPG or WebP image under 4 MB.' });
            return;
        }
        const dir = path.join(config.paths.storageDir, 'branding');
        fs.mkdirSync(dir, { recursive: true });
        const name = crypto.randomUUID() + '.' + ext;
        fs.writeFileSync(path.join(dir, name), buf, { flag: 'wx' });
        res.json({ url: '/branding/' + name });
    },
);

router.get('/:server/logs', requireServerAccess('websocket.connect'), async (req, res) => {
    const s = req.server!;
    await manager.getStats(s.id, s.uuid, s.memory);
    res.set('Cache-Control', 'no-store').json({
        lines: manager
            .getLogs(s.uuid)
            .slice(-220)
            .map((l) => l.slice(-4096)),
    });
});

router.all('/:server/python', requireServerAccess('startup.update'), async (req, res) => {
    const s = req.server!;
    if (s.software_type !== 'python' || s.status === 'suspended') {
        res.status(403).json({ error: 'Python bot required.' });
        return;
    }
    const p = botPaths(s.uuid);
    if (req.method === 'GET') {
        res.json({
            configured: fs.existsSync(p.token),
            environment: fs.existsSync(p.python),
            installing: installing.has(s.uuid),
        });
        return;
    }
    if (req.method !== 'POST') {
        res.sendStatus(405);
        return;
    }
    try {
        if (req.body.action === 'install') {
            await manager.packages(s);
        } else if (req.body.action === 'token') {
            const token = String(req.body.token || '').trim();
            if (token.length > 1024 || /\s|\x00/.test(token)) throw Error('Enter a valid token.');
            fs.mkdirSync(p.dir, { recursive: true, mode: 0o700 });
            if (token) fs.writeFileSync(p.token, token, { mode: 0o600 });
            else fs.rmSync(p.token, { force: true });
        } else throw Error('Invalid bot operation.');
        await logActivity({
            event: 'bot:' + req.body.action,
            actorId: req.user!.id,
            subjectId: s.id,
            subjectType: 'server',
        });
        res.sendStatus(204);
    } catch (e) {
        res.status(400).json({ error: (e as Error).message });
    }
});

export function pluginFolder(s: any, write: boolean) {
    if (!['paper', 'spigot', 'purpur', 'folia'].includes(s.software_type))
        throw Error('Choose a plugin-compatible Minecraft server.');
    if (s.status || (write && manager.getState(s.uuid) !== 'offline'))
        throw Error('Stop the server and wait for installation to finish.');
    const root = manager.getServerDir(s.uuid);
    const folder = resolveServerPath(root, 'plugins');
    if (folder !== path.join(fs.realpathSync(root), 'plugins'))
        throw Error('Linked plugin folders are unsupported.');
    fs.mkdirSync(folder, { recursive: true });
    return folder;
}
export function pluginName(value: string) {
    if (!/^[a-zA-Z0-9_+@][a-zA-Z0-9_.+@ ()-]{0,175}\.jar(?:\.disabled)?$/i.test(value))
        throw Error('Use a simple .jar filename.');
    return value.replace(/\.disabled$/i, '');
}
router.get('/:server/plugins', requireServerAccess('file.read'), (req, res) => {
    try {
        const dir = pluginFolder(req.server, false);
        const plugins = fs
            .readdirSync(dir, { withFileTypes: true })
            .filter((x) => x.isFile() && /\.jar(\.disabled)?$/i.test(x.name))
            .map((x) => ({
                file: x.name,
                enabled: /\.jar$/i.test(x.name),
                size: fs.statSync(path.join(dir, x.name)).size,
            }));
        res.json({ plugins });
    } catch (e) {
        res.status(400).json({ error: (e as Error).message });
    }
});
const pluginError = (res: import('express').Response, e: unknown) => {
    res.status(400).json({
        error: (e as NodeJS.ErrnoException).code === 'EEXIST' ? 'Plugin already installed.' : (e as Error).message,
    });
};
async function savePlugin(req: import('express').Request, filename: string, data: Buffer, project?: string) {
    const s = req.server!,
        dir = pluginFolder(s, true);
    const prefix = project ? 'MR-' + project + '-' : '';
    const name = pluginName(prefix + filename);
    const files = fs.readdirSync(dir);
    if (
        files.some(
            (file) =>
                file.toLowerCase().replace(/\.disabled$/, '') === name.toLowerCase() ||
                file.toLowerCase().replace(/\.disabled$/, '') === filename.toLowerCase() ||
                (prefix && file.startsWith(prefix)),
        )
    )
        throw Error('This plugin is already installed. Remove the old JAR before replacing it.');
    let valid = false;
    try {
        const zip = new AdmZip(data);
        valid = !!(
            zip.getEntry('plugin.yml') ||
            (s.software_type !== 'spigot' && zip.getEntry('paper-plugin.yml'))
        );
    } catch {}
    if (!valid) throw Error('This JAR is missing a supported plugin descriptor.');
    fs.writeFileSync(path.join(dir, name), data, { flag: 'wx' });
    manager.invalidateDiskCache(s.uuid);
    await logActivity({
        event: 'plugin:install',
        actorId: req.user!.id,
        subjectId: s.id,
        subjectType: 'server',
        properties: { name },
    });
}
router.post('/:server/plugins', requireServerAccess('file.create'), upload.single('jar'), async (req, res) => {
    try {
        if (!req.file) throw Error('Select a plugin JAR.');
        await savePlugin(req, req.file.originalname, req.file.buffer);
        res.sendStatus(204);
    } catch (e) {
        pluginError(res, e);
    }
});
router.get('/:server/plugins/catalog', requireServerAccess('file.read'), async (req, res) => {
    try {
        const s = req.server!;
        pluginFolder(s, false);
        const target = await catalog.serverTarget(s, manager.getServerDir(s.uuid));
        if (req.query.project) {
            res.json(await catalog.versions(target, catalog.catalogID(req.query.project)));
            return;
        }
        const page = Number(req.query.page || 0);
        if (!Number.isInteger(page) || page < 0 || page > 999) throw Error('Invalid page.');
        res.json(
            await catalog.search(
                target,
                String(req.query.q || '')
                    .trim()
                    .slice(0, 90),
                page,
            ),
        );
    } catch (e) {
        pluginError(res, e);
    }
});
const downloading = new Set<string>();
router.post('/:server/plugins/install', requireServerAccess('file.create'), async (req, res) => {
    const s = req.server!;
    if (downloading.has(s.uuid)) {
        res.status(409).json({ error: 'A plugin download is already in progress.' });
        return;
    }
    downloading.add(s.uuid);
    try {
        pluginFolder(s, true);
        const project = catalog.catalogID(req.body?.project),
            version = catalog.catalogID(req.body?.version);
        const target = await catalog.serverTarget(s, manager.getServerDir(s.uuid));
        const { data, filename } = await catalog.download(target, project, version);
        const fresh = await db.queryOne<any>(
            'SELECT s.*,e.software_type FROM servers s JOIN eggs e ON e.id=s.egg_id WHERE s.uuid=?',
            [s.uuid],
        );
        if (
            !fresh ||
            fresh.owner_id !== s.owner_id ||
            fresh.software_type !== target.software ||
            fresh.status ||
            (await catalog.serverTarget(fresh, manager.getServerDir(s.uuid))).game !== target.game
        )
            throw Error('Server configuration changed. Refresh and try again.');
        await savePlugin(req, filename, data, project);
        res.sendStatus(204);
    } catch (e) {
        pluginError(res, e);
    } finally {
        downloading.delete(s.uuid);
    }
});
router.post('/:server/plugins/manage', requireServerAccess('file.update'), async (req, res) => {
    try {
        const { action, file } = req.body;
        const dir = pluginFolder(req.server, true);
        const name = pluginName(String(file));
        const source = path.join(dir, file);
        if (!fs.lstatSync(source).isFile()) throw Error('Plugin file not found.');
        if (action === 'delete') {
            if (!req.serverPermissions!.some((p) => p === '*' || p === 'file.delete')) {
                res.sendStatus(403);
                return;
            }
            fs.unlinkSync(source);
        } else {
            if (!['enable', 'disable'].includes(action)) throw Error('Invalid plugin operation.');
            const dest = path.join(dir, name + (action === 'disable' ? '.disabled' : ''));
            if (fs.existsSync(dest)) throw Error('Destination already exists.');
            fs.renameSync(source, dest);
        }
        manager.invalidateDiskCache(req.server!.uuid);
        await logActivity({
            event: 'plugin:' + action,
            actorId: req.user!.id,
            subjectId: req.server!.id,
            subjectType: 'server',
            properties: { name },
        });
        res.sendStatus(204);
    } catch (e) {
        res.status(400).json({ error: (e as Error).message });
    }
});

router.get('/:server/players', requireServerAccess('control.console'), async (req, res) => {
    const s = req.server!;
    if (s.software_type === 'python' || s.status) {
        res.status(400).json({ error: 'Choose an installed Minecraft server.' });
        return;
    }
    res.set('Cache-Control', 'no-store').json(await players(s));
});
router.post('/:server/players', requireServerAccess('control.console'), async (req, res) => {
    const s = req.server!;
    if (s.software_type === 'python' || s.status || manager.getState(s.uuid) !== 'running') {
        res.status(409).json({ error: 'Start Minecraft before managing players.' });
        return;
    }
    const name = String(req.body?.name || '').trim(),
        action = String(req.body?.action || '');
    try {
        const command = playerCommand(action, name);
        manager.sendCommand(s.uuid, nativeCommand(s.software_type, command));
        refreshPlayers(s.uuid);
        await logActivity({
            event: 'minecraft:players',
            actorId: req.user!.id,
            subjectId: s.id,
            subjectType: 'server',
            properties: { command },
        });
        res.sendStatus(204);
    } catch (e) {
        res.status(400).json({ error: (e as Error).message });
    }
});
router.all('/:server/subdomains', requireServerAccess(), async (req, res) => {
    const s = req.server!;
    if (s.software_type === 'python' || (s.owner_id !== req.user!.id && !req.user!.root_admin)) {
        res.status(403).json({ error: 'Minecraft server owner access required.' });
        return;
    }
    res.set('Cache-Control', 'no-store');
    if (req.method === 'GET') {
        const domain = await getDomain(s.uuid);
        res.json({ ...(await domainSettings(s)), domain: domain ? publicDomain(domain) : null });
        return;
    }
    if (req.method !== 'POST') {
        res.sendStatus(405);
        return;
    }
    const action = String(req.body?.action || '');
    if (s.status && action !== 'delete') {
        res.status(409).json({ error: 'This server is currently unavailable.' });
        return;
    }
    try {
        if (action === 'verify') {
            const d = await getDomain(s.uuid);
            if (!d) throw Error('Save an address first.');
            res.json(await checkDNS(d));
            return;
        }
        await changeDomain(s, action, req.body?.name, req.body?.target);
        await logActivity({
            event: 'minecraft:subdomain:' + action,
            actorId: req.user!.id,
            subjectId: s.id,
            subjectType: 'server',
        });
        res.sendStatus(204);
    } catch (e) {
        res.status(400).json({ error: (e as Error).message });
    }
});
export async function initHosting() {
    await initDomains();
    await initOrders();
    await db.execute(
        'CREATE TABLE IF NOT EXISTS royal_tickets (id VARCHAR(36) PRIMARY KEY, owner_id INTEGER NOT NULL, subject VARCHAR(120) NOT NULL, message TEXT NOT NULL, reply TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)',
    );
}
router.get('/tickets', async (req, res) => {
    const user = req.user!;
    const rows = await db.query(
        'SELECT t.*, u.username FROM royal_tickets t JOIN users u ON t.owner_id=u.id ' +
            (user.root_admin ? '' : 'WHERE t.owner_id=? ') +
            'ORDER BY t.created_at DESC LIMIT 100',
        user.root_admin ? [] : [user.id],
    );
    res.json({ rows });
});
router.post('/tickets', async (req, res) => {
    const subject = String(req.body.subject || '').trim(),
        message = String(req.body.message || '').trim();
    if (!subject || !message || subject.length > 120 || message.length > 3000) {
        res.status(422).json({ error: 'Provide a subject and a message up to 3000 characters.' });
        return;
    }
    await db.execute('INSERT INTO royal_tickets (id,owner_id,subject,message) VALUES (?,?,?,?)', [
        crypto.randomUUID(),
        req.user!.id,
        subject,
        message,
    ]);
    res.sendStatus(204);
});
router.post('/tickets/:id/reply', requireAdmin, async (req, res) => {
    const reply = String(req.body.reply || '').trim();
    if (!reply || reply.length > 3000) {
        res.status(422).json({ error: 'Reply must contain 1 to 3000 characters.' });
        return;
    }
    await db.execute('UPDATE royal_tickets SET reply=? WHERE id=?', [reply, req.params.id]);
    res.sendStatus(204);
});
export default router;
