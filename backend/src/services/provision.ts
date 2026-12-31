import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index';
import { db } from '../database/connection';
import { processManager } from '../processes/ServerProcessManager';

type ProvisionOptions = {
    egg: { id: number; nest_id: number; software_type: string; startup: string };
    alloc: { id: number } | null;
    name: string;
    owner_id: number | string;
    uuid?: string;
    description?: string | number;
    memory?: string | number;
    disk?: string | number;
    cpu?: string | number;
    database_limit?: string | number;
    allocation_limit?: string | number;
    backup_limit?: string | number;
    minecraft_version?: string | number;
    image?: string | number;
    startup?: string | number;
    skip_scripts?: string | number;
    start_on_completion?: string | number;
};

export async function provision({
    egg,
    alloc,
    uuid = crypto.randomUUID(),
    name,
    owner_id,
    description,
    memory,
    disk,
    cpu,
    database_limit,
    allocation_limit,
    backup_limit,
    minecraft_version,
    image,
    startup,
    skip_scripts,
    start_on_completion,
}: ProvisionOptions) {
    const bot = egg.software_type === 'python';
    if (!bot && !alloc) return null;
    const parseLimit = (val: unknown, defaultVal: number): number => {
        if (val === undefined || val === null || String(val).trim() === '') return defaultVal;
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : defaultVal;
    };

    const uuidShort = uuid.split('-')[0];
    const skipScripts = skip_scripts === '1' ? 1 : 0;

    const resIns = await db.execute(
        `INSERT INTO servers (
            uuid, uuidShort, node_id, name, description, status, skip_scripts, owner_id,
            memory, swap, disk, io, cpu, oom_disabled, allocation_id, nest_id, egg_id,
            startup, image, allocation_limit, database_limit, backup_limit, installed_at
        ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, 0, ?, 500, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            uuid,
            uuidShort,
            String(name).trim(),
            String(description || ''),
            skipScripts ? null : 'installing',
            skipScripts,
            Number(owner_id),
            parseLimit(memory, 2048),
            parseLimit(disk, 10240),
            parseLimit(cpu, 0),
            alloc?.id ?? null,
            egg.nest_id,
            egg.id,
            bot ? egg.startup : String(startup || egg.startup),
            bot ? 'python:3' : String(image || 'java:auto'),
            parseLimit(allocation_limit, 1),
            parseLimit(database_limit, 0),
            parseLimit(backup_limit, 5),
            skipScripts ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
        ],
    );
    const serverId = resIns.insertId;
    try {
        if (
            alloc &&
            !(
                await db.execute('UPDATE allocations SET server_id = ? WHERE id = ? AND server_id IS NULL', [
                    serverId,
                    alloc.id,
                ])
            ).affectedRows
        ) {
            await db.execute('DELETE FROM servers WHERE id=?', [serverId]);
            return null;
        }

        // Populate server_variables from egg_variables
        const eggVars = await db.query<any>('SELECT * FROM egg_variables WHERE egg_id = ?', [egg.id]);
        for (const ev of eggVars) {
            let val = ev.default_value;
            if (ev.env_variable === 'MINECRAFT_VERSION' && minecraft_version) {
                val = String(minecraft_version).trim();
            }
            await db.execute(
                'INSERT INTO server_variables (server_id, variable_id, variable_value) VALUES (?, ?, ?)',
                [serverId, ev.id, val],
            );
        }

        fs.mkdirSync(path.join(config.paths.serversDir, uuid), { recursive: true });
    } catch (error) {
        // A failed setup must not leave a half-configured service or occupied port.
        await db.execute('UPDATE allocations SET server_id=NULL WHERE server_id=?', [serverId]);
        await db.execute('DELETE FROM server_variables WHERE server_id=?', [serverId]);
        await db.execute('DELETE FROM servers WHERE id=?', [serverId]);
        throw error;
    }
    if (!skipScripts) {
        processManager
            .installServer(serverId)
            .then(async () => {
                if (start_on_completion === '1') {
                    await processManager.startServer(serverId).catch(() => {});
                }
            })
            .catch(() => {});
    }

    return uuidShort;
}
