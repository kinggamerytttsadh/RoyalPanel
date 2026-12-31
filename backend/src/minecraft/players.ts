import fs from 'node:fs';
import { resolveServerPath } from '../files/pathSafety';
import { processManager as manager } from '../processes/ServerProcessManager';

const username = /^[A-Za-z0-9_]{1,16}$/;
const commands = new Map([
    ['op', 'op'],
    ['deop', 'deop'],
    ['kick', 'kick'],
    ['ban', 'ban'],
    ['pardon', 'pardon'],
    ['whitelist', 'whitelist add'],
    ['unwhitelist', 'whitelist remove'],
    ['survival', 'gamemode survival'],
    ['creative', 'gamemode creative'],
    ['adventure', 'gamemode adventure'],
    ['spectator', 'gamemode spectator'],
]);
export function playerCommand(action: string, name: string) {
    if (action === 'whitelist-on') return 'whitelist on';
    if (action === 'whitelist-off') return 'whitelist off';
    const command = commands.get(action);
    if (!command || !username.test(name)) throw Error('Choose a valid action and a Java player name.');
    return command + ' ' + name;
}
export function parseList(line: string) {
    const clean = line.replace(/\x1b\[[0-9;]*m|§[0-9a-fk-or]/gi, '').trim();
    const match = clean.match(/(?:^|:\s*)There are (\d+)(?: of a max of |\/)(\d+) players online:\s*(.*)$/i);
    if (!match) return null;
    const names = match[3]
        .split(',')
        .map((x) => x.trim())
        .filter((x) => username.test(x));
    return { online: Number(match[1]), max: Number(match[2]), names };
}
export function nativeCommand(software: string, command: string) {
    return (['spigot', 'paper', 'purpur', 'folia'].includes(software) ? 'minecraft:' : '') + command;
}
const requests = new Map<string, { expires: number; pending: Promise<ReturnType<typeof parseList>> }>();
function onlinePlayers(uuid: string, software: string) {
    const cached = requests.get(uuid);
    if (cached && cached.expires > Date.now()) return cached.pending;
    const pending = new Promise<ReturnType<typeof parseList>>((resolve) => {
        const close = manager.subscribe(uuid, (event, line) => {
            if (event !== 'console output') return;
            const result = parseList(line);
            if (result) {
                clearTimeout(timer);
                close();
                resolve(result);
            }
        });
        const timer = setTimeout(() => {
            close();
            resolve(null);
        }, 2600);
        try {
            manager.sendCommand(uuid, nativeCommand(software, 'list'));
        } catch {
            clearTimeout(timer);
            close();
            resolve(null);
        }
    });
    requests.set(uuid, { expires: Date.now() + 3500, pending });
    setTimeout(() => {
        if (requests.get(uuid)?.pending === pending) requests.delete(uuid);
    }, 3600).unref();
    return pending;
}
export function refreshPlayers(uuid: string) {
    requests.delete(uuid);
}
export async function players(s: { uuid: string; software_type: string }) {
    const root = manager.getServerDir(s.uuid);
    let warning = false;
    function read(file: string) {
        try {
            const p = resolveServerPath(root, file);
            if (!fs.existsSync(p)) return '';
            const st = fs.statSync(p);
            if (!st.isFile() || st.size > 5 * 1024 * 1024) throw Error('Invalid player data.');
            return fs.readFileSync(p, 'utf8');
        } catch {
            warning = true;
            return '';
        }
    }
    const running = manager.getState(s.uuid) === 'running';
    const live = running ? await onlinePlayers(s.uuid, s.software_type) : null;
    const rows = new Map<string, { name: string; flags: string[] }>();
    function add(name: unknown, flag: string) {
        if (typeof name !== 'string' || !username.test(name)) return;
        const k = name.toLowerCase();
        const row = rows.get(k) || { name, flags: [] as string[] };
        if (!row.flags.includes(flag)) row.flags.push(flag);
        rows.set(k, row);
    }
    for (const name of live?.names || []) add(name, 'Online');
    for (const [file, flag] of [
        ['ops.json', 'Operator'],
        ['whitelist.json', 'Whitelisted'],
        ['banned-players.json', 'Banned'],
        ['usercache.json', 'Known'],
    ]) {
        try {
            const data = JSON.parse(read(file) || '[]');
            if (!Array.isArray(data)) throw Error();
            for (const entry of data) add(entry?.name, flag);
        } catch {
            warning = true;
        }
    }
    const props = read('server.properties');
    return {
        running,
        online: live?.online ?? null,
        max: live?.max ?? null,
        rows: [...rows.values()],
        warning,
        whitelist: props ? /^white-list\s*=\s*true\s*$/im.test(props) : null,
    };
}
