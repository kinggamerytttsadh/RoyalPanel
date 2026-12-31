import { isIP } from 'node:net';
import { Resolver } from 'node:dns/promises';
import { db } from '../database/connection';
import { branding } from '../services/branding';

type Domain = { uuid: string; hostname: string; target: string; port: number; zone: string };
const clean = (v: unknown) =>
    String(v || '')
        .trim()
        .toLowerCase()
        .replace(/\.$/, '');
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export function validHost(value: string) {
    return value.length <= 230 && value.split('.').every((x) => label.test(x)) && /\.[a-z]{2,63}$/.test(value);
}
export function domainName(text: string, suffix: string) {
    const n = clean(text);
    if (
        suffix &&
        (!label.test(n) ||
            /^(www|admin|api|mail|panel|smtp|ns\d*|ftp|ssh|autodiscover|webmail|localhost)$/.test(n))
    )
        throw Error('Choose a different subdomain using letters, digits or internal hyphens.');
    const hostname = suffix ? n + '.' + suffix : n;
    if (!validHost(hostname) || hostname.split('.').length < 3)
        throw Error('Enter a full subdomain such as play.example.com.');
    return hostname;
}
export async function initDomains() {
    await db.execute(
        'CREATE TABLE IF NOT EXISTS royal_domains (uuid VARCHAR(36) PRIMARY KEY, hostname VARCHAR(230) NOT NULL, target VARCHAR(230) NOT NULL, port INTEGER NOT NULL, zone VARCHAR(40) NOT NULL, reserved_name VARCHAR(230) UNIQUE)',
    );
}
export const getDomain = (uuid: string) =>
    db.queryOne<Domain>('SELECT uuid,hostname,target,port,zone FROM royal_domains WHERE uuid=?', [uuid]);
const working = new Set<string>();
export async function domainSettings(s: any) {
    const b = await branding();
    const a = await db.queryOne<any>('SELECT ip,ip_alias,port FROM allocations WHERE server_id=? AND id=?', [
        s.id,
        s.allocation_id,
    ]);
    const suffix = clean(b.dnsSuffix);
    const target = clean(b.host || a?.ip_alias || a?.ip);
    const allowed =
        (validHost(target) || isIP(target) === 4) && !['localhost', '0.0.0.0', '127.0.0.1'].includes(target);
    return {
        suffix,
        target: allowed ? target : '',
        port: Number(a?.port || 0),
        automatic: !!(suffix && process.env.ROYAL_DNS_ZONE_ID && process.env.ROYAL_DNS_API_TOKEN),
    };
}
export function records(d: Domain) {
    const ip = isIP(d.target) === 4;
    return [
        { type: ip ? 'A' : 'CNAME', name: d.hostname, content: d.target, proxied: false },
        {
            type: 'SRV',
            name: '_minecraft._tcp.' + d.hostname,
            data: { priority: 0, weight: 0, port: d.port, target: ip ? d.hostname : d.target },
        },
    ];
}
export function publicDomain(d: Domain) {
    return { hostname: d.hostname, port: d.port, automatic: !!d.zone, records: records(d) };
}
async function cloud(d: Domain, route: string, method = 'GET', body?: unknown) {
    if (
        !/^[a-f0-9]{32}$/i.test(d.zone) ||
        d.zone !== process.env.ROYAL_DNS_ZONE_ID ||
        !process.env.ROYAL_DNS_API_TOKEN
    )
        throw Error('Ask the admin to check the DNS zone and token.');
    const response = await fetch('https://api.cloudflare.com/client/v4/zones/' + d.zone + '/dns_records' + route, {
        method,
        headers: {
            Authorization: 'Bearer ' + process.env.ROYAL_DNS_API_TOKEN,
            'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (!response?.ok)
        throw Error('Cloudflare could not complete this DNS change. Check the zone and token, then retry.');
    const raw = (await response.json()) as any;
    if (!raw.success) throw Error('Cloudflare rejected the DNS change.');
    return raw.result;
}
// Never replace someone else's records. An interrupted creation can be retried or removed.
export async function publish(d: Domain, remove = false) {
    const comment = 'RoyalHost ' + d.uuid;
    const batch = records(d);
    const groups = await Promise.all(batch.map((r) => cloud(d, '?name=' + encodeURIComponent(r.name))));
    for (const [i, group] of groups.entries()) {
        if (!Array.isArray(group)) throw Error('Invalid DNS response.');
        if (!remove && group.some((r) => r.comment !== comment || r.type !== batch[i].type))
            throw Error('DNS name in use. Remove this reservation and choose a different name.');
    }
    for (const i of remove ? [1, 0] : [0, 1]) {
        const rec = batch[i];
        if (remove) {
            for (const item of groups[i]) {
                if (
                    item.comment === comment &&
                    item.type === rec.type &&
                    clean(item.name) === rec.name &&
                    /^[a-f0-9]{32}$/i.test(item.id)
                )
                    await cloud(d, '/' + item.id, 'DELETE');
            }
        } else if (!groups[i].length) {
            await cloud(d, '', 'POST', { ...rec, ttl: 1, comment });
        }
    }
}
export async function changeDomain(s: any, action: string, input: string, manualTarget: string) {
    if (working.has(s.uuid)) throw Error('A DNS change is already in progress.');
    working.add(s.uuid);
    try {
        const old = await getDomain(s.uuid);
        if (action === 'delete' && old) {
            if (old.zone) await publish(old, true);
            await db.execute('DELETE FROM royal_domains WHERE uuid=?', [s.uuid]);
            return;
        }
        if (action === 'retry' && old?.zone) {
            await publish(old);
            return;
        }
        if (action !== 'create' || old) throw Error('Refresh the page and check the existing address.');
        const cfg = await domainSettings(s);
        if (!cfg.port) throw Error('Ask the administrator to assign a Minecraft port.');
        const hostname = domainName(input, cfg.suffix);
        const target = cfg.target || (!cfg.suffix ? clean(manualTarget) : '');
        if (
            !target ||
            (!validHost(target) && isIP(target) !== 4) ||
            target === hostname ||
            ['0.0.0.0', '127.0.0.1'].includes(target)
        )
            throw Error('Set a different public game hostname or IPv4 address.');
        const zone = cfg.automatic ? process.env.ROYAL_DNS_ZONE_ID! : '';
        const d = { hostname, target, uuid: s.uuid, port: cfg.port, zone };
        try {
            await db.execute(
                'INSERT INTO royal_domains (uuid,hostname,target,port,zone,reserved_name) VALUES (?,?,?,?,?,?)',
                [d.uuid, d.hostname, d.target, d.port, d.zone, cfg.suffix ? hostname : null],
            );
        } catch {
            throw Error('That name is unavailable. Refresh or choose another.');
        }
        if (zone) await publish(d);
    } finally {
        working.delete(s.uuid);
    }
}
export async function checkDNS(d: Domain) {
    const resolver = new Resolver({ timeout: 2500, tries: 2 });
    const srv = records(d)[1].data!;
    const ips = (name: string) =>
        Promise.all([
            resolver.resolve4(name).catch(() => [] as string[]),
            resolver.resolve6(name).catch(() => [] as string[]),
        ]).then((x) => x.flat());
    const [hosts, targets, services] = await Promise.all([
        ips(d.hostname),
        isIP(d.target) ? [d.target] : ips(d.target),
        resolver.resolveSrv('_minecraft._tcp.' + d.hostname).catch(() => []),
    ]);
    return {
        address: hosts.some((x) => targets.includes(x)),
        service: services.some((x) => clean(x.name) === srv.target && x.port === d.port),
    };
}
export async function hasManagedDomain(uuid: string) {
    return working.has(uuid) || !!(await getDomain(uuid))?.zone;
}
