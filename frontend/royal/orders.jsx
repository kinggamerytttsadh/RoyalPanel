import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock3, Headset, ReceiptText, ShieldCheck } from 'lucide-react';
import { admin, b, api, link, Action, Form, Modal, Load, Art, Python, toast, useFetch } from './core';

const endpoint = '/api/hosting/orders';
const product = (kind) => (kind === 'python' ? b.bots : b.minecraft);
const labels = {
    pending: 'Awaiting approval',
    approved: 'Ready to create',
    creating: 'Creating',
    created: 'Created',
    declined: 'Declined',
    cancelled: 'Cancelled',
};
const openOrder = (o) => ['approved', 'pending', 'creating'].includes(o.state);

function OrderDialog({ order, close, refresh }) {
    const [error, setError] = useState('');
    const bot = order.kind === 'python',
        create = order.state === 'approved' && !admin;
    const title = admin ? 'Confirm purchase' : create ? (bot ? 'Create Bot' : 'Create Server') : 'Request hosting';
    return (
        <Modal title={title} close={close}>
            <h3>{product(order.kind)}</h3>
            <Form
                run={async (v) => {
                    setError('');
                    try {
                        if (admin) {
                            await api(endpoint + '/' + order.id + '/approve', v);
                            toast('Approved. The member can now create their service.');
                        } else if (create) {
                            const result = await api(endpoint + '/' + order.id + '/create', {
                                name: v.name,
                                eula: v.eula === 'on',
                            });
                            location.assign('/server/' + result.identifier + (bot ? '/settings' : '/console'));
                            return;
                        } else {
                            await api(endpoint, { kind: order.kind, receipt: v.receipt });
                            toast('Request sent for review.');
                        }
                        refresh();
                        close();
                    } catch (e) {
                        setError(e.message);
                    }
                }}
            >
                {admin ? (
                    <>
                        <p>
                            Verify payment for <b>{order.username}</b> with your provider. Only approve trusted
                            members. Their code runs under the panel’s operating system account.
                        </p>
                        <p>Order reference · {order.receipt || 'None provided'}</p>
                        <div className="columns">
                            <label>
                                RAM (MB)
                                <input
                                    type="number"
                                    name="memory"
                                    min={1}
                                    max={2147483647}
                                    required
                                    defaultValue={bot ? 512 : 2048}
                                />
                            </label>
                            <label>
                                Storage (MB)
                                <input
                                    type="number"
                                    name="disk"
                                    min={1}
                                    max={2147483647}
                                    required
                                    defaultValue={bot ? 1024 : 10240}
                                />
                            </label>
                        </div>
                        {!bot && (
                            <label>
                                Paper version
                                <input name="version" defaultValue="latest" required maxLength={32} />
                            </label>
                        )}
                        <label className="inline">
                            <input type="checkbox" required />I verified this order and trust this account.
                        </label>
                    </>
                ) : create ? (
                    <>
                        <p>
                            {order.memory} MB RAM · {order.disk} MB storage{!bot && ' · Paper ' + order.version}
                        </p>
                        <label>
                            {bot ? 'Bot name' : 'Server name'}
                            <input
                                name="name"
                                required
                                maxLength={80}
                                placeholder={bot ? 'My Discord Bot' : 'My Minecraft Server'}
                            />
                        </label>
                        {!bot && (
                            <label className="inline wrap">
                                <input type="checkbox" name="eula" required />I agree to the{' '}
                                <a href="https://www.minecraft.net/eula" target="_blank" rel="noreferrer">
                                    Minecraft EULA ↗
                                </a>
                            </label>
                        )}
                    </>
                ) : (
                    <>
                        <p>
                            After payment, send your order reference for admin verification. Leave this blank to
                            arrange payment with support.
                        </p>
                        <label>
                            Order reference (optional)
                            <input name="receipt" maxLength={96} placeholder="Invoice or order number" />
                        </label>
                        <small>Never enter card details, passwords or tokens.</small>
                    </>
                )}
                {error && (
                    <p className="orderError" role="alert">
                        {error}
                    </p>
                )}
                <button className="primary">
                    {admin ? 'Approve order' : create ? title : 'Send request'} <ArrowRight />
                </button>
            </Form>
        </Modal>
    );
}

function OrderRows({ rows, refresh, edit }) {
    return (
        <div className="orderRows">
            {rows.map((o) => (
                <div key={o.id} className="item wrap">
                    <div>
                        <h3>
                            {o.state === 'approved' ? (
                                <CheckCircle2 />
                            ) : o.state === 'pending' ? (
                                <Clock3 />
                            ) : (
                                <ReceiptText />
                            )}
                            {admin && o.username + ' · '}
                            {product(o.kind)}
                        </h3>
                        <p>
                            {labels[o.state]}
                            {o.receipt && ' · ' + o.receipt}
                        </p>
                        {o.state === 'approved' && (
                            <small>
                                {o.memory} MB RAM · {o.disk} MB storage
                            </small>
                        )}
                    </div>
                    {admin && o.state === 'pending' && (
                        <button className="primary" onClick={() => edit(o)}>
                            Review
                        </button>
                    )}
                    {!admin && o.state === 'approved' && (
                        <button className="primary" onClick={() => edit(o)}>
                            {o.kind === 'python' ? 'Create Bot' : 'Create Server'} <ArrowRight />
                        </button>
                    )}
                    {(o.state === 'pending' || (admin && o.state === 'approved')) && (
                        <Action
                            run={async () => {
                                if (!confirm(admin ? 'Decline this order?' : 'Cancel this request?')) return;
                                await api(endpoint + '/' + o.id + '/cancel', {});
                                refresh();
                            }}
                        >
                            {admin ? (o.state === 'approved' ? 'Revoke' : 'Decline') : 'Cancel'}
                        </Action>
                    )}
                </div>
            ))}
        </div>
    );
}

export function OrderPrompt({ empty }) {
    const [data, error, refresh] = useFetch(endpoint, 12000);
    const [order, edit] = useState(null);
    if (!data) return error ? <Load error={error} /> : null;
    const rows = data.rows.filter(openOrder);
    if (!rows.length)
        return empty ? (
            <section className="card pad onboarding">
                <div className="stack">
                    <h2>Get started with hosting</h2>
                    <p>Choose a service in Billing. Once your purchase is confirmed, you can create it here.</p>
                    <a className="btn" href="/support?new=1">
                        <Headset />
                        Contact support
                    </a>
                </div>
            </section>
        ) : null;
    return (
        <section className="card pad">
            <h2>Your orders</h2>
            <OrderRows rows={rows} refresh={refresh} edit={edit} />
            {order && <OrderDialog order={order} close={() => edit(null)} refresh={refresh} />}
        </section>
    );
}

export function Billing({ servers }) {
    const [data, error, refresh] = useFetch(endpoint, 10000);
    const [order, edit] = useState(null);
    const [showAll, expand] = useState(false);
    if (!data) return <Load error={error} />;
    const rows = data.rows.filter(openOrder);
    return (
        <>
            <h1>{admin ? 'Service Orders' : 'Billing'}</h1>
            {admin ? (
                <section className="card pad stack">
                    <h3>
                        <ShieldCheck />
                        Manual verification
                    </h3>
                    <p>
                        Verify the payment and account before approving each request. Each approval allows one
                        service.
                    </p>
                    <div className="inline wrap">
                        <a className="btn primary" href="/admin">
                            Admin Panel
                        </a>
                        <a className="btn" href="/admin/settings">
                            Billing portal settings
                        </a>
                    </div>
                </section>
            ) : (
                <>
                    <section className="card pad stack">
                        <h2>Buy hosting</h2>
                        <p>
                            {b.billing
                                ? 'Pay through the billing portal, then send your order reference below.'
                                : 'Contact support for pricing and payment, then request the service you bought.'}{' '}
                            An admin will confirm your purchase.
                        </p>
                        <div className="inline wrap">
                            <a
                                className="btn primary"
                                href={b.billing || '/support?new=1'}
                                target={b.billing ? '_blank' : undefined}
                                rel="noreferrer"
                            >
                                {b.billing ? 'Open billing portal ↗' : 'Contact support'} <ArrowRight />
                            </a>
                        </div>
                    </section>
                    <div className="columns plans">
                        {['minecraft', 'python'].map((kind) => {
                            const pending = rows.some((o) => o.kind === kind);
                            return (
                                <section key={kind} className="card pad inline plan">
                                    {kind === 'python' ? <Python /> : <Art />}
                                    <div className="stack">
                                        <h2>{product(kind)}</h2>
                                        <p>
                                            {kind === 'python'
                                                ? 'Python 3 · Discord bots'
                                                : 'Paper · Java Edition'}
                                        </p>
                                        <button disabled={pending} onClick={() => edit({ kind })}>
                                            {pending
                                                ? 'Order in progress'
                                                : kind === 'python'
                                                  ? 'Request bot'
                                                  : 'Request server'}
                                        </button>
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                </>
            )}
            <section className="card pad stack">
                <div className="line wrap">
                    <h2>{admin ? 'Member orders' : 'Your orders'}</h2>
                    {data.rows.length > rows.length && (
                        <button onClick={() => expand(!showAll)}>
                            {showAll ? 'Active only' : 'Order history'}
                        </button>
                    )}
                </div>
                {!rows.length && !showAll && <p>No open orders.</p>}
                <OrderRows rows={showAll ? data.rows : rows} refresh={refresh} edit={edit} />
            </section>
            {!!servers.length && (
                <section className="card pad allocationsList">
                    <h2>Your services</h2>
                    {servers.map((s) => (
                        <a href={link(s)} key={s.uuid} className="item wrap">
                            <b>{s.name}</b>
                            {s.limits.memory} MB RAM · {s.limits.disk} MB storage <ArrowRight />
                        </a>
                    ))}
                </section>
            )}
            {order && <OrderDialog order={order} close={() => edit(null)} refresh={refresh} />}
        </>
    );
}
