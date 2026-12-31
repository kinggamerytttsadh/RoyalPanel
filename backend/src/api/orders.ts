import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../database/connection';
import { requireAdmin } from '../middleware/auth';
import { provision } from '../services/provision';

type Order = {
    id: string;
    kind: 'minecraft' | 'python';
    owner_id: number;
    state: 'pending' | 'approved' | 'creating' | 'created' | 'declined' | 'cancelled';
    memory: number;
    disk: number;
    version: string;
};

export async function initOrders() {
    await db.execute(
        'CREATE TABLE IF NOT EXISTS royal_orders (' +
            'id VARCHAR(36) PRIMARY KEY, owner_id INTEGER NOT NULL, kind VARCHAR(12) NOT NULL, ' +
            'state VARCHAR(12) NOT NULL, receipt VARCHAR(96) NOT NULL, pending_key VARCHAR(64) UNIQUE, ' +
            'memory INTEGER, disk INTEGER, version VARCHAR(32), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)',
    );
    // Recover interrupted claims on this single-node panel. Each order's UUID doubles as its service UUID.
    await db.execute(
        "UPDATE royal_orders SET state=CASE WHEN EXISTS (SELECT 1 FROM servers WHERE servers.uuid=royal_orders.id) THEN 'created' ELSE 'approved' END WHERE state='creating'",
    );
    await db.execute("UPDATE royal_orders SET pending_key=NULL WHERE state='created' AND pending_key IS NOT NULL");
}
const router = Router();
router.get('/', async (req, res) => {
    const user = req.user!;
    const rows = await db.query(
        'SELECT o.id, o.owner_id, o.kind, o.state, o.receipt, o.memory, o.disk, o.version, o.created_at, u.username FROM royal_orders o JOIN users u ON u.id=o.owner_id ' +
            (user.root_admin ? '' : 'WHERE o.owner_id=? ') +
            "ORDER BY CASE WHEN o.state IN ('approved','pending','creating') THEN 0 ELSE 1 END, o.created_at DESC, o.id",
        user.root_admin ? [] : [user.id],
    );
    res.set('Cache-Control', 'no-store').json({ rows });
});
router.post('/', async (req, res) => {
    const { kind, receipt = '' } = req.body || {};
    if (!['minecraft', 'python'].includes(kind) || typeof receipt !== 'string' || receipt.length > 96) {
        res.status(422).json({ error: 'Choose a service and use a reference of up to 96 characters.' });
        return;
    }
    const id = crypto.randomUUID(),
        key = req.user!.id + '-' + kind;
    try {
        await db.execute(
            "INSERT INTO royal_orders (id,owner_id,kind,receipt,state,pending_key) VALUES (?,?,?,?,'pending',?)",
            [id, req.user!.id, kind, receipt.trim(), key],
        );
    } catch (error) {
        if (!(await db.queryOne('SELECT id FROM royal_orders WHERE pending_key=?', [key]))) throw error;
        res.status(409).json({ error: 'You already have an open order for this service.' });
        return;
    }
    res.status(201).json({ id });
});
router.post('/:id/approve', requireAdmin, async (req, res) => {
    const memory = Number(req.body?.memory),
        disk = Number(req.body?.disk);
    const version = String(req.body?.version || 'latest').trim();
    if (
        ![memory, disk].every((n) => Number.isSafeInteger(n) && n > 0 && n <= 2147483647) ||
        !/^(latest|[0-9]{1,4}(\.[0-9]{1,4}){1,2})$/.test(version)
    ) {
        res.status(422).json({ error: 'Set positive limits in MB and a valid version or latest.' });
        return;
    }
    const result = await db.execute(
        "UPDATE royal_orders SET state='approved',memory=?,disk=?,version=? WHERE id=? AND state='pending'",
        [memory, disk, version, req.params.id],
    );
    if (!result.affectedRows) {
        res.status(409).json({ error: 'This request is no longer pending.' });
        return;
    }
    res.sendStatus(204);
});
router.post('/:id/cancel', async (req, res) => {
    const user = req.user!;
    const result = user.root_admin
        ? await db.execute(
              "UPDATE royal_orders SET state='declined',pending_key=NULL WHERE id=? AND state IN ('pending','approved')",
              [req.params.id],
          )
        : await db.execute(
              "UPDATE royal_orders SET state='cancelled',pending_key=NULL WHERE id=? AND owner_id=? AND state='pending'",
              [req.params.id, user.id],
          );
    if (!result.affectedRows) {
        res.status(409).json({ error: 'This order cannot be cancelled.' });
        return;
    }
    res.sendStatus(204);
});
router.post('/:id/create', async (req, res) => {
    const user = req.user!;
    const order = await db.queryOne<Order>('SELECT * FROM royal_orders WHERE id=? AND owner_id=?', [
        req.params.id,
        user.id,
    ]);
    if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
    }
    if (order.state !== 'approved') {
        res.status(409).json({ error: 'This order is not available to create a service.' });
        return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '',
        bot = order.kind === 'python';
    if (!name || name.length > 80 || /[\x00-\x1f]/.test(name) || (!bot && req.body?.eula !== true)) {
        res.status(422).json({ error: 'Enter a name up to 80 characters and accept any required terms.' });
        return;
    }
    const egg = await db.queryOne<any>('SELECT * FROM eggs WHERE software_type=? ORDER BY id LIMIT 1', [
        bot ? 'python' : 'paper',
    ]);
    const alloc = bot
        ? null
        : await db.queryOne<{ id: number }>(
              'SELECT id FROM allocations WHERE server_id IS NULL AND node_id=1 ORDER BY id LIMIT 1',
          );
    if (!egg || (!bot && !alloc)) {
        res.status(409).json({
            error: 'Capacity unavailable. Please contact support. Your approval is still valid.',
        });
        return;
    }
    const claim = await db.execute(
        "UPDATE royal_orders SET state='creating' WHERE id=? AND owner_id=? AND state='approved'",
        [order.id, user.id],
    );
    if (!claim.affectedRows) {
        res.status(409).json({ error: 'This order is no longer available.' });
        return;
    }
    let identifier: string | null = null;
    try {
        identifier = await provision({
            uuid: order.id,
            egg,
            alloc,
            name,
            owner_id: user.id,
            memory: order.memory,
            disk: order.disk,
            minecraft_version: order.version,
        });
    } finally {
        await db.execute(
            "UPDATE royal_orders SET state=?, pending_key=CASE WHEN ?=1 THEN NULL ELSE pending_key END WHERE id=? AND state='creating'",
            [identifier ? 'created' : 'approved', identifier ? 1 : 0, order.id],
        );
    }
    if (!identifier) {
        res.status(409).json({ error: 'The port was just assigned. Try again.' });
        return;
    }
    res.status(201).json({ identifier, kind: order.kind });
});
export default router;
