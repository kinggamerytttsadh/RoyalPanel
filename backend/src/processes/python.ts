import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { config } from '../config/index';
import { resolveServerPath } from '../files/pathSafety';

const starter = `import os
import discord

token = os.environ.get("DISCORD_TOKEN")
if not token:
    raise SystemExit("Add a Discord token in bot settings.")

client = discord.Client(intents=discord.Intents.default())

@client.event
async def on_ready():
    print(f"Bot connected as {client.user} in {len(client.guilds)} guilds")

client.run(token)
`;
const base = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');
export function botPaths(uuid: string) {
    const dir = path.join(config.paths.storageDir, 'bots', uuid);
    return {
        dir,
        env: path.join(dir, 'venv'),
        token: path.join(dir, 'token'),
        python: path.join(dir, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'),
    };
}
export function installStarter(root: string) {
    for (const [name, data] of [
        ['bot.py', starter],
        ['requirements.txt', 'discord.py>=2.4,<3\n'],
    ]) {
        const file = resolveServerPath(root, name);
        if (!fs.existsSync(file)) fs.writeFileSync(file, data, { flag: 'wx' });
    }
}
export function pythonCommand(root: string, uuid: string, file: string) {
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,75}\.py$/.test(file))
        throw Error('Choose a valid Python file in the root folder.');
    const script = resolveServerPath(root, file);
    if (!fs.existsSync(script) || !fs.statSync(script).isFile())
        throw Error('Upload ' + file + ' in File Manager before starting.');
    const paths = botPaths(uuid);
    const hasEnv = fs.existsSync(paths.python);
    const token = fs.existsSync(paths.token) ? fs.readFileSync(paths.token, 'utf8').trim() : '';
    if (fs.statSync(script).size < 4096 && fs.readFileSync(script, 'utf8') === starter) {
        if (!token) throw Error('Add a Discord token under Settings first.');
        if (!hasEnv) throw Error('Install the bot requirements under Settings first.');
    }
    return { command: hasEnv ? paths.python : base, args: ['-u', script], token };
}
export const installing = new Set<string>();
export async function installPackages(uuid: string, root: string, log: (line: string) => void) {
    if (installing.has(uuid)) throw Error('An installation is already in progress.');
    const file = resolveServerPath(root, 'requirements.txt', true);
    const p = botPaths(uuid);
    fs.mkdirSync(p.dir, { recursive: true, mode: 0o700 });
    const run = (exe: string, args: string[]) =>
        new Promise<void>((resolve, reject) => {
            const proc = spawn(exe, args, {
                cwd: root,
                timeout: 240000,
                windowsHide: true,
                env: {
                    PATH: process.env.PATH,
                    HOME: p.dir,
                    LANG: 'C.UTF-8',
                    SystemRoot: process.env.SystemRoot,
                    TEMP: process.env.TEMP,
                    PYTHONUTF8: '1',
                    PIP_DISABLE_PIP_VERSION_CHECK: '1',
                    PIP_NO_INPUT: '1',
                },
            });
            proc.stdout.on('data', (b) => log(String(b)));
            proc.stderr.on('data', (b) => log(String(b)));
            proc.on('error', reject);
            proc.on('close', (code) =>
                code === 0 ? resolve() : reject(Error('Python package installation failed. Check the console.')),
            );
        });
    installing.add(uuid);
    try {
        log('Preparing Python environment…');
        if (!fs.existsSync(p.python)) await run(base, ['-m', 'venv', p.env]);
        await run(p.python, ['-m', 'pip', 'install', '-r', file]);
        log('Python requirements installed.');
    } finally {
        installing.delete(uuid);
    }
}
