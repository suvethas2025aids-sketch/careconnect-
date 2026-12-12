import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { user, signIn, signUp, setNotice } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    name: '', email: '', password: '', role: 'patient',
    specialization: '', qualifications: '', experienceYears: ''
  });
  const [view, setView] = useState('auth'); // 'auth' | 'forgot' | 'reset'
  const [resetForm, setResetForm] = useState({ email: '', token: '', password: '' });
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  function change(event) {
    setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    if (values.password.length < 8) return setError('Use a password with at least 8 characters.');
    if (isRegister && values.role === 'doctor' && !values.specialization.trim()) {
      return setError('Please provide your medical specialization.');
    }
    setBusy(true);
    try {
      const payload = isRegister
        ? {
          name: values.name,
          email: values.email,
          password: values.password,
          role: values.role,
          ...(values.role === 'doctor' ? {
            specialization: values.specialization,
            qualifications: values.qualifications,
            experienceYears: Number(values.experienceYears) || 0
          } : {})
        }
        : { email: values.email, password: values.password };

      const result = isRegister ? await signUp(payload) : await signIn(payload);
      if (isRegister && values.role === 'doctor') setNotice({ message: result.message });
      navigate('/');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function submitForgot(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: resetForm.email });
      setInfo(data.message);
      setView('reset');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(event) {
    event.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        token: resetForm.token,
        password: resetForm.password
      });
      setNotice({ message: data.message });
      setView('auth');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden bg-ink px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-32 top-24 h-80 w-80 rounded-full border border-white/10" />
        <div className="absolute -right-12 top-44 h-60 w-60 rounded-full border border-white/10" />
        <Link to="/login" className="relative flex items-center gap-3 text-lg font-bold"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal">✚</span>CareConnect</Link>
        <div className="relative max-w-xl">
          <div className="mb-6 inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-teal-200">A calmer way to care</div>
          <h1 className="text-5xl font-bold leading-[1.12] tracking-tight xl:text-6xl">Better care starts with a <span className="text-teal-300">connection.</span></h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-slate-300">Your health journey, telemedicine consultations, lab reports, prescriptions, and care team — thoughtfully connected in one secure place.</p>
        </div>
        <div className="relative flex items-center gap-3 text-xs text-slate-400"><span className="h-2 w-2 rounded-full bg-teal" /> HttpOnly cookie sessions & role-based access</div>
      </section>
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[440px]">
          <Link to="/login" className="mb-10 flex items-center gap-2 text-base font-bold text-ink lg:hidden"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal text-white">✚</span>CareConnect</Link>

          {view === 'auth' ? (
            <>
              <div className="mb-8">
                <p className="mb-2 text-xs font-bold uppercase tracking-[.17em] text-teal-dark">{isRegister ? 'Join CareConnect' : 'Welcome back'}</p>
                <h2 className="text-3xl font-bold tracking-tight text-ink">{isRegister ? 'Create your account' : 'Sign in to your account'}</h2>
                <p className="mt-2 text-sm text-muted">{isRegister ? 'Start managing your care with confidence.' : 'Your care workspace is ready when you are.'}</p>
              </div>
              {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
              {info && <div className="mb-5 rounded-xl border border-teal/20 bg-teal/5 px-4 py-3 text-sm text-teal-dark">{info}</div>}
              <form onSubmit={submit} className="space-y-4">
                {isRegister && <label className="block"><span className="label">Full name</span><input className="field" name="name" autoComplete="name" value={values.name} onChange={change} maxLength="100" required placeholder="e.g. Alex Morgan" /></label>}
                <label className="block"><span className="label">Email address</span><input className="field" type="email" name="email" autoComplete="email" value={values.email} onChange={change} required placeholder="you@example.com" /></label>
                <label className="block"><span className="label">Password</span><input className="field" type="password" name="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={values.password} onChange={change} minLength="8" required placeholder="At least 8 characters" /></label>
                {isRegister && (
                  <>
                    <label className="block">
                      <span className="label">I’m joining as</span>
                      <select className="field" name="role" value={values.role} onChange={change}>
                        <option value="patient">Patient</option>
                        <option value="doctor">Doctor</option>
                      </select>
                    </label>
                    {values.role === 'doctor' && (
                      <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-xs text-muted">Doctor accounts are reviewed by an administrator before being listed.</p>
                        <label className="block"><span className="label">Specialization</span><input className="field" name="specialization" required value={values.specialization} onChange={change} placeholder="e.g. Cardiology" /></label>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block"><span className="label">Qualifications</span><input className="field" name="qualifications" value={values.qualifications} onChange={change} placeholder="MBBS, MD" /></label>
                          <label className="block"><span className="label">Experience (years)</span><input className="field" type="number" min="0" max="80" name="experienceYears" value={values.experienceYears} onChange={change} placeholder="5" /></label>
                        </div>
                      </div>
                    )}
                  </>
                )}
                <button type="submit" disabled={busy} className="btn-primary mt-2 w-full py-3">{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <span aria-hidden="true">→</span></button>
              </form>
              {!isRegister && (
                <div className="mt-4 text-right">
                  <button type="button" onClick={() => { setView('forgot'); setError(''); setInfo(''); }} className="text-xs font-semibold text-teal-dark hover:underline">
                    Forgot password?
                  </button>
                </div>
              )}
              <p className="mt-6 text-center text-sm text-slate-500">{isRegister ? 'Already have an account?' : 'New to CareConnect?'} <Link className="font-semibold text-teal-dark hover:underline" to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>
              {!isRegister && <p className="mt-6 rounded-xl bg-slate-50 p-3 text-center text-xs leading-5 text-slate-500">Staff and administrator accounts are provisioned securely by your system administrator.</p>}
            </>
          ) : view === 'forgot' ? (
            <>
              <div className="mb-6">
                <p className="mb-2 text-xs font-bold uppercase tracking-[.17em] text-teal-dark">Account recovery</p>
                <h2 className="text-2xl font-bold text-ink">Reset your password</h2>
                <p className="mt-2 text-sm text-muted">Enter your email address to request a reset token.</p>
              </div>
              {error && <div role="alert" className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
              <form onSubmit={submitForgot} className="space-y-4">
                <label className="block"><span className="label">Email address</span><input type="email" required className="field" value={resetForm.email} onChange={e => setResetForm({ ...resetForm, email: e.target.value })} /></label>
                <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Sending…' : 'Request reset'}</button>
                <button type="button" onClick={() => setView('reset')} className="btn-secondary w-full">I already have a reset token</button>
                <button type="button" onClick={() => setView('auth')} className="block w-full text-center text-xs font-semibold text-muted hover:text-ink">← Back to sign in</button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-6">
                <p className="mb-2 text-xs font-bold uppercase tracking-[.17em] text-teal-dark">Complete reset</p>
                <h2 className="text-2xl font-bold text-ink">Choose a new password</h2>
              </div>
              {error && <div role="alert" className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
              {info && <div className="mb-4 rounded-xl border border-teal/20 bg-teal/5 px-4 py-3 text-sm text-teal-dark">{info}</div>}
              <form onSubmit={submitReset} className="space-y-4">
                <label className="block"><span className="label">Reset token</span><input required className="field font-mono text-xs" value={resetForm.token} onChange={e => setResetForm({ ...resetForm, token: e.target.value })} /></label>
                <label className="block"><span className="label">New password (8+ characters)</span><input type="password" minLength="8" required className="field" value={resetForm.password} onChange={e => setResetForm({ ...resetForm, password: e.target.value })} /></label>
                <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? 'Updating…' : 'Reset password'}</button>
                <button type="button" onClick={() => setView('auth')} className="block w-full text-center text-xs font-semibold text-muted hover:text-ink">← Back to sign in</button>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
