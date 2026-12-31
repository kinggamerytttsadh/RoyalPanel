import { useState } from 'react';
import { Trash2, Plus, Pencil } from 'lucide-react';
import { Action, Modal, Load, Form, api, items, useFetch, srv, toast } from './core';

function Remove({ url, refresh, label }) {
    return (
        <Action
            className="danger"
            title={'Delete ' + label}
            run={async () => {
                if (confirm('Delete ' + label + '?')) {
                    await api(url, {}, 'DELETE');
                    refresh();
                }
            }}
        >
            <Trash2 />
        </Action>
    );
}
export function Activity({ s }) {
    const [page, set] = useState(1);
    const [data, err] = useFetch((s ? srv(s) : '/api/client/account') + '/activity?page=' + page);
    return (
        <div className="stack tools">
            <h3>Activity</h3>
            {!data ? (
                <Load error={err} />
            ) : (
                <>
                    {items(data).map((r) => (
                        <div className="item wrap" key={r.id}>
                            <b>{r.event}</b>
                            <small>{new Date(r.timestamp).toLocaleString()}</small>
                        </div>
                    ))}
                    {!items(data).length && <p>No events yet.</p>}
                    {data.meta.pagination.total_pages > 1 && (
                        <div className="line">
                            <button disabled={page === 1} onClick={() => set(page - 1)}>
                                Previous
                            </button>
                            {page}
                            <button
                                disabled={page >= data.meta.pagination.total_pages}
                                onClick={() => set(page + 1)}
                            >
                                Next
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
export function SSH() {
    const url = '/api/client/account/ssh-keys',
        [data, error, refresh] = useFetch(url);
    return (
        <>
            <h3>SSH public keys</h3>
            <p>Store a public key for your account. The single-node panel does not provide an SSH daemon.</p>
            <Form
                run={async (v, f) => {
                    if (v.public_key.includes('PRIVATE KEY')) throw Error('Enter a public key only.');
                    await api(url, v);
                    f.reset();
                    refresh();
                }}
            >
                <input required name="name" placeholder="Key name" />
                <textarea required name="public_key" placeholder="Public key" />
                <button>Save Public Key</button>
            </Form>
            {!data ? (
                <Load error={error} />
            ) : (
                items(data).map((k) => (
                    <div className="item" key={k.fingerprint}>
                        <b>{k.name}</b>
                        <Action
                            className="danger"
                            run={async () => {
                                if (confirm('Remove this key?')) {
                                    await api(url + '/remove', { fingerprint: k.fingerprint });
                                    refresh();
                                }
                            }}
                        >
                            <Trash2 />
                            Remove
                        </Action>
                    </div>
                ))
            )}
        </>
    );
}
export function Network({ s }) {
    const url = srv(s) + '/network/allocations',
        [data, err, refresh] = useFetch(url);
    return (
        <section className="tools stack">
            <div className="line">
                <h3>Port allocations</h3>
                <Action
                    run={async () => {
                        await api(url, {});
                        refresh();
                    }}
                >
                    <Plus />
                    Allocate
                </Action>
            </div>
            {!data ? (
                <Load error={err} />
            ) : (
                items(data).map((a) => (
                    <div className="item wrap" key={a.id}>
                        <b>
                            {a.ip_alias || a.ip}:{a.port}
                        </b>
                        <Action
                            run={async () => {
                                const notes = prompt('Notes', a.notes || '');
                                if (notes !== null) {
                                    await api(url + '/' + a.id, { notes });
                                    refresh();
                                }
                            }}
                        >
                            {a.notes || 'Add note'}
                        </Action>
                        {a.is_default ? (
                            <span className="ok">Primary</span>
                        ) : (
                            <>
                                <Action
                                    run={async () => {
                                        await api(url + '/' + a.id + '/primary', {});
                                        refresh();
                                        window.dispatchEvent(new Event('sync'));
                                    }}
                                >
                                    Set Primary
                                </Action>
                                <Remove url={url + '/' + a.id} label={'port ' + a.port} refresh={refresh} />
                            </>
                        )}
                    </div>
                ))
            )}
        </section>
    );
}
export function Users({ s }) {
    const [modal, open] = useState(null),
        base = srv(s) + '/users',
        [data, error, refresh] = useFetch(base),
        [permissions, err] = useFetch('/api/client/permissions');
    return (
        <section className="tools stack">
            <div className="line">
                <h3>Service Users</h3>
                <button className="primary" onClick={() => open({ permissions: [] })}>
                    <Plus />
                    Add User
                </button>
            </div>
            {!data ? (
                <Load error={error} />
            ) : items(data).length ? (
                items(data).map((a) => (
                    <div className="item" key={a.uuid}>
                        <b>{a.username}</b>
                        {a.permissions.length} permissions
                        <button onClick={() => open(a)}>
                            <Pencil />
                            Edit
                        </button>
                        <Remove label={a.username} url={base + '/' + a.uuid} refresh={refresh} />
                    </div>
                ))
            ) : (
                <p>No additional users.</p>
            )}
            {modal && (
                <Modal title="User Permissions" close={() => open(null)}>
                    {!permissions ? (
                        <Load error={err} />
                    ) : (
                        <Form
                            run={async ({ email, ...p }) => {
                                await api(base + (modal.uuid ? '/' + modal.uuid : ''), {
                                    email,
                                    permissions: Object.keys(p),
                                });
                                refresh();
                                open(null);
                            }}
                        >
                            <input
                                type="email"
                                name="email"
                                required
                                defaultValue={modal.email}
                                readOnly={!!modal.uuid}
                                placeholder="Existing account email"
                            />
                            <p>
                                Only grant file and startup access to trusted users. They can run code on the host.
                            </p>
                            {Object.entries(permissions.attributes.permissions).map(([group, def]) => (
                                <div className="stack" key={group}>
                                    <h3 className="capitalize">{group}</h3>
                                    <div className="inline wrap">
                                        {Object.entries(def.keys).map(([k, help]) => {
                                            const id = group + '.' + k;
                                            return (
                                                <label className="inline" key={k} title={help}>
                                                    <input
                                                        name={id}
                                                        type="checkbox"
                                                        defaultChecked={
                                                            modal.permissions.includes(id) ||
                                                            id === 'websocket.connect'
                                                        }
                                                    />
                                                    {k}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                            <button className="primary">Save Permissions</button>
                        </Form>
                    )}
                </Modal>
            )}
        </section>
    );
}
export function Schedules({ s }) {
    const url = srv(s) + '/schedules',
        [data, err, refresh] = useFetch(url),
        [modal, open] = useState(null),
        [task, setTask] = useState(null),
        [action, set] = useState('command');
    return (
        <section className="tools stack">
            <div className="line">
                <h3>Schedules</h3>
                <button className="primary" onClick={() => open({})}>
                    <Plus />
                    New Schedule
                </button>
            </div>
            {!data ? (
                <Load error={err} />
            ) : items(data).length ? (
                items(data).map((r) => {
                    const path = url + '/' + r.id;
                    return (
                        <div key={r.id} className="card pad stack">
                            <div className="line wrap">
                                <h3>{r.name}</h3>
                                <small>
                                    {r.is_active
                                        ? 'Next run · ' + new Date(r.next_run_at).toLocaleString()
                                        : 'Paused'}
                                </small>
                            </div>
                            {items(r.relationships.tasks).map((t) => (
                                <div className="item" key={t.id}>
                                    <b>
                                        {t.action} · {t.payload}
                                    </b>
                                    Delay {t.time_offset}s
                                    <Remove label="task" url={path + '/tasks/' + t.id} refresh={refresh} />
                                </div>
                            ))}
                            <div className="inline wrap">
                                <button
                                    onClick={() => {
                                        setTask(path);
                                        set('command');
                                    }}
                                >
                                    <Plus />
                                    Add Task
                                </button>
                                <button onClick={() => open(r)}>Edit</button>
                                <Action
                                    run={async () => {
                                        if (confirm('Run this schedule now?')) {
                                            await api(path + '/execute', {});
                                            toast('Schedule started.');
                                            refresh();
                                        }
                                    }}
                                >
                                    Run Now
                                </Action>
                                <Remove label={r.name} url={path} refresh={refresh} />
                            </div>
                        </div>
                    );
                })
            ) : (
                <p>No schedules yet. Create one and add a command, backup or power action.</p>
            )}
            {modal && (
                <Modal title="Schedule" close={() => open(null)}>
                    <Form
                        run={async (v) => {
                            await api(url + (modal.id ? '/' + modal.id : ''), {
                                ...v,
                                is_active: !!v.is_active,
                                only_when_online: !!v.only_when_online,
                            });
                            open(null);
                            refresh();
                        }}
                    >
                        <input name="name" required placeholder="Schedule name" defaultValue={modal.name} />
                        <p>Use cron values in server time. An asterisk means every interval.</p>
                        {['minute', 'hour', 'day_of_month', 'month', 'day_of_week'].map((k, i) => (
                            <label className="capitalize" key={k}>
                                {k.replaceAll('_', ' ')}
                                <input required name={k} defaultValue={modal.cron?.[k] ?? (i ? '*' : '0')} />
                            </label>
                        ))}
                        <label className="inline">
                            <input type="checkbox" defaultChecked={modal.is_active ?? true} name="is_active" />
                            Active
                        </label>
                        <label className="inline">
                            <input
                                type="checkbox"
                                defaultChecked={modal.only_when_online}
                                name="only_when_online"
                            />
                            Only when online
                        </label>
                        <button className="primary">Save Schedule</button>
                    </Form>
                </Modal>
            )}
            {task && (
                <Modal title="New Task" close={() => setTask(null)}>
                    <Form
                        run={async (v) => {
                            await api(task + '/tasks', { ...v, action });
                            setTask(null);
                            refresh();
                        }}
                    >
                        <select value={action} onChange={(e) => set(e.target.value)}>
                            <option value="command">Command</option>
                            <option value="power">Power</option>
                            <option value="backup">Backup</option>
                        </select>
                        {action === 'power' ? (
                            <select name="payload">
                                <option>start</option>
                                <option>stop</option>
                                <option>restart</option>
                            </select>
                        ) : (
                            <input
                                name="payload"
                                key={action}
                                required={action === 'command'}
                                placeholder={
                                    action === 'command' ? 'Console command' : 'Files to exclude (optional)'
                                }
                            />
                        )}
                        <label>
                            Delay in seconds
                            <input type="number" name="time_offset" min="0" max="3600" defaultValue="0" />
                        </label>
                        <button className="primary">Add Task</button>
                    </Form>
                </Modal>
            )}
        </section>
    );
}
