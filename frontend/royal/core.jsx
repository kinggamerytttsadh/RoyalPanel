import { useEffect, useState, useRef } from 'react';
import { LoaderCircle, X, CircleAlert } from 'lucide-react';
export const el = document.getElementById('app'),
    { brand: b, user: u, name, playit, mail } = JSON.parse(el.dataset.context);
export const admin = !!u?.root_admin,
    path = location.pathname.replace(/\/$/, '') || '/',
    csrf = document.querySelector('meta[name=csrf-token]').content;
document.documentElement.style.setProperty('--accent', b.accent);
export const srv = (s) => '/api/client/servers/' + s.identifier,
    extra = (s) => '/api/hosting/' + s.identifier,
    link = (s, t = '') => '/server/' + s.identifier + (t ? '/' + t : ''),
    isBot = (s) => s.software === 'python',
    pluginOK = (s) => ['paper', 'purpur', 'spigot', 'folia'].includes(s.software);
export const vars = (s) =>
    Object.fromEntries(
        s.relationships.variables.data.map(({ attributes: a }) => [a.env_variable, a.server_value]),
    );
export const create = (bot) => (admin ? '/admin/servers/new' + (bot ? '?type=python' : '') : '/billing');
export const fmt = (n) =>
    n >= 1073741824
        ? (n / 1073741824).toFixed(1) + ' GB'
        : n >= 1048576
          ? (n / 1048576).toFixed(1) + ' MB'
          : n > 1024
            ? Math.ceil(n / 1024) + ' KB'
            : (n || 0) + ' B';
export const duration = (n) =>
    Math.floor(n / 3600000) + 'h ' + Math.floor((n / 60000) % 60) + 'm ' + Math.floor((n / 1000) % 60) + 's';
export const values = (e) => Object.fromEntries(new FormData(e.currentTarget));
export const address = (s) => {
    const a = s.relationships.allocations.data.find((a) => a.attributes.is_default)?.attributes;
    return a
        ? (a.ip_alias || b.host || (a.ip === '0.0.0.0' ? location.hostname : a.ip)) + ':' + a.port
        : 'No port assigned';
};
export function toast(text, bad = false) {
    window.dispatchEvent(new CustomEvent('notice', { detail: { text, bad } }));
}
export function Notices() {
    const [msg, set] = useState(null);
    useEffect(() => {
        let t;
        const show = (e) => {
            set(e.detail);
            clearTimeout(t);
            t = setTimeout(() => set(null), 5000);
        };
        window.addEventListener('notice', show);
        return () => {
            clearTimeout(t);
            window.removeEventListener('notice', show);
        };
    }, []);
    return (
        msg && (
            <button role="alert" className={'rhToast ' + (msg.bad ? 'err' : '')} onClick={() => set(null)}>
                {msg.text}
                <X />
            </button>
        )
    );
}
export async function api(url, body, method = body === undefined ? 'GET' : 'POST', raw = false) {
    const form = body instanceof FormData;
    const r = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            ...(form ? {} : { 'Content-Type': 'application/json' }),
            'X-CSRF-Token': csrf,
        },
        body: form ? body : JSON.stringify(body),
    });
    const text = await r.text();
    let v;
    try {
        v = JSON.parse(text);
    } catch {
        v = {};
    }
    if (!r.ok) {
        if (r.status === 401 && u) location.assign('/auth/login');
        throw Error(v.errors?.[0]?.detail || v.error || v.message || 'Request failed (' + r.status + ')');
    }
    if (/^\/api\/client\?(?:type=admin-all&)?per_page=100$/.test(url) && v.meta.pagination.total_pages > 1) {
        for (let page = 2; page <= v.meta.pagination.total_pages; page++)
            v.data.push(...(await api(url + '&page=' + page)).data);
    }
    return raw ? text : v;
}
export function useFetch(url, interval = 0) {
    const [state, set] = useState({}),
        [version, refresh] = useState(0);
    useEffect(() => {
        if (!url) return;
        let stopped = false,
            t;
        const load = async () => {
            try {
                const data = await api(url);
                if (!stopped) set({ data, url });
            } catch (e) {
                if (!stopped) set({ error: e.message, url });
            }
            if (!stopped && interval) t = setTimeout(load, interval);
        };
        load();
        return () => {
            stopped = true;
            clearTimeout(t);
        };
    }, [url, version]);
    return [
        state.url === url ? state.data : null,
        state.url === url ? state.error : null,
        () => refresh((v) => v + 1),
    ];
}
export function Load({ error }) {
    return (
        <div className="rhLoad">
            {error ? (
                <>
                    <CircleAlert />
                    {error}
                </>
            ) : (
                <>
                    <LoaderCircle className="spin" />
                    Loading…
                </>
            )}
        </div>
    );
}
export const items = (data) => data?.data?.map((v) => v.attributes) || [];
export function Action({ run, children, disabled, ...rest }) {
    const [busy, set] = useState(false);
    return (
        <button
            type="button"
            {...rest}
            disabled={disabled || busy}
            onClick={async () => {
                set(true);
                try {
                    await run();
                } catch (e) {
                    toast(e.message, true);
                } finally {
                    set(false);
                }
            }}
        >
            {busy ? <LoaderCircle className="spin" /> : children}
        </button>
    );
}
export function Form({ run, children, ...rest }) {
    const [busy, set] = useState(false);
    return (
        <form
            {...rest}
            onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                set(true);
                try {
                    await run(values(e), e.currentTarget);
                } catch (e) {
                    toast(e.message, true);
                } finally {
                    set(false);
                }
            }}
        >
            <fieldset disabled={busy}>{children}</fieldset>
        </form>
    );
}
export function Modal({ title, close, children }) {
    const ref = useRef();
    useEffect(() => {
        ref.current.showModal();
    }, []);
    return (
        <dialog
            ref={ref}
            className="rhDialog"
            onCancel={close}
            onClick={(e) => {
                if (e.target === ref.current) close();
            }}
        >
            <div className="stack">
                <div className="line">
                    <h2>{title}</h2>
                    <button aria-label="Close" onClick={close}>
                        <X />
                    </button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
export function Python({ small = false }) {
    return (
        <svg viewBox="0 0 110 110" className={'python ' + (small ? 'mini' : '')} aria-label="Python">
            <defs>
                <linearGradient id="blue" x2="0.8" y2="1">
                    <stop stopColor="#67cdff" />
                    <stop offset=".65" stopColor="#237ad2" />
                    <stop offset="1" stopColor="#1945a9" />
                </linearGradient>
                <linearGradient id="gold" x2=".8" y2="1">
                    <stop stopColor="#ffea69" />
                    <stop offset="1" stopColor="#ffba00" />
                </linearGradient>
            </defs>
            {[0, 1].map((i) => (
                <g key={i} transform={i ? 'rotate(180 55 55)' : ''}>
                    <path
                        stroke={i ? '#ffe875' : '#70b8ed'}
                        fill={i ? 'url(#gold)' : 'url(#blue)'}
                        d="M55 3Q30 3 30 15V26H55V29H16C-1 29-2 78 16 78H26V66Q26 52 40 52H69Q81 52 81 39V16Q81 3 55 3Z"
                    />
                    <circle cx="42" cy="15" r="4" fill="#0d1743" />
                </g>
            ))}
        </svg>
    );
}
export function Art({ tile = 'world' }) {
    return <span aria-hidden className={'rhTile ' + tile} />;
}
export function Logo({ full = false }) {
    return (
        <a className={'rhLogo ' + (full ? 'full' : '')} href="/">
            <img alt="" src={b.logo} />
            <strong>{name}</strong>
            <span>{b.subtitle}</span>
            {full && <p>{b.tagline}</p>}
        </a>
    );
}
