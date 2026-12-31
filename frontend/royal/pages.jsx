import { SSH, Activity } from './advanced';
import { useState } from 'react';
import { BookOpen, Headset, Trash2 } from 'lucide-react';
import { api, u, b, admin, Art, Action, Modal, Form, toast, useFetch, Load, items } from './core';
function Security() {
    const [secret, set] = useState(''),
        [tokens, setTokens] = useState([]),
        [on, enable] = useState(u.use_totp);
    const url = '/api/client/account/two-factor';
    return (
        <>
            <Form
                run={async (v, f) => {
                    await api('/api/client/account/password', v, 'PUT');
                    toast('Password updated.');
                    f.reset();
                }}
            >
                <h3>Change Password</h3>
                <input required type="password" name="current_password" placeholder="Current password" />
                <input required minLength="8" type="password" name="password" placeholder="New password" />
                <input required type="password" name="password_confirmation" placeholder="Confirm password" />
                <button className="primary">Change Password</button>
            </Form>
            <h3>Two-Factor Authentication</h3>
            {tokens.length > 0 && (
                <div>
                    Save these recovery codes now.<pre>{tokens.join('\n')}</pre>
                </div>
            )}
            {on || secret ? (
                <Form
                    run={async (v) => {
                        const r = await api(url + (on ? '/disable' : ''), v);
                        setTokens(r.attributes?.tokens || []);
                        enable(!on);
                        set('');
                        toast('Security updated.');
                    }}
                >
                    {!on && (
                        <>
                            <p>Enter this setup key in your authenticator app.</p>
                            <code>{secret}</code>
                            <input name="code" required placeholder="Six-digit code" />
                        </>
                    )}
                    <input required name="password" type="password" placeholder="Confirm your password" />
                    <button>{on ? 'Disable' : 'Enable'} 2FA</button>
                </Form>
            ) : (
                <Action run={async () => set((await api(url)).data.secret)}>Set up 2FA</Action>
            )}
        </>
    );
}
function Keys() {
    const url = '/api/client/account/api-keys',
        [data, error, refresh] = useFetch(url),
        [key, set] = useState('');
    return (
        <>
            <Form
                run={async ({ description }, f) => {
                    set((await api(url, { description })).meta.secret_token);
                    refresh();
                    f.reset();
                }}
            >
                <input name="description" placeholder="Key description" required />
                <button className="primary">Create API Key</button>
            </Form>
            {key && (
                <div>
                    Save this key now. It will only appear once.
                    <p>
                        <code>{key}</code>
                    </p>
                </div>
            )}
            {!data ? (
                <Load error={error} />
            ) : (
                items(data).map((row) => (
                    <div className="item" key={row.identifier}>
                        <b>{row.description}</b>
                        <Action
                            className="danger"
                            run={async () => {
                                if (confirm('Revoke this key?')) {
                                    await api(url + '/' + row.identifier, {}, 'DELETE');
                                    refresh();
                                    set('');
                                }
                            }}
                        >
                            <Trash2 />
                            Revoke
                        </Action>
                    </div>
                ))
            )}
        </>
    );
}
export function Account() {
    const required = location.search.includes('setup2fa');
    const [tab, set] = useState(
        required
            ? 'Security'
            : { '/account/ssh': 'SSH', '/account/api': 'API', '/account/activity': 'Activity' }[
                  location.pathname
              ] || 'Account',
    );
    return (
        <>
            <div>
                <h1>Settings</h1>
                <p>
                    {required
                        ? 'Two-factor authentication is required. Set it up below and save your recovery codes before opening Dashboard.'
                        : 'Configure your account and hosting preferences'}
                </p>
            </div>
            <section className="artPage">
                <Art tile="racks" />
                <div className="stack">
                    <div className="tabs">
                        {(required ? ['Security'] : ['Account', 'Security', 'API', 'Activity', 'SSH']).map((t) => (
                            <button key={t} onClick={() => set(t)} className={t === tab ? 'selected' : ''}>
                                {t}
                            </button>
                        ))}
                    </div>
                    <section className="card pad stack">
                        {tab === 'Account' ? (
                            <>
                                <div className="item">
                                    <div>
                                        Username<h3>{u.username}</h3>
                                    </div>
                                </div>
                                <Form
                                    run={async (v) => {
                                        await api('/api/client/account/email', v, 'PUT');
                                        location.reload();
                                    }}
                                >
                                    <label>
                                        Email Address
                                        <input name="email" type="email" required defaultValue={u.email} />
                                    </label>
                                    <input
                                        name="password"
                                        type="password"
                                        placeholder="Current password"
                                        required
                                    />
                                    <button className="primary">Save Changes</button>
                                </Form>
                                {admin && (
                                    <a className="btn" href="/admin/settings">
                                        Edit Panel Branding
                                    </a>
                                )}
                            </>
                        ) : tab === 'Security' ? (
                            <Security />
                        ) : tab === 'SSH' ? (
                            <SSH />
                        ) : tab === 'Activity' ? (
                            <Activity />
                        ) : (
                            <Keys />
                        )}
                    </section>
                </div>
            </section>
        </>
    );
}
export function Support() {
    const url = '/api/hosting/tickets',
        [data, error, refresh] = useFetch(url),
        [modal, open] = useState(location.search ? 'new' : '');
    return (
        <>
            <div>
                <h1>Support</h1>
                <p>Contact us on Discord · {b.discord}</p>
            </div>
            <section className="artPage">
                <Art tile="headset" />
                <div className="columns">
                    <div className="card pad stack">
                        <h2>
                            <Headset /> Open a Ticket
                        </h2>
                        <p>Describe your issue and our team will help you soon.</p>
                        <button className="primary" onClick={() => open('new')}>
                            Create Ticket
                        </button>
                        {b.support && (
                            <a className="btn" href={b.support}>
                                Contact Support ↗
                            </a>
                        )}
                    </div>
                    <div className="card pad stack">
                        <h2>
                            <BookOpen /> Knowledge Base
                        </h2>
                        <p>Find answers to common questions and guides.</p>
                        {b.docs ? (
                            <a className="btn create" href={b.docs}>
                                Browse Articles
                            </a>
                        ) : (
                            <button className="create" onClick={() => open('docs')}>
                                Browse Articles
                            </button>
                        )}
                    </div>
                </div>
            </section>
            <h2>{admin ? 'All Tickets' : 'My Tickets'}</h2>
            {!data ? (
                <Load error={error} />
            ) : !data.rows.length ? (
                <p>No tickets yet.</p>
            ) : (
                data.rows.map((r) => (
                    <details className="card pad" key={r.id}>
                        <summary>
                            {r.subject} · {r.username} · {r.reply ? 'Answered' : 'Open'}
                        </summary>
                        <p>{r.message}</p>
                        {r.reply && <p className="ok">{r.reply}</p>}
                        {admin && (
                            <Form
                                run={async (v) => {
                                    await api(url + '/' + r.id + '/reply', v);
                                    refresh();
                                    toast('Reply saved.');
                                }}
                            >
                                <textarea
                                    name="reply"
                                    maxLength={3000}
                                    required
                                    defaultValue={r.reply}
                                    placeholder="Write your reply"
                                />
                                <button>Save Reply</button>
                            </Form>
                        )}
                    </details>
                ))
            )}
            {modal && (
                <Modal title={modal === 'new' ? 'Open a Ticket' : 'Knowledge Base'} close={() => open('')}>
                    {modal === 'new' ? (
                        <Form
                            run={async (v) => {
                                await api(url, v);
                                refresh();
                                open('');
                                toast('Ticket opened.');
                            }}
                        >
                            <input name="subject" required maxLength={120} placeholder="Subject" />
                            <textarea
                                required
                                maxLength={3000}
                                name="message"
                                placeholder="Describe the problem. Leave out passwords and tokens."
                            />
                            <button className="primary">Create Ticket</button>
                        </Form>
                    ) : (
                        <>
                            <h3>How do I connect to Minecraft?</h3>
                            <p>
                                Click the address on your Minecraft server card to copy it. In Minecraft Java,
                                choose Multiplayer, then Add Server, and paste it into Server Address.
                            </p>
                            <h3>How do I install plugins?</h3>
                            <p>
                                Stop a Paper, Purpur, Spigot or Folia server. Open Plugins and install a compatible
                                JAR from a trusted source. Start the server and check its console.
                            </p>
                            <h3>How do I run my Discord bot?</h3>
                            <p>
                                Upload your script and requirements.txt in Files. Set the entry file, add your
                                token and install requirements in Settings. Start the bot and check Logs.
                            </p>
                        </>
                    )}
                </Modal>
            )}
        </>
    );
}
