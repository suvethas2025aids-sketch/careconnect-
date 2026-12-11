import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function ProfilePage() {
  const { user, refreshUser, setNotice } = useAuth();
  const [form, setForm] = useState({ name: '', phone: '', bio: '', specialization: '', consultationFee: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/auth/profile').then(({ data }) => setForm({
      name: data.user.name || '', phone: data.user.phone || '',
      bio: data.user.bio || '', specialization: data.user.specialization || '',
      consultationFee: data.user.consultationFee || 0
    })).catch(requestError => setError(getErrorMessage(requestError)));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = user.role === 'doctor' ? { ...form, consultationFee: Number(form.consultationFee) } : { name: form.name, phone: form.phone, bio: form.bio };
      await api.patch('/auth/profile', body);
      await refreshUser();
      setNotice({ message: 'Your profile has been updated.' });
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-3xl">
    <PageHeader eyebrow="Account settings" title="Your profile" description="Keep your contact details and care information up to date." />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    <form onSubmit={submit} className="card">
      <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5"><div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-soft text-lg font-bold text-blue-700">{user.name.split(' ').map(item => item[0]).slice(0, 2).join('').toUpperCase()}</div><div><h2 className="font-bold">{user.name}</h2><p className="text-sm capitalize text-muted">{user.role} · {user.email}</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Full name</span><input className="field" required maxLength="100" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <label><span className="label">Email address</span><input className="field bg-slate-50" value={user.email} disabled /><span className="mt-1 block text-[11px] text-muted">Contact an administrator to change your email.</span></label>
        <label><span className="label">Phone number</span><input type="tel" className="field" maxLength="30" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
        {user.role === 'doctor' && <><label><span className="label">Specialization</span><input className="field" maxLength="80" value={form.specialization} onChange={event => setForm({ ...form, specialization: event.target.value })} /></label><label><span className="label">Consultation fee ($)</span><input type="number" min="0" step="0.01" className="field" value={form.consultationFee} onChange={event => setForm({ ...form, consultationFee: event.target.value })} /></label></>}
        <label className="sm:col-span-2"><span className="label">{user.role === 'doctor' ? 'Professional bio' : 'About you'}</span><textarea rows="4" maxLength="1000" className="field resize-y" value={form.bio} onChange={event => setForm({ ...form, bio: event.target.value })} placeholder={user.role === 'doctor' ? 'Share your experience and approach to care' : 'Optional information for your care team'} /></label>
      </div>
      <button disabled={saving} className="btn-primary mt-6">{saving ? 'Saving…' : 'Save changes'}</button>
    </form>
  </div>;
}
