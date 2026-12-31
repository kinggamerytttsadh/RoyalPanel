import { useState } from 'react';
import { Mail, LockKeyhole, UserRound, Eye, EyeOff, KeyRound } from 'lucide-react';
import { api, Logo, b, mail, path, name, values } from './core';
function Field({ icon: Icon, label, id, type = 'text', ...props }) {
    const [show, set] = useState(false);
    return (
        <label className="authField">
            <Icon />
            <input
                required
                aria-label={label}
                name={id}
                placeholder={label}
                type={show ? 'text' : type}
                {...props}
            />
            {type === 'password' && (
                <button
                    type="button"
                    aria-label={show ? 'Hide password' : 'Show password'}
                    onClick={() => set(!show)}
                >
                    {show ? <EyeOff /> : <Eye />}
                </button>
            )}
        </label>
    );
}
export default function Auth() {
    const [pending, setPending] = useState(false),
        [checkpoint, setCheckpoint] = useState(''),
        [error, fail] = useState(''),
        [message, setMessage] = useState('');
    const setup = path === '/auth/setup',
        register = path === '/auth/register',
        join = setup || register,
        forgot = path === '/auth/password',
        reset = path.startsWith('/auth/password/reset'),
        login = !join && !reset && !forgot && !checkpoint,
        query = new URLSearchParams(location.search);
    const title = checkpoint
        ? 'Two-Factor Authentication'
        : setup
          ? 'Create Administrator'
          : register
            ? b.registerTitle
            : forgot
              ? 'Forgot Password?'
              : reset
                ? 'Reset Password'
                : b.loginTitle;
    const subtitle = checkpoint
        ? 'Enter your authenticator or recovery code.'
        : setup
          ? 'Set up your first ' + name + ' account.'
          : register
            ? 'Join ' + name + ' today!'
            : forgot
              ? mail
                  ? 'Enter your email for a reset link.'
                  : 'Contact ' + b.discord + ' on Discord to reset your password.'
              : reset
                ? 'Choose a new password.'
                : b.loginIntro;
    async function submit(e) {
        e.preventDefault();
        const data = values(e);
        fail('');
        setPending(true);
        try {
            if (checkpoint) {
                data.confirmation_token = checkpoint;
                data[/^\d{6}$/.test(data.code) ? 'authentication_code' : 'recovery_token'] = data.code;
            }
            if (reset) data.token = query.get('token');
            if (login) data.remember = !!data.remember;
            const r = await api(checkpoint ? '/auth/login/checkpoint' : login ? '/auth/login' : path, data);
            if (r.data?.confirmation_token) setCheckpoint(r.data.confirmation_token);
            else if (forgot) setMessage(r.status);
            else location.assign('/');
        } catch (e) {
            fail(e.message);
        } finally {
            setPending(false);
        }
    }
    return (
        <main
            className="auth"
            style={{ backgroundImage: 'linear-gradient(90deg,transparent,#02001422),url("' + b.background + '")' }}
        >
            <Logo full />
            <section className="authCard">
                <h1>{title}</h1>
                <p>{subtitle}</p>
                {message ? (
                    <p className="ok">{message}</p>
                ) : forgot && !mail ? null : register && b.registration !== '1' ? (
                    <p>Registration is closed.</p>
                ) : (
                    <form onSubmit={submit} key={checkpoint} className="stack">
                        {checkpoint ? (
                            <Field
                                icon={KeyRound}
                                label="Verification code"
                                id="code"
                                autoComplete="one-time-code"
                            />
                        ) : (
                            <>
                                {join && (
                                    <Field
                                        icon={UserRound}
                                        label="Username"
                                        id="username"
                                        autoComplete="username"
                                        minLength={3}
                                        maxLength={32}
                                    />
                                )}
                                <Field
                                    icon={login ? UserRound : Mail}
                                    label="Email Address"
                                    id={login ? 'user' : 'email'}
                                    type={login ? 'text' : 'email'}
                                    defaultValue={query.get('email') || ''}
                                    autoComplete={login ? 'username' : 'email'}
                                />
                                {!forgot && (
                                    <Field
                                        icon={LockKeyhole}
                                        label="Password"
                                        id="password"
                                        type="password"
                                        autoComplete={login ? 'current-password' : 'new-password'}
                                        minLength={login ? 1 : 8}
                                        maxLength={128}
                                    />
                                )}
                                {(join || reset) && (
                                    <Field
                                        icon={LockKeyhole}
                                        label="Confirm Password"
                                        id="password_confirmation"
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={8}
                                    />
                                )}
                                {login && (
                                    <div className="line authOptions">
                                        <label>
                                            <input type="checkbox" name="remember" defaultChecked />
                                            Remember Me
                                        </label>
                                        <a href="/auth/password">Forgot Password?</a>
                                    </div>
                                )}
                            </>
                        )}
                        {error && (
                            <div role="alert" className="alertText">
                                {error}
                            </div>
                        )}
                        <button className="primary" disabled={pending}>
                            {pending
                                ? 'Please wait…'
                                : checkpoint
                                  ? 'Verify'
                                  : setup
                                    ? 'Create Administrator'
                                    : register
                                      ? 'Register'
                                      : forgot
                                        ? 'Send Reset Link'
                                        : reset
                                          ? 'Reset Password'
                                          : 'Login'}
                        </button>
                    </form>
                )}
                {login && b.registration === '1' && (
                    <>
                        <div className="divider">or</div>
                        <a className="btn create" href="/auth/register">
                            Create an Account
                        </a>
                    </>
                )}
                {!login && !setup && (
                    <div className="authBottom">
                        {register ? 'Already have an account? ' : 'Back to '}
                        <a href="/auth/login">Login</a>
                    </div>
                )}
            </section>
            <small className="signature">Discord · {b.discord}</small>
        </main>
    );
}
