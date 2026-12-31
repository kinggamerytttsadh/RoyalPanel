import { Users, Activity, Network, Schedules } from './advanced';
import { Catalog, Players, Subdomains } from './minecraft';
import { useState } from 'react';
import {
    File,
    Folder,
    Upload,
    Download,
    Trash2,
    PenLine,
    Puzzle,
    Plus,
    Archive,
    Settings,
    Database,
} from 'lucide-react';
import {
    Action,
    Modal,
    Load,
    Form,
    api,
    items,
    useFetch,
    fmt,
    extra,
    srv,
    link,
    admin,
    isBot,
    toast,
} from './core';
const enc = encodeURIComponent;
async function download(url) {
    location.assign((await api(url)).attributes.url);
}
function Files({ s }) {
    const [dir, cd] = useState('/'),
        [editor, edit] = useState(null),
        [busy, set] = useState(false);
    const base = srv(s) + '/files/',
        [data, err, refresh] = useFetch(base + 'list?directory=' + enc(dir));
    const change = async (action, params, method) => {
        await api(base + action, { root: dir, ...params }, method);
        refresh();
    };
    async function send(e) {
        const files = new FormData();
        for (const file of e.target.files) files.append('files', file);
        e.target.value = '';
        set(true);
        try {
            const r = await api(base + 'upload');
            const url = new URL(r.attributes.url);
            url.searchParams.set('directory', dir);
            await api(url.pathname + url.search, files);
            refresh();
            toast('Upload complete.');
        } catch (e) {
            toast(e.message, true);
        } finally {
            set(false);
        }
    }
    const open = async (f) => {
        if (!f.is_file) return cd(dir + f.name + '/');
        if (f.size > 2097152 || /\.(jar|zip|gz|exe|png|jpg|db|class|pyc|dat|webp|sqlite)$/i.test(f.name))
            return download(base + 'download?file=' + enc(dir + f.name));
        const content = await api(base + 'contents?file=' + enc(dir + f.name), undefined, 'GET', true);
        if (content.includes('\0')) throw Error('Binary file. Use Download.');
        edit({ name: f.name, content });
    };
    return (
        <div className="stack tools">
            <div className="line wrap">
                <h3>File Manager</h3>
                <div className="inline wrap">
                    <button onClick={() => edit({ name: '', content: '' })}>
                        <Plus />
                        File
                    </button>
                    <Action
                        run={() => {
                            const name = prompt('Folder name');
                            if (name) return change('create-folder', { name });
                        }}
                    >
                        <Folder />
                        Folder
                    </Action>
                    <label className="btn primary">
                        <Upload />
                        {busy ? 'Uploading…' : 'Upload'}
                        <input type="file" multiple hidden disabled={busy} onChange={send} />
                    </label>
                </div>
            </div>
            <div className="inline wrap">
                <button onClick={() => cd('/')}>/</button>
                {dir
                    .split('/')
                    .filter(Boolean)
                    .map((part, i, a) => (
                        <button key={i} onClick={() => cd('/' + a.slice(0, i + 1).join('/') + '/')}>
                            {part} /
                        </button>
                    ))}
            </div>
            {!data ? (
                <Load error={err} />
            ) : !items(data).length ? (
                <p>Empty folder</p>
            ) : (
                items(data).map((f) => (
                    <div className="item" key={f.name}>
                        <Action className="flat" run={() => open(f)}>
                            {f.is_file ? <File /> : <Folder />}
                            {f.name}
                        </Action>
                        <small>{f.is_file && fmt(f.size)}</small>
                        {f.is_file && (
                            <Action
                                title="Download"
                                run={() => download(base + 'download?file=' + enc(dir + f.name))}
                            >
                                <Download />
                            </Action>
                        )}
                        <Action
                            title="Rename"
                            run={() => {
                                const to = prompt('New name', f.name);
                                if (to && to !== f.name)
                                    return change('rename', { files: [{ from: f.name, to }] }, 'PUT');
                            }}
                        >
                            <PenLine />
                        </Action>
                        <Action
                            title="Delete"
                            className="danger"
                            run={() =>
                                confirm('Permanently delete ' + f.name + '?') &&
                                change('delete', { files: [f.name] })
                            }
                        >
                            <Trash2 />
                        </Action>
                    </div>
                ))
            )}
            {editor && (
                <Modal title={editor.name || 'Create file'} close={() => edit(null)}>
                    <Form
                        run={async ({ file, content }) => {
                            if (!editor.name && items(data).some((f) => f.name === file))
                                throw Error('This name is already in use.');
                            await api(base + 'write?file=' + enc(dir + file), { content });
                            edit(null);
                            refresh();
                            toast('File saved.');
                        }}
                    >
                        <input
                            name="file"
                            placeholder="File name"
                            defaultValue={editor.name}
                            readOnly={!!editor.name}
                            required
                        />
                        <textarea
                            className="code"
                            name="content"
                            spellCheck={false}
                            defaultValue={editor.content}
                        />
                        <button className="primary">Save File</button>
                    </Form>
                </Modal>
            )}
        </div>
    );
}
function Plugins({ s }) {
    const [browse, show] = useState(true);
    const base = extra(s) + '/plugins',
        [data, err, refresh] = useFetch(base, s.status ? 4000 : 0),
        [busy, set] = useState(false);
    const stopped = s.state === 'offline';
    async function upload(e) {
        const data = new FormData();
        data.append('jar', e.target.files[0]);
        e.target.value = '';
        set(true);
        try {
            await api(base, data);
            refresh();
            show(false);
            toast('Installed. Start the server to load this plugin.');
        } catch (e) {
            toast(e.message, true);
        } finally {
            set(false);
        }
    }
    async function manage(action, file) {
        if (action === 'delete' && !confirm('Permanently remove ' + file + '?')) return;
        await api(base + '/manage', { action, file });
        refresh();
    }
    return (
        <div className="stack tools">
            <div className="line wrap">
                <h3>
                    <Puzzle />
                    Plugin Manager
                </h3>
                <div className="inline">
                    <button className={browse ? 'violet' : ''} onClick={() => show(!browse)}>
                        {browse ? 'Installed plugins' : 'Browse plugins'}
                    </button>
                    <label className="btn primary">
                        <Upload />
                        {busy ? 'Installing…' : 'Install JAR'}
                        <input type="file" hidden accept=".jar" disabled={!stopped || busy} onChange={upload} />
                    </label>
                </div>
            </div>
            <p>
                {stopped
                    ? 'Only install trusted plugins for your server version. Upload a JAR up to 32 MB.'
                    : 'Stop this server before changing plugins.'}
            </p>
            {browse && data ? (
                <Catalog
                    base={base}
                    stopped={stopped}
                    installed={data.plugins}
                    refresh={() => {
                        show(false);
                        refresh();
                    }}
                />
            ) : !data ? (
                <Load error={err} />
            ) : !data.plugins.length ? (
                <p>No plugins installed.</p>
            ) : (
                data.plugins.map((p) => (
                    <div className="item" key={p.file}>
                        <b>{p.file.replace(/^MR-[a-zA-Z0-9]+-/, '').replace(/\.disabled$/i, '')}</b>
                        <small>{fmt(p.size)}</small>
                        <span className={p.enabled ? 'ok' : ''}>{p.enabled ? 'Enabled' : 'Disabled'}</span>
                        <Action disabled={!stopped} run={() => manage(p.enabled ? 'disable' : 'enable', p.file)}>
                            {p.enabled ? 'Disable' : 'Enable'}
                        </Action>
                        <Action
                            title="Delete plugin"
                            className="danger"
                            disabled={!stopped}
                            run={() => manage('delete', p.file)}
                        >
                            <Trash2 />
                        </Action>
                    </div>
                ))
            )}
        </div>
    );
}
function BotSetup({ s }) {
    const base = extra(s) + '/python',
        [data, error, refresh] = useFetch(base, 6000);
    return (
        <section className="stack">
            <h3>Python Environment</h3>
            <p>
                Upload your code and requirements.txt in <a href={link(s, 'files')}>Files</a>, or use the included
                Discord starter. Install only trusted requirements.
            </p>
            {data ? (
                <>
                    <Form
                        run={async ({ token }, form) => {
                            await api(base, { action: 'token', token });
                            form.reset();
                            refresh();
                            toast('Token saved. Restart to apply.');
                        }}
                    >
                        <label>
                            Discord token · {data.configured ? 'Saved' : 'Optional for custom bots'}
                            <input
                                type="password"
                                autoComplete="new-password"
                                required
                                name="token"
                                placeholder="DISCORD_TOKEN"
                            />
                        </label>
                        <div className="inline">
                            <button className="primary">Save Token</button>
                            {data.configured && (
                                <Action
                                    className="danger"
                                    run={async () => {
                                        if (confirm('Remove the Discord token?')) {
                                            await api(base, { action: 'token', token: '' });
                                            refresh();
                                        }
                                    }}
                                >
                                    Remove
                                </Action>
                            )}
                        </div>
                    </Form>
                    <Action
                        disabled={s.state !== 'offline' || data.installing}
                        run={async () => {
                            toast('Installation started. See Logs for progress.');
                            await api(base, { action: 'install' });
                            refresh();
                            toast('Requirements installed.');
                        }}
                    >
                        {data.installing ? 'Installing…' : 'Install Requirements'}
                    </Action>
                    <p>
                        Stop the bot before installing packages.{' '}
                        {data.environment ? 'Virtual environment created.' : ''}
                    </p>
                </>
            ) : (
                <Load error={error} />
            )}
        </section>
    );
}
function Config({ s }) {
    const base = srv(s),
        [data, err] = useFetch(base + '/startup');
    return (
        <div className="tools stack">
            <div className="line">
                <h3>
                    <Settings />
                    Settings
                </h3>
                {admin && (
                    <a className="btn" href={'/admin/servers/view/' + s.internal_id}>
                        Admin Settings
                    </a>
                )}
            </div>
            <div className="columns">
                <section className="stack">
                    <Form
                        run={async (v) => {
                            await api(base + '/settings/rename', v);
                            location.reload();
                        }}
                    >
                        <label>
                            Name
                            <input required name="name" defaultValue={s.name} />
                        </label>
                        <label>
                            Description
                            <input name="description" defaultValue={s.description} />
                        </label>
                        <button>Save Changes</button>
                    </Form>
                    {!data ? (
                        <Load error={err} />
                    ) : (
                        items(data).map((a) => (
                            <Form
                                key={a.env_variable}
                                run={async ({ value }) => {
                                    await api(base + '/startup/variable', { key: a.env_variable, value }, 'PUT');
                                    toast('Saved. Restart to apply startup changes.');
                                }}
                            >
                                <label>
                                    {a.name}
                                    <input defaultValue={a.server_value} name="value" disabled={!a.is_editable} />
                                </label>
                                {a.is_editable && <button>Save {a.name}</button>}
                            </Form>
                        ))
                    )}
                </section>
                {isBot(s) ? (
                    <BotSetup s={s} />
                ) : (
                    <section className="stack">
                        <h3>Server software</h3>
                        <p>Reinstall after changing the Minecraft version. Back up your files first.</p>
                        <Action
                            disabled={s.state !== 'offline'}
                            run={async () => {
                                if (confirm('Reinstall server software?')) {
                                    await api(base + '/settings/reinstall', {});
                                    location.assign(link(s, 'console'));
                                }
                            }}
                        >
                            Reinstall
                        </Action>
                    </section>
                )}
            </div>
        </div>
    );
}
function Records({ s, tab }) {
    const backups = tab === 'backups',
        base = srv(s) + '/' + tab,
        [data, err, refresh] = useFetch(base);
    return (
        <div className="tools stack">
            <div className="line">
                <h3>
                    {backups ? (
                        <>
                            <Archive />
                            Backups
                        </>
                    ) : (
                        <>
                            <Database />
                            Databases
                        </>
                    )}
                </h3>
                <Action
                    className="primary"
                    run={async () => {
                        const name = prompt(backups ? 'Backup name' : 'Database name');
                        if (!name) return;
                        await api(base, backups ? { name } : { database: name });
                        refresh();
                    }}
                >
                    <Plus />
                    Create {backups ? 'Backup' : 'Record'}
                </Action>
            </div>
            {!backups && (
                <p>
                    These are panel connection records. Provision the database and user separately on the
                    configured host.
                </p>
            )}
            {!data ? (
                <Load error={err} />
            ) : !items(data).length ? (
                <p>No {tab} yet.</p>
            ) : (
                items(data).map((r) => {
                    const url = base + '/' + (r.uuid || r.id);
                    return (
                        <div className="item wrap" key={url}>
                            <b>{r.name}</b>
                            {backups ? (
                                <>
                                    <small>{fmt(r.bytes)}</small>
                                    <Action run={() => download(url + '/download')}>
                                        <Download />
                                    </Action>
                                    <Action
                                        disabled={s.state !== 'offline'}
                                        run={async () => {
                                            if (confirm('Restore this backup over the current files?')) {
                                                await api(url + '/restore', { truncate: false });
                                                toast('Backup restored.');
                                            }
                                        }}
                                    >
                                        Restore
                                    </Action>
                                </>
                            ) : (
                                <>
                                    <span>
                                        {r.host.address}:{r.host.port} · {r.username}
                                    </span>
                                    {r.relationships && (
                                        <details>
                                            <summary>Password</summary>
                                            <code>{r.relationships.password.attributes.password}</code>
                                        </details>
                                    )}
                                </>
                            )}
                            <Action
                                className="danger"
                                title="Delete"
                                run={async () => {
                                    if (confirm('Delete ' + r.name + '?')) {
                                        await api(url, {}, 'DELETE');
                                        refresh();
                                    }
                                }}
                            >
                                <Trash2 />
                            </Action>
                        </div>
                    );
                })
            )}
        </div>
    );
}
export function Tools({ s, tab }) {
    if (tab === 'settings' || tab === 'startup') return <Config s={s} />;
    if (tab === 'users') return <Users s={s} />;
    if (tab === 'schedules') return <Schedules s={s} />;
    if (tab === 'activity') return <Activity s={s} />;
    if (tab === 'network') return <Network s={s} />;
    if (tab === 'plugins') return <Plugins s={s} />;
    if (!isBot(s) && tab === 'players') return <Players s={s} />;
    if (!isBot(s) && tab === 'subdomains') return <Subdomains s={s} />;
    if (['backups', 'databases'].includes(tab)) return <Records s={s} tab={tab} />;
    return <Files s={s} />;
}
