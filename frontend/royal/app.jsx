import { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
    House,
    Globe,
    Boxes,
    Bot,
    FolderClosed,
    Database,
    Settings,
    Headset,
    Wallet,
    LogOut,
    ShieldCheck,
    Search,
    ChevronDown,
    Menu,
    Puzzle,
    UserRound,
    Users,
    Server,
    MapPin,
    Network,
    KeyRound,
    Package,
    Palette,
    X,
    ArrowRight,
    Timer,
    HardDrive,
    SquareTerminal,
    ChartNoAxesCombined,
    Plus,
    RotateCw,
    Power,
    Play,
    Trash2,
    SlidersHorizontal,
    ScrollText,
    BookOpen,
} from 'lucide-react';
import {
    admin,
    el,
    u,
    b,
    name,
    path,
    playit,
    Logo,
    api,
    items,
    useFetch,
    srv,
    extra,
    create,
    link,
    isBot,
    pluginOK,
    vars,
    address,
    duration,
    fmt,
    Python,
    Art,
    Notices,
    Action,
    Load,
    toast,
} from './core';
import Auth from './auth';
import { Account, Support } from './pages';
import { Billing, OrderPrompt } from './orders';
import { Tools } from './tools';
import './app.css';
const management = path.startsWith('/admin');
const shortcuts = [
    ['/files', 'File Manager', FolderClosed],
    ['/plugins', 'Plugin Manager', Puzzle],
    ['/databases', 'Databases', Database],
    ['/players', 'Player Manager', Users],
    ['/subdomains', 'Subdomains', Globe],
];
function navigation(servers, current) {
    const mc = servers.filter((s) => !isBot(s)),
        bots = servers.filter(isBot);
    const inMC = current ? !isBot(current) : path === '/minecraft' || shortcuts.some(([href]) => path === href);
    const inBot = current ? isBot(current) : path === '/bots';
    const home = !inMC && !inBot;
    const focus = current || (mc.length === 1 ? mc[0] : null);
    const tools =
        inMC && mc.length
            ? shortcuts
                  .filter(
                      ([href]) =>
                          href !== '/subdomains' ||
                          admin ||
                          (focus ? focus.server_owner : mc.some((s) => s.server_owner)),
                  )
                  .filter(([href]) => href !== '/plugins' || (focus ? pluginOK(focus) : mc.some(pluginOK)))
                  .map(([href, label, Icon]) => [focus ? link(focus, href.slice(1)) : href, label, Icon])
            : [];
    return [
        ['/', 'Dashboard', House],
        ...(admin && home ? [['/admin', 'Admin Panel', ShieldCheck]] : []),
        ...(mc.length && (inMC || (home && !admin)) ? [['/minecraft', b.minecraft, Boxes]] : []),
        ...(bots.length && (inBot || (home && !admin)) ? [['/bots', b.bots, Bot]] : []),
        ...tools,
        ['/account', 'Settings', Settings],
        ['/support', 'Support', Headset],
        ['/billing', admin ? 'Service Orders' : 'Billing', Wallet],
    ];
}
const controls = [
    ['/admin/settings', 'Branding & Settings', Palette],
    ['/admin/servers', 'Servers & Bots', Server],
    ['/billing', 'Service Orders', Wallet],
    ['/admin/users', 'Users', Users],
    ['/admin/allocations', 'Allocations', Network],
    ['/admin/databases', 'Database Hosts', Database],
    ['/admin/locations', 'Locations', MapPin],
    ['/admin/nests', 'Software', Package],
    ['/admin/api', 'Application API', KeyRound],
    ['/admin/browser', 'Themes', Puzzle],
    ...(playit ? [['/admin/playit', 'Playit.gg', Network]] : []),
    ['/support', 'Support', Headset],
];
async function logout() {
    await api('/auth/logout', {});
    location.assign('/auth/login');
}
function Shell({ servers, current }) {
    const [open, toggle] = useState(false),
        [menu, setMenu] = useState(false),
        [query, setQuery] = useState(''),
        ref = useRef();
    const nav = navigation(servers, current);
    const links = management ? [...nav.slice(0, 2), ...controls] : nav;
    const results = [
        ...servers
            .filter((s) =>
                current
                    ? isBot(current) === isBot(s)
                    : path === '/bots'
                      ? isBot(s)
                      : path === '/minecraft' || shortcuts.some(([href]) => href === path)
                        ? !isBot(s)
                        : true,
            )
            .map((s) => [link(s), s.name, isBot(s) ? Bot : Boxes]),
        ...nav,
        ...(admin ? controls.filter(([href]) => !nav.some(([url]) => url === href)) : []),
    ]
        .filter(([, t]) => t.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 9);
    const selected = nav.some(([href]) => href === path)
        ? path
        : current
          ? isBot(current)
              ? '/bots'
              : '/minecraft'
          : path;
    useEffect(() => {
        function key(e) {
            if (e.key === 'Escape') {
                toggle(false);
                setMenu(false);
                setQuery('');
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                ref.current.focus();
            }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);
    return (
        <>
            {open && <button className="shade" onClick={() => toggle(false)} aria-label="Close navigation" />}
            <aside className={open ? 'visible' : ''}>
                <Logo />
                <nav>
                    {links.map(([href, t, Icon]) => (
                        <a
                            className={
                                selected === href || (href.startsWith('/admin/') && path.startsWith(href + '/'))
                                    ? 'selected'
                                    : ''
                            }
                            href={href}
                            key={href}
                        >
                            <Icon />
                            {t}
                        </a>
                    ))}
                    <Action run={logout}>
                        <LogOut />
                        Logout
                    </Action>
                </nav>
                <small>Discord · {b.discord}</small>
            </aside>
            <header className="top">
                <button className="hamb" aria-label="Open navigation" onClick={() => toggle(!open)}>
                    {open ? <X /> : <Menu />}
                </button>
                <div className="search">
                    <Search />
                    <input
                        ref={ref}
                        aria-label="Search"
                        placeholder="Search anything..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onBlur={() => setTimeout(() => setQuery(''), 180)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && results[0]) location.assign(results[0][0]);
                        }}
                    />
                    {query && (
                        <div className="popup">
                            {results.length
                                ? results.map(([url, t, I], i) => (
                                      <a href={url} key={i}>
                                          <I />
                                          {t}
                                      </a>
                                  ))
                                : 'No matches'}
                        </div>
                    )}
                </div>
                <div className="profile">
                    <button onClick={() => setMenu(!menu)} aria-expanded={menu}>
                        <i>
                            <UserRound />
                        </i>
                        <span>
                            {u.username}
                            <small>{admin ? 'Owner' : 'Member'}</small>
                        </span>
                        <ChevronDown />
                    </button>
                    {menu && (
                        <div className="popup">
                            <a href="/account">
                                <Settings />
                                My Account
                            </a>
                            {admin && (
                                <a href="/admin">
                                    <ShieldCheck />
                                    Admin Panel
                                </a>
                            )}
                            <Action run={logout}>
                                <LogOut />
                                Logout
                            </Action>
                        </div>
                    )}
                </div>
            </header>
        </>
    );
}
function State({ s }) {
    return (
        <span className={'status ' + s.state}>
            <i />
            {{
                running: 'Online',
                offline: 'Offline',
                starting: 'Starting',
                stopping: 'Stopping',
                installing: 'Installing',
                suspended: 'Suspended',
            }[s.state] || s.state}
        </span>
    );
}
function PowerButtons({ s, compact = false }) {
    const bot = isBot(s),
        off = s.state === 'offline',
        busy = !['offline', 'running', 'starting'].includes(s.state);
    const power = async (signal) => {
        await api(srv(s) + '/power', { signal });
        toast(signal[0].toUpperCase() + signal.slice(1) + ' requested.');
        window.dispatchEvent(new Event('sync'));
    };
    return (
        <div className={'commands ' + (compact ? 'compact' : '')}>
            {bot && (
                <>
                    <a className="btn" href={link(s, 'settings')}>
                        <SlidersHorizontal />
                        Manage
                    </a>
                    <a className="btn" href={link(s, 'console')}>
                        <ScrollText />
                        Logs
                    </a>
                </>
            )}
            {(!bot || off) && (
                <Action disabled={busy || !off} run={() => power('start')}>
                    <Play />
                    Start
                </Action>
            )}
            {s.state === 'stopping' && (
                <Action
                    className="danger"
                    run={() => confirm('Force the process to exit? Unsaved data may be lost.') && power('kill')}
                >
                    Force Stop
                </Action>
            )}
            {(!bot || !off) && (
                <Action disabled={busy || off} className="stop" run={() => power('stop')}>
                    <Power />
                    Stop
                </Action>
            )}
            {!compact && (
                <Action disabled={busy || off} run={() => power('restart')}>
                    <RotateCw />
                    Restart
                </Action>
            )}
            {compact && !bot && (
                <a className="btn violet" href={link(s, 'settings')}>
                    <Settings />
                    Settings
                </a>
            )}
            {!compact && admin && (
                <Action
                    className="danger"
                    run={async () => {
                        if (confirm('Delete ' + s.name + ' and all its files and backups permanently?')) {
                            await api('/admin/servers/view/' + s.internal_id + '/delete', {});
                            location.assign(bot ? '/bots' : '/minecraft');
                        }
                    }}
                >
                    <Trash2 />
                    Delete
                </Action>
            )}
        </div>
    );
}
function Service({ s, compact = false }) {
    const bot = isBot(s),
        v = vars(s);
    return (
        <div className={'service ' + (compact ? 'small ' : '') + (bot ? 'bot' : '')}>
            <a className="thumb" href={link(s)}>
                {bot ? <Python /> : <Art />}
            </a>
            <div className="details">
                <h2>
                    <a href={link(s)}>{s.name}</a>
                </h2>
                <State s={s} />
                {bot ? (
                    <>
                        <p>Python 3 · {v.BOT_FILE || 'bot.py'}</p>
                        <p>Uptime · {duration(s.r.uptime || 0)}</p>
                    </>
                ) : (
                    <>
                        <p>
                            IP ·{' '}
                            <button
                                className="copy"
                                title="Copy address"
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(address(s));
                                        toast('Address copied');
                                    } catch {
                                        toast(address(s));
                                    }
                                }}
                            >
                                {address(s)}
                            </button>
                        </p>
                        <p className="capitalize">
                            {s.software} · {v.MINECRAFT_VERSION || 'latest'}
                        </p>
                        <p>
                            RAM · {fmt(s.r.memory_bytes)} / {s.limits.memory} MB
                        </p>
                    </>
                )}
            </div>
            <PowerButtons s={s} compact={compact} />
        </div>
    );
}
function SmallCard({ list, s, select, bot = false }) {
    const title = bot ? b.bots : b.minecraft,
        Icon = bot ? Bot : Boxes;
    return (
        <section className="card short">
            <div className="sectionHead">
                <h3>
                    <Icon />
                    {title}
                </h3>
                {list.length > 1 && (
                    <select
                        aria-label={'Select ' + title}
                        value={s.identifier}
                        onChange={(e) => select(e.target.value)}
                    >
                        {list.map((s) => (
                            <option value={s.identifier} key={s.identifier}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                )}
                {s && (
                    <a className="btn primary" href={link(s)}>
                        <Settings />
                        Manage {bot ? 'Bot' : 'Server'}
                    </a>
                )}
            </div>
            <Service s={s} compact />
        </section>
    );
}
function Console({ s, small = false, switchTo }) {
    const [text, setText] = useState(''),
        [cleared, clear] = useState([]),
        [logs, error] = useFetch(s ? extra(s) + '/logs' : null, 2000),
        ref = useRef();
    let lines = logs?.lines || [];
    if (cleared.length && lines[cleared.length - 1] === cleared.at(-1)) lines = lines.slice(cleared.length);
    const output = lines
        .slice(small ? -8 : -220)
        .join('\n')
        .replace(/\x1b\[[0-9;]*m/g, '');
    useEffect(() => {
        if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }, [output]);
    return (
        <section className={'card console ' + (small ? 'small' : '')}>
            <div className="sectionHead">
                <h3>
                    <SquareTerminal />
                    {small ? (isBot(s) ? 'Live Logs' : 'Live Console') : isBot(s) ? 'Bot Logs' : 'Server Console'}
                </h3>
                {switchTo ||
                    (small ? (
                        s && (
                            <a className="inline" href={link(s, 'console')}>
                                {s.name} ↗
                            </a>
                        )
                    ) : (
                        <button onClick={() => clear(logs?.lines || [])}>Clear</button>
                    ))}
            </div>
            <pre ref={ref}>
                {output
                    ? output.split('\n').map((l, i) => (
                          <div key={i}>
                              <span>{l.match(/^\[.*?\]/)?.[0]}</span>
                              {l.replace(/^\[.*?\]/, '')}
                          </div>
                      ))
                    : error || 'Waiting for console output…'}
            </pre>
            <form
                className="inline"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (!text.trim()) return;
                    try {
                        await api(srv(s) + '/command', { command: text });
                        setText('');
                    } catch (e) {
                        toast(e.message, true);
                    }
                }}
            >
                <input
                    aria-label="Command"
                    value={text}
                    disabled={!s}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a command..."
                />
                <button disabled={!s || !text.trim()} className="primary">
                    Send
                </button>
            </form>
        </section>
    );
}
const percent = (a, total) => (total ? Math.round((a * 100) / total) : 0);
const mib = 1048576;
function Monitor({ list }) {
    const total = (f) => list.reduce((n, s) => n + f(s), 0);
    const stats = [
        ['CPU', Math.round(total((s) => s.r.cpu_absolute || 0)), '#3e9dff'],
        [
            'RAM',
            percent(
                total((s) => s.r.memory_bytes || 0),
                mib * total((s) => s.limits.memory),
            ),
            '#00edab',
        ],
        [
            'Disk',
            percent(
                total((s) => s.r.disk_bytes || 0),
                mib * total((s) => s.limits.disk),
            ),
            '#ffc953',
        ],
        ['Online', percent(list.filter((s) => s.state === 'running').length, list.length), '#b444ff'],
    ];
    return (
        <section className="card monitor">
            <div className="sectionHead">
                <h3>
                    <ChartNoAxesCombined />
                    System Monitor
                </h3>
            </div>
            <div className="rings">
                {stats.map(([label, v, color]) => (
                    <div key={label}>
                        <span style={{ '--p': Math.min(100, v) + '%', '--c': color }}>
                            <b>{v}%</b>
                        </span>
                        {label}
                    </div>
                ))}
            </div>
        </section>
    );
}
function Dashboard({ servers }) {
    const bots = servers.filter(isBot),
        mc = servers.filter((s) => !isBot(s)),
        active = (a) => a.filter((s) => s.state === 'running').length;
    const [chosen, choose] = useState({});
    const selected = (list, kind) =>
        list.find((s) => s.identifier === chosen[kind]) || list.find((s) => s.state === 'running') || list[0];
    const server = selected(mc, 'mc'),
        bot = selected(bots, 'bot');
    const current = chosen.last === 'bot' ? bot || server : server || bot;
    const pick = (kind, id) => choose((prev) => ({ ...prev, [kind]: id, last: kind }));
    const up = Math.max(0, ...servers.map((s) => s.r.uptime || 0)),
        disk = servers.reduce((n, s) => n + (s.r.disk_bytes || 0), 0),
        limit = servers.reduce((n, s) => n + s.limits.disk * mib, 0);
    const summary = [
        ...(mc.length
            ? [[<Art tile="block" />, b.minecraft, mc.length, active(mc) + ' active', '/minecraft']]
            : []),
        ...(bots.length ? [[<Python small />, b.bots, bots.length, active(bots) + ' active', '/bots']] : []),
        [<Timer />, 'Longest Uptime', duration(up), null, '#monitor'],
        [
            <HardDrive />,
            'Total Storage',
            fmt(disk) + ' / ' + fmt(limit),
            null,
            servers.length === 1 ? link(current, 'files') : '/billing',
        ],
    ];
    const intro =
        b.intro !== 'Your Minecraft & Python Bot Hosting Panel' || (server && bot)
            ? b.intro
            : server
              ? 'Manage your Minecraft hosting'
              : bot
                ? 'Manage your Python bots'
                : admin
                  ? 'Manage your hosting panel'
                  : 'Your hosting dashboard';
    return (
        <>
            <section
                className="hero card"
                style={{
                    backgroundImage: 'linear-gradient(90deg,#060321ca,transparent 75%),url("' + b.banner + '")',
                }}
            >
                <h1>
                    {b.welcome}
                    <strong>{u.username}!</strong>
                </h1>
                <p>{intro}</p>
                <a className="btn primary" href={current ? link(current) : admin ? '/admin' : '/billing'}>
                    {current ? b.cta : admin ? 'Open Admin Panel' : 'Buy Hosting'} <ArrowRight />
                </a>
            </section>
            {b.announcement && <div className="card announce">{b.announcement}</div>}
            {!admin && <OrderPrompt empty={!current} />}
            {current && (
                <>
                    <div className={'metrics' + (summary.length === 3 ? ' three' : '')}>
                        {summary.map(([icon, title, value, sub, url], i) => (
                            <a className="card metric" href={url} key={i}>
                                {icon}
                                <div>
                                    {title}
                                    <strong>
                                        {value} {sub && <small>{sub}</small>}
                                    </strong>
                                    {i === summary.length - 1 && (
                                        <progress value={Math.min(100, percent(disk, limit))} max={100} />
                                    )}
                                </div>
                            </a>
                        ))}
                    </div>
                    <div className={server && bot ? 'pair' : 'solo'}>
                        {server && <SmallCard list={mc} s={server} select={(id) => pick('mc', id)} />}
                        {bot && <SmallCard list={bots} s={bot} select={(id) => pick('bot', id)} bot />}
                    </div>
                    <div id="monitor" className="pair">
                        <Console
                            key={current.uuid}
                            s={current}
                            small
                            switchTo={
                                server && bot ? (
                                    <select
                                        aria-label="Console service"
                                        value={current.identifier}
                                        onChange={(e) =>
                                            pick(e.target.value === bot.identifier ? 'bot' : 'mc', e.target.value)
                                        }
                                    >
                                        {[server, bot].map((s) => (
                                            <option key={s.uuid} value={s.identifier}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                ) : null
                            }
                        />
                        <Monitor list={servers} />
                    </div>
                </>
            )}
        </>
    );
}
function Chart({ s }) {
    const [series, set] = useState([]);
    const mem = percent(s.r.memory_bytes, s.limits.memory * mib);
    useEffect(() => {
        set((prev) => [...prev.slice(-39), Math.max(0, Math.min(100, s.r.cpu_absolute || 0))]);
    }, [s.r]);
    const points = series.map((p, i) => (i * 600) / Math.max(1, series.length - 1) + ',' + (103 - p)).join(' ');
    return (
        <section className="card chart">
            <h3>{isBot(s) ? 'Bot' : 'Server'} Stats</h3>
            <div className="line">
                <svg viewBox="0 0 600 108" preserveAspectRatio="none">
                    <defs>
                        <linearGradient id={'a' + s.identifier} x2="0" y2="1">
                            <stop stopColor="var(--accent)" />
                            <stop offset="1" stopColor="var(--accent)" stopOpacity=".05" />
                        </linearGradient>
                    </defs>
                    <polygon fill={'url(#a' + s.identifier + ')'} points={'0,108 ' + points + ' 600,108'} />
                    <polyline fill="none" stroke="#c638ff" strokeWidth="2.5" points={points} />
                </svg>
                <div>
                    <b>CPU {Math.round(s.r.cpu_absolute || 0)}%</b>
                    <p>RAM {mem || 0}%</p>
                    <span>{fmt(s.r.disk_bytes)} disk</span>
                </div>
            </div>
        </section>
    );
}
function Detail({ s, tab = 'overview' }) {
    const bot = isBot(s);
    const tabs = [
        ['overview', 'Overview'],
        ['console', bot ? 'Logs' : 'Console'],
        ['files', 'Files'],
        ...(pluginOK(s) ? [['plugins', 'Plugins']] : []),
        ...(!bot
            ? [['players', 'Players'], ...(admin || s.server_owner ? [['subdomains', 'Subdomains']] : [])]
            : []),
        ['settings', 'Settings'],
        ['backups', 'Backups'],
        ['databases', 'Databases'],
        ['users', 'Users'],
        ['schedules', 'Schedules'],
        ['activity', 'Activity'],
        ...(!bot ? [['network', 'Network'], ...(playit ? [['playit', 'Playit']] : [])] : []),
    ];
    return (
        <article className="card detail">
            <Service s={s} />
            <div className="tabs">
                {tabs.map(([t, label]) => (
                    <a key={t} className={t === tab ? 'selected' : ''} href={link(s, t)}>
                        {label}
                    </a>
                ))}
            </div>
            {tab === 'overview' ? (
                <Chart s={s} />
            ) : tab === 'console' ? (
                <Console s={s} />
            ) : (
                <Tools s={s} tab={tab} />
            )}
        </article>
    );
}
function Main() {
    const [data, err, refresh] = useFetch(
            path === '/account' && location.search.includes('setup2fa')
                ? null
                : admin &&
                    (/^\/server\//.test(path) ||
                        [
                            '/minecraft',
                            '/bots',
                            '/files',
                            '/plugins',
                            '/databases',
                            '/players',
                            '/subdomains',
                        ].includes(path))
                  ? '/api/client?type=admin-all&per_page=100'
                  : '/api/client?per_page=100',
            12000,
        ),
        [stats, set] = useState({});
    useEffect(() => {
        let done = false,
            t;
        async function poll() {
            if (!data || (!['/', '/minecraft', '/bots'].includes(path) && !path.startsWith('/server/'))) return;
            const entries = await Promise.all(
                items(data)
                    .filter(
                        (s) =>
                            path === '/' ||
                            (path === '/minecraft' && !isBot(s)) ||
                            (path === '/bots' && isBot(s)) ||
                            [s.identifier, s.uuid].includes(path.split('/')[2]),
                    )
                    .map(async (s) => {
                        try {
                            return [s.identifier, (await api(srv(s) + '/resources')).attributes];
                        } catch {
                            return [s.identifier, null];
                        }
                    }),
            );
            if (!done) {
                set(Object.fromEntries(entries));
                t = setTimeout(poll, 3500);
            }
        }
        poll();
        window.addEventListener('sync', refresh);
        return () => {
            done = true;
            clearTimeout(t);
            window.removeEventListener('sync', refresh);
        };
    }, [data]);
    const servers = items(data).map((s) => ({
        ...s,
        state: stats[s.identifier]?.panel_status || stats[s.identifier]?.current_state || s.status || 'loading',
        r: stats[s.identifier]?.resources || {},
    }));
    const [_, route, id, tab] = path.split('/'),
        s = route === 'server' ? servers.find((v) => v.identifier === id || v.uuid === id) : undefined,
        bot = route === 'bots' || isBot(s || {}),
        list = servers.filter((s) => isBot(s) === bot),
        title = bot ? b.bots : b.minecraft;
    const menu = shortcuts.find(([href]) => href === path);
    const eligible = servers.filter(
        (v) =>
            !isBot(v) &&
            (route !== 'plugins' || pluginOK(v)) &&
            (route !== 'subdomains' || admin || v.server_owner),
    );
    const unavailable =
        (menu && !eligible.length) ||
        (!admin && ['minecraft', 'bots'].includes(route) && !list.length) ||
        (route === 'server' &&
            (!s ||
                (tab === 'plugins' && !pluginOK(s)) ||
                (tab === 'subdomains' && !admin && !s.server_owner) ||
                (isBot(s) && ['players', 'subdomains', 'network', 'playit'].includes(tab)))) ||
        (route.startsWith('server') && route !== 'server');
    return (
        <>
            <Shell servers={servers} current={s} />
            <main className="workspace stack">
                {route === 'account' ? (
                    <Account />
                ) : !data ? (
                    <Load error={err} />
                ) : unavailable ? (
                    <section className="card pad stack">
                        <h2>Service unavailable</h2>
                        <p>Choose a service you have access to from your dashboard.</p>
                        <a className="btn primary" href="/">
                            Back to Dashboard
                        </a>
                    </section>
                ) : path === '/' ? (
                    <Dashboard servers={servers} />
                ) : route === 'support' ? (
                    <Support />
                ) : route === 'billing' ? (
                    <Billing servers={servers} />
                ) : menu ? (
                    <>
                        <h1>{menu[1]}</h1>
                        {eligible.map((s) => (
                            <a className="card line picker" href={link(s, route)} key={s.uuid}>
                                <h3>
                                    {isBot(s) ? <Python /> : <Art />}
                                    {s.name}
                                </h3>
                                <ArrowRight />
                            </a>
                        ))}
                    </>
                ) : (
                    <>
                        <div className="line">
                            <h1>{title}</h1>
                            {s ? (
                                <a className="btn" href={bot ? '/bots' : '/minecraft'}>
                                    ← All {bot ? 'Bots' : 'Servers'}
                                </a>
                            ) : (
                                admin &&
                                list.length > 0 && (
                                    <a className="btn primary" href={create(bot)}>
                                        <Plus />
                                        Create {bot ? 'Bot' : 'Server'}
                                    </a>
                                )
                            )}
                        </div>
                        {route === 'server' ? (
                            s ? (
                                <Detail s={s} tab={tab} />
                            ) : (
                                <Load error="Service not found." />
                            )
                        ) : list.length ? (
                            list.map((s) => <Detail key={s.uuid} s={s} />)
                        ) : (
                            <Blank bot={bot} />
                        )}
                    </>
                )}
            </main>
        </>
    );
}
function Blank({ bot }) {
    return (
        <div className="card empty large">
            {bot ? <Python /> : <Art />}
            <div>
                <h2>{bot ? 'No bots yet' : 'No servers yet'}</h2>
                <a className="btn primary" href={create(bot)}>
                    Create {bot ? 'Bot' : 'Server'} <ArrowRight />
                </a>
            </div>
        </div>
    );
}
createRoot(el).render(
    <>
        <Notices />
        {!u ? <Auth /> : management ? <Shell servers={[]} /> : <Main />}
    </>,
);
