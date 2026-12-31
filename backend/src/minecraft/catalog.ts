import fs from 'node:fs';
import crypto from 'node:crypto';
import { db } from '../database/connection';
import { resolveServerPath } from '../files/pathSafety';

const origin = 'https://api.modrinth.com/v2/';
const headers = { 'User-Agent': 'kinggamer.xyz/RoyalHost/2.0 (Discord kinggamer.xyz)' };
const jarLimit = 32 * 1024 * 1024;
const cache = new Map<string, { until: number; value: any }>();
export const loaders: Record<string, string[]> = {
    paper: ['paper', 'spigot', 'bukkit'],
    purpur: ['purpur', 'paper', 'spigot', 'bukkit'],
    spigot: ['spigot', 'bukkit'],
    folia: ['folia'],
};
type Target = { software: string; game: string };
export function catalogID(raw: unknown) {
    if (typeof raw !== 'string' || !/^[a-zA-Z0-9]{1,32}$/.test(raw))
        throw Error('Select a valid Modrinth project and version.');
    return raw;
}
export async function serverTarget(server: any, dir: string): Promise<Target> {
    const file = resolveServerPath(dir, '.mc-version');
    let game = '';
    if (fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size <= 64)
        game = fs.readFileSync(file, 'utf8').trim();
    if (!game) {
        const v = await db.queryOne<{ version: string }>(
            "SELECT sv.variable_value AS version FROM server_variables sv JOIN egg_variables ev ON ev.id=sv.variable_id WHERE ev.env_variable='MINECRAFT_VERSION' AND sv.server_id=?",
            [server.id],
        );
        game = v?.version?.trim() || '';
    }
    if (!/^\d{1,4}(\.\d{1,4}){1,2}$/.test(game)) game = '';
    return { software: server.software_type, game };
}
async function bytes(url: string, max: number) {
    try {
        const response = await fetch(url, {
            headers,
            redirect: 'error',
            signal: AbortSignal.timeout(max === jarLimit ? 45000 : 18000),
        });
        if (response.status === 429) throw Error('Modrinth is busy. Try again in a minute.');
        if (!response.ok || !response.body) throw Error('Modrinth could not serve this request. Try again later.');
        if (Number(response.headers.get('content-length')) > max) {
            await response.body.cancel();
            throw Error('Modrinth file exceeds the download limit.');
        }
        const chunks: Uint8Array[] = [];
        let size = 0;
        for await (const chunk of response.body as any) {
            size += chunk.byteLength;
            if (size > max) throw Error('Modrinth file exceeds the download limit.');
            chunks.push(chunk);
        }
        return Buffer.concat(chunks, size);
    } catch (e) {
        if ((e as Error).message?.startsWith('Modrinth')) throw e;
        throw Error('Could not reach Modrinth. Check your connection or upload a JAR.');
    }
}
async function json(route: string) {
    const hit = cache.get(route);
    if (hit && hit.until > Date.now()) return hit.value;
    const raw = await bytes(origin + route, 12 * 1024 * 1024);
    const value = JSON.parse(raw.toString());
    if (raw.length < 320000) {
        if (cache.size >= 80) cache.delete(cache.keys().next().value!);
        cache.set(route, { until: Date.now() + 120000, value });
    }
    return value;
}
export async function search(target: Target, q: string, page: number) {
    const facets = [loaders[target.software].map((x) => 'categories:' + x)];
    if (target.game) facets.push(['versions:' + target.game]);
    const params = new URLSearchParams({
        query: q,
        facets: JSON.stringify(facets),
        limit: '6',
        offset: String(page * 6),
        index: q ? 'relevance' : 'downloads',
    });
    const result = await json('search?' + params);
    return {
        ...target,
        total: result.total_hits,
        projects: result.hits.map((hit: any) => ({
            id: catalogID(hit.project_id),
            title: hit.title,
            description: String(hit.description || '').slice(0, 180),
            author: hit.author,
            downloads: hit.downloads,
            icon: /^https:\/\/cdn\.modrinth\.com\//.test(hit.icon_url) ? hit.icon_url : null,
        })),
    };
}
export function jarFile(v: any, project: string, target: Target) {
    if (
        v?.project_id !== project ||
        !Array.isArray(v.loaders) ||
        !v.loaders.some((l: string) => loaders[target.software].includes(l)) ||
        !Array.isArray(v.game_versions) ||
        !target.game ||
        !v.game_versions.includes(target.game) ||
        !['listed', 'archived'].includes(v.status)
    )
        return null;
    const file = v.files?.find((f: any) => f.primary) ?? v.files?.[0];
    if (
        !file ||
        !file.filename?.toLowerCase().endsWith('.jar') ||
        !(file.size > 0 && file.size <= jarLimit) ||
        !/^[a-f0-9]{128}$/i.test(file.hashes?.sha512)
    )
        return null;
    const url = new URL(file.url);
    if (
        url.origin !== 'https://cdn.modrinth.com' ||
        url.username ||
        url.password ||
        !url.pathname.startsWith('/data/' + project + '/versions/' + catalogID(v.id) + '/')
    )
        return null;
    return file;
}
export async function versions(target: Target, project: string) {
    if (!target.game) throw Error('Set a specific Minecraft version in Settings or finish installation first.');
    const params = new URLSearchParams({
        loaders: JSON.stringify(loaders[target.software]),
        game_versions: JSON.stringify([target.game]),
    });
    const result = await json('project/' + project + '/version?' + params);
    return {
        versions: result
            .flatMap((v: any) => {
                const f = jarFile(v, project, target);
                if (!f) return [];
                return [
                    {
                        id: v.id,
                        name: v.name,
                        type: v.version_type,
                        size: f.size,
                        file: f.filename,
                        dependencies: (v.dependencies || [])
                            .filter((dep: any) => dep.dependency_type === 'required')
                            .map((d: any) => d.project_id || 'unknown'),
                    },
                ];
            })
            .slice(0, 50),
    };
}
export async function download(target: Target, project: string, id: string) {
    const v = await json('version/' + id);
    const f = jarFile(v, project, target);
    if (!f || v.id !== id) throw Error('Select a compatible JAR up to 32 MB.');
    const data = await bytes(f.url, jarLimit);
    if (
        data.length !== f.size ||
        crypto.createHash('sha512').update(data).digest('hex') !== f.hashes.sha512.toLowerCase()
    )
        throw Error('The downloaded file did not match the published checksum.');
    return { data, filename: f.filename as string };
}
