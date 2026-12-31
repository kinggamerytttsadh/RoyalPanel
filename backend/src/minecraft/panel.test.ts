import assert from 'node:assert/strict';
import test from 'node:test';
import { domainName, records, publish } from './domains';
import { parseList, playerCommand, nativeCommand, players } from './players';
import { catalogID, jarFile } from './catalog';
import { processManager } from '../processes/ServerProcessManager';
import { randomUUID } from 'node:crypto';

test('Minecraft console list replies include online players and limits', () => {
    assert.deepEqual(parseList('[12:31:03 INFO]: There are 2 of a max of 20 players online: Nova, Alex_2'), {
        online: 2,
        max: 20,
        names: ['Nova', 'Alex_2'],
    });
    assert.deepEqual(parseList('There are 0/12 players online:'), { online: 0, max: 12, names: [] });
    assert.equal(parseList('unrelated console output'), null);
});
test('player actions use fixed commands with Java names', () => {
    assert.equal(playerCommand('op', 'Alex'), 'op Alex');
    assert.equal(playerCommand('unwhitelist', 'Mira'), 'whitelist remove Mira');
    assert.equal(playerCommand('survival', 'Nova'), 'gamemode survival Nova');
    assert.equal(nativeCommand('paper', playerCommand('pardon', 'Sky')), 'minecraft:pardon Sky');
    assert.equal(nativeCommand('vanilla', playerCommand('whitelist-on', '')), 'whitelist on');
    for (const value of ['', '@a', 'Sky\nstop', 'x y', 'morethan16lettersfortest'])
        assert.throws(() => playerCommand('ban', value));
    assert.throws(() => playerCommand('unsupported', 'Nova'));
});
test('live player response is scoped to the requested console', async (t) => {
    const uuid = randomUUID();
    t.mock.method(processManager, 'getState', () => 'running');
    t.mock.method(processManager, 'sendCommand', (id: string, cmd: string) => {
        assert.equal(id, uuid);
        assert.equal(cmd, 'minecraft:list');
        processManager.emit('other', 'console output', 'There are 1/10 players online: Different');
        processManager.emit(
            id,
            'console output',
            '[Server thread/INFO]: There are 1 of a max of 10 players online: Nova',
        );
    });
    const list = await players({ uuid, software_type: 'paper' });
    assert.equal(list.online, 1);
    assert.deepEqual(list.rows, [{ name: 'Nova', flags: ['Online'] }]);
});
test('catalog accepts matching plugin builds and a matching Modrinth artifact', () => {
    const f = {
        filename: 'Example.jar',
        size: 3500,
        primary: true,
        hashes: { sha512: 'a'.repeat(128) },
        url: 'https://cdn.modrinth.com/data/Example/versions/A1/Example.jar',
    };
    const v = {
        project_id: 'Example',
        id: 'A1',
        game_versions: ['1.21.8'],
        loaders: ['paper'],
        status: 'listed',
        files: [f],
    };
    const target = { software: 'paper', game: '1.21.8' };
    assert.equal(jarFile(v, 'Example', target), f);
    assert.equal(jarFile(v, 'Example', { ...target, game: '1.20.1' }), null);
    assert.equal(jarFile(v, 'Example', { ...target, software: 'spigot' }), null);
    assert.equal(
        jarFile({ ...v, files: [{ ...f, url: 'https://example.invalid/Test.jar' }] }, 'Example', target),
        null,
    );
    assert.equal(jarFile({ ...v, files: [{ ...f, size: 34 * 1024 * 1024 }] }, 'Example', target), null);
    assert.throws(() => catalogID('bad id'));
});
const d = {
    uuid: randomUUID(),
    hostname: 'sky.mc.example.com',
    target: 'games.example.com',
    port: 25571,
    zone: 'a'.repeat(32),
};
test('dedicated suffix, hostname and Java port records', () => {
    assert.equal(domainName('Sky', 'mc.example.com'), d.hostname);
    assert.equal(domainName('play.example.com', ''), 'play.example.com');
    for (const s of ['panel', 'bad.name', '-hello', 'example.com', 'x y'])
        assert.throws(() => domainName(s, 'mc.example.com'));
    assert.equal(records(d)[0].type, 'CNAME');
    assert.equal(records(d)[1].name, '_minecraft._tcp.sky.mc.example.com');
    assert.equal(records(d)[1].data?.port, 25571);
    const ip = records({ ...d, target: '192.0.2.4' });
    assert.equal(ip[0].type, 'A');
    assert.equal(ip[1].data?.target, d.hostname);
});
test('simulated Cloudflare publishes once, keeps other records, removes only tagged records', async (t) => {
    const zone = process.env.ROYAL_DNS_ZONE_ID,
        token = process.env.ROYAL_DNS_API_TOKEN;
    process.env.ROYAL_DNS_ZONE_ID = d.zone;
    process.env.ROYAL_DNS_API_TOKEN = 'fixture';
    t.after(() => {
        if (zone === undefined) delete process.env.ROYAL_DNS_ZONE_ID;
        else process.env.ROYAL_DNS_ZONE_ID = zone;
        if (token === undefined) delete process.env.ROYAL_DNS_API_TOKEN;
        else process.env.ROYAL_DNS_API_TOKEN = token;
    });
    const saved: any[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, options: any) => {
        const link = new URL(url);
        let result: any;
        if (options.method === 'POST') {
            result = { ...JSON.parse(options.body), id: String(saved.length + 1).padStart(32, '0') };
            saved.push(result);
        } else if (options.method === 'DELETE') {
            const index = saved.findIndex((x) => link.pathname.endsWith('/' + x.id));
            assert.ok(index >= 0);
            result = saved.splice(index, 1);
        } else result = saved.filter((x) => x.name === link.searchParams.get('name'));
        return { ok: true, json: async () => ({ success: true, result }) };
    });
    await publish(d);
    await publish(d);
    assert.equal(saved.length, 2);
    await assert.rejects(() => publish({ ...d, uuid: 'different' }));
    await publish({ ...d, uuid: 'different' }, true);
    assert.equal(saved.length, 2);
    await publish(d, true);
    assert.equal(saved.length, 0);
});
