import { useEffect, useState } from 'react';
import {
    Search,
    Globe,
    Users,
    ShieldCheck,
    UserRound,
    Copy,
    Download,
    RefreshCw,
    Plus,
    Puzzle,
    ExternalLink,
} from 'lucide-react';
import { Action, Modal, Load, Form, api, useFetch, fmt, extra, link, admin, toast } from './core';

function VersionDialog({ project, base, close, refresh, stopped }) {
    const [data, error] = useFetch(base + '/catalog?project=' + project.id);
    const [selected, set] = useState(''),
        [fail, report] = useState(''),
        [busy, working] = useState(false);
    const version =
        data?.versions.find((v) => v.id === selected) ||
        data?.versions.find((v) => v.type === 'release') ||
        data?.versions[0];
    return (
        <Modal
            title={project.title}
            close={() => {
                if (!busy) close();
            }}
        >
            <p>{project.description}</p>
            {!data ? (
                <Load error={error} />
            ) : !version ? (
                <p>No compatible JAR under 32 MB for this server version.</p>
            ) : (
                <>
                    <label>
                        Compatible version
                        <select value={version.id} onChange={(e) => set(e.target.value)} disabled={busy}>
                            {data.versions.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {v.name} · {v.type}
                                </option>
                            ))}
                        </select>
                    </label>
                    <p className="fileLabel">
                        {version.file} · {fmt(version.size)}
                    </p>
                    {!!version.dependencies.length && (
                        <div className="stack">
                            <b>Required dependencies</b>
                            <p>Install these separately before starting the server.</p>
                            {version.dependencies.map((id, i) => (
                                <a
                                    href={'https://modrinth.com/project/' + encodeURIComponent(id)}
                                    target="_blank"
                                    rel="noreferrer"
                                    key={i}
                                >
                                    {id} ↗
                                </a>
                            ))}
                        </div>
                    )}
                    <p>Only install trusted plugins. They run with the server’s file access.</p>
                    {!stopped && <p>Stop your server before installing.</p>}
                    {fail && (
                        <p className="orderError" role="alert">
                            {fail}
                        </p>
                    )}
                    <Action
                        className="primary"
                        disabled={!stopped || busy}
                        run={async () => {
                            report('');
                            working(true);
                            try {
                                await api(base + '/install', { project: project.id, version: version.id });
                                refresh();
                                close();
                                toast('Installed ' + project.title + '. Start your server to load it.');
                            } catch (e) {
                                report(e.message);
                            } finally {
                                working(false);
                            }
                        }}
                    >
                        <Download />
                        Install plugin
                    </Action>
                </>
            )}
        </Modal>
    );
}
export function Catalog({ base, refresh, stopped, installed }) {
    const [term, setTerm] = useState(''),
        [page, setPage] = useState(0),
        [project, choose] = useState(null);
    const [data, error, reload] = useFetch(base + '/catalog?q=' + encodeURIComponent(term) + '&page=' + page);
    return (
        <section className="catalog stack">
            <form
                className="inline"
                onSubmit={(e) => {
                    e.preventDefault();
                    setPage(0);
                    setTerm(e.currentTarget.q.value.trim());
                    reload();
                }}
            >
                <input name="q" placeholder="Search Modrinth plugins" aria-label="Search plugins" maxLength={90} />
                <button className="primary">
                    <Search /> Search
                </button>
            </form>
            {!data ? (
                <>
                    <Load error={error} />
                    {error && <button onClick={reload}>Retry</button>}
                </>
            ) : (
                <>
                    <div className="line wrap">
                        <b>{term ? 'Search results' : 'Popular plugins'}</b>
                        <small className="capitalize">
                            {data.software} · {data.game || 'Unknown version'} · Modrinth
                        </small>
                    </div>
                    {!data.game && (
                        <p>
                            Finish installation or set your exact Minecraft version in Settings to install
                            compatible builds.
                        </p>
                    )}
                    <div className="columns">
                        {data.projects.map((p) => {
                            const exists = installed.some((x) => x.file.startsWith('MR-' + p.id + '-'));
                            return (
                                <section key={p.id} className="card pad stack pluginResult">
                                    <div className="inline">
                                        <div className="pluginIcon">
                                            <Puzzle />
                                            {p.icon && (
                                                <img
                                                    src={p.icon}
                                                    referrerPolicy="no-referrer"
                                                    onError={(e) => e.target.remove()}
                                                    alt=""
                                                />
                                            )}
                                        </div>
                                        <div>
                                            <h3>{p.title}</h3>
                                            <small>by {p.author}</small>
                                        </div>
                                    </div>
                                    <p>{p.description}</p>
                                    <div className="line wrap">
                                        <a
                                            href={'https://modrinth.com/project/' + p.id}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline"
                                        >
                                            <ExternalLink />
                                            {Intl.NumberFormat('en', { notation: 'compact' }).format(
                                                p.downloads,
                                            )}{' '}
                                            downloads
                                        </a>
                                        <button
                                            className={exists ? '' : 'primary'}
                                            disabled={exists || !data.game}
                                            onClick={() => choose(p)}
                                        >
                                            {exists ? 'Installed' : 'View versions'}
                                        </button>
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                    {!data.projects.length && <p>No plugins matched your search. Try a different name.</p>}
                    {(page > 0 || data.total > 6) && (
                        <div className="line">
                            <button disabled={!page} onClick={() => setPage(page - 1)}>
                                Previous
                            </button>
                            <small>Page {page + 1}</small>
                            <button
                                disabled={page >= 999 || (page + 1) * 6 >= data.total}
                                onClick={() => setPage(page + 1)}
                            >
                                Next
                            </button>
                        </div>
                    )}
                </>
            )}
            {project && (
                <VersionDialog
                    base={base}
                    project={project}
                    refresh={refresh}
                    stopped={stopped}
                    close={() => choose(null)}
                />
            )}
        </section>
    );
}
const actions = {
    kick: 'Kick',
    ban: 'Ban',
    pardon: 'Unban',
    op: 'Give OP',
    deop: 'Remove OP',
    whitelist: 'Add to whitelist',
    unwhitelist: 'Remove from whitelist',
    survival: 'Survival',
    creative: 'Creative',
    adventure: 'Adventure',
    spectator: 'Spectator',
};
export function Players({ s }) {
    const base = extra(s) + '/players';
    const [data, error, refresh] = useFetch(base);
    const [filter, select] = useState('All'),
        [name, setName] = useState(''),
        [action, setAction] = useState('kick'),
        [query, setQuery] = useState(''),
        [limit, expand] = useState(25);
    useEffect(() => {
        refresh();
    }, [s.state]);
    if (!data) return <Load error={error} />;
    const online = s.state === 'running' && data.running;
    const rows = data.rows.filter(
        (r) =>
            (filter === 'All' || r.flags.includes(filter)) && r.name.toLowerCase().includes(query.toLowerCase()),
    );
    async function send(a, user) {
        const label = actions[a] || 'Turn whitelist ' + (a === 'whitelist-on' ? 'on' : 'off');
        if (!confirm(label + (user ? ' · ' + user : '') + '?')) return;
        await api(base, { action: a, name: user });
        toast('Command sent. Check the console for the result.');
        setTimeout(refresh, 800);
    }
    return (
        <section className="stack tools mcTools">
            <div className="line wrap">
                <h3>
                    <Users /> Player Manager
                </h3>
                <button onClick={refresh}>
                    <RefreshCw /> Refresh
                </button>
            </div>
            <div className="line wrap card pad">
                <div>
                    <h2>
                        {!online
                            ? 'Server offline'
                            : data.online == null
                              ? 'Online list unavailable'
                              : data.online + ' / ' + data.max + ' online'}
                    </h2>
                    <p>
                        {!online
                            ? 'Saved players are available. Start the server for live actions.'
                            : 'Refresh to check who is online.'}
                    </p>
                </div>
                <div className="inline wrap">
                    <ShieldCheck />
                    Whitelist {data.whitelist == null ? 'unknown' : data.whitelist ? 'on' : 'off'}
                    <Action
                        disabled={!online}
                        run={() => send(data.whitelist ? 'whitelist-off' : 'whitelist-on', '')}
                    >
                        {data.whitelist ? 'Disable' : 'Enable'}
                    </Action>
                </div>
            </div>
            <Form run={() => send(action, name.trim())}>
                <div className="inline wrap controlsRow">
                    <label>
                        Player
                        <input
                            required
                            aria-label="Player name"
                            value={name}
                            pattern="[A-Za-z0-9_]{1,16}"
                            maxLength={16}
                            placeholder="Minecraft username"
                            onChange={(e) => setName(e.target.value)}
                        />
                    </label>
                    <label>
                        Action
                        <select value={action} onChange={(e) => setAction(e.target.value)}>
                            {Object.entries(actions).map(([v, t]) => (
                                <option key={v} value={v}>
                                    {t}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button className="primary" disabled={!online || !name.trim()}>
                        Run action
                    </button>
                </div>
            </Form>
            <div className="line wrap controlsRow">
                <input
                    placeholder="Find a player"
                    aria-label="Find player"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        expand(25);
                    }}
                />
                <select
                    aria-label="Player filter"
                    value={filter}
                    onChange={(e) => {
                        select(e.target.value);
                        expand(25);
                    }}
                >
                    {['All', 'Online', 'Operator', 'Whitelisted', 'Banned'].map((f) => (
                        <option key={f}>{f}</option>
                    ))}
                </select>
            </div>
            {data.warning && <p>Some saved player files could not be read.</p>}
            <div>
                {rows.slice(0, limit).map((r) => (
                    <div className="item wrap" key={r.name}>
                        <h3>
                            <UserRound />
                            {r.name}
                        </h3>
                        {r.flags
                            .filter((f) => f !== 'Known' || r.flags.length === 1)
                            .map((f) => (
                                <small key={f} className={f === 'Online' ? 'ok' : ''}>
                                    {f}
                                </small>
                            ))}
                        <button
                            onClick={() => {
                                setName(r.name);
                                setAction(
                                    r.flags.includes('Banned')
                                        ? 'pardon'
                                        : r.flags.includes('Online')
                                          ? 'kick'
                                          : 'whitelist',
                                );
                                document.querySelector('[aria-label="Player name"]')?.focus();
                            }}
                        >
                            Manage
                        </button>
                    </div>
                ))}
            </div>
            {rows.length > limit && <button onClick={() => expand(limit + 25)}>Show more</button>}
            {!rows.length && (
                <p>
                    {data.rows.length
                        ? 'No players match this filter.'
                        : 'No saved players yet. You can enter a username above.'}
                </p>
            )}
            <a href={link(s, 'console')}>Open console ↗</a>
        </section>
    );
}
export function Subdomains({ s }) {
    const base = extra(s) + '/subdomains';
    const [data, err, refresh] = useFetch(base),
        [status, setStatus] = useState(null);
    if (!data) return <Load error={err} />;
    const d = data.domain;
    const update = async (body) => {
        try {
            await api(base, body);
            setStatus(null);
        } finally {
            refresh();
        }
    };
    return (
        <section className="stack tools mcTools">
            <div className="line wrap">
                <h3>
                    <Globe /> Subdomains
                </h3>
                <small>{(d ? d.automatic : data.automatic) ? 'Cloudflare DNS' : 'Manual DNS'}</small>
            </div>
            {!d ? (
                <section className="card pad stack">
                    <h2>Connect a Minecraft address</h2>
                    <p>
                        {data.suffix ? 'Choose a name under ' + data.suffix + '.' : 'Use a subdomain you control.'}{' '}
                        {data.automatic
                            ? 'The panel will publish the DNS records.'
                            : 'Save your address to see the DNS records to add at your provider.'}
                    </p>
                    {data.suffix && !data.target ? (
                        <p>Ask the admin to set a public game hostname in Branding & Settings.</p>
                    ) : (
                        <Form run={(v) => update({ ...v, action: 'create' })}>
                            <label>
                                {data.suffix ? 'Subdomain name' : 'Full subdomain'}
                                <div className="inline wrap domainInput">
                                    <input
                                        name="name"
                                        required
                                        maxLength={data.suffix ? 63 : 230}
                                        placeholder={data.suffix ? 'survival' : 'play.example.com'}
                                    />
                                    {data.suffix && <b>.{data.suffix}</b>}
                                </div>
                            </label>
                            {data.target ? (
                                <p>
                                    Game server · {data.target} · Port {data.port}
                                </p>
                            ) : (
                                <label>
                                    Public game hostname or IPv4
                                    <input name="target" required placeholder="node.example.com" />
                                </label>
                            )}
                            <button className="primary" disabled={!data.port}>
                                <Plus />
                                {data.automatic ? 'Create subdomain' : 'Save and show DNS records'}
                            </button>
                        </Form>
                    )}
                </section>
            ) : (
                <>
                    <div className="line wrap card pad">
                        <div>
                            <h2>{d.hostname}</h2>
                            <p>
                                {status?.address && status?.service
                                    ? 'DNS verified'
                                    : status
                                      ? 'DNS pending'
                                      : 'DNS verification needed'}
                            </p>
                        </div>
                        <div className="inline wrap">
                            <Action
                                run={async () => {
                                    await navigator.clipboard.writeText(d.hostname);
                                    toast('Address copied.');
                                }}
                            >
                                <Copy />
                                Copy
                            </Action>
                            <Action
                                className="primary"
                                run={async () => setStatus(await api(base, { action: 'verify' }))}
                            >
                                <RefreshCw /> Verify DNS
                            </Action>
                        </div>
                    </div>
                    {d.port !== data.port && (
                        <p className="orderError">The primary port changed. Remove and recreate this address.</p>
                    )}
                    <p>
                        {d.automatic
                            ? 'Use Retry if the initial DNS request failed.'
                            : 'Add both records to your DNS provider. Use DNS only, with proxying off.'}{' '}
                        DNS changes may take time to appear.
                    </p>
                    {d.records.map((r) => (
                        <div className="card pad stack dnsRecord" key={r.type}>
                            <div className="line wrap">
                                <b>{r.type}</b>
                                {status && (
                                    <small>
                                        {(r.data ? status.service : status.address) ? 'Verified' : 'Pending'}
                                    </small>
                                )}
                            </div>
                            <span>{r.name}</span>
                            <code>
                                {r.data
                                    ? [r.data.priority, r.data.weight, r.data.port, r.data.target].join(' ')
                                    : r.content}
                            </code>
                            {r.data && <small>Priority · Weight · Port · Target</small>}
                        </div>
                    ))}
                    <div className="inline wrap">
                        {d.automatic && <Action run={() => update({ action: 'retry' })}>Retry publishing</Action>}
                        <Action
                            className="danger"
                            run={() =>
                                confirm(
                                    d.automatic
                                        ? 'Remove this address and its managed DNS records?'
                                        : 'Forget this address? Remove the DNS records separately at your provider.',
                                ) && update({ action: 'delete' })
                            }
                        >
                            Remove subdomain
                        </Action>
                    </div>
                </>
            )}
            {admin && <a href="/admin/settings">Configure Minecraft DNS in Branding & Settings ↗</a>}
        </section>
    );
}
