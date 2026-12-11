import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

const blankDoctor = { name: '', email: '', password: '', specialization: '', phone: '', consultationFee: '' };

export default function AccountsPage() {
  const { setNotice } = useAuth();
  const [users, setUsers] = useState([]);
  const [role, setRole] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [doctor, setDoctor] = useState(blankDoctor);
  const [editing, setEditing] = useState(null);
  const [availability, setAvailability] = useState({ date: '', slots: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/users', { params: role ? { role } : {} });
      setUsers(data.users);
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, [role]);
  useEffect(() => { load(); }, [load]);

  async function createDoctor(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post('/admin/doctors', { ...doctor, consultationFee: Number(doctor.consultationFee) || 0 });
      setNotice({ message: data.message });
      setDoctor(blankDoctor);
      setShowForm(false);
      await load();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setSaving(false); }
  }

  async function setApproval(user, approved) {
    try {
      const { data } = await api.patch(`/admin/users/${user._id}`, { approved });
      setNotice({ message: data.message });
      await load();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  async function removeUser(user) {
    if (!window.confirm(`Delete the ${user.role} account for ${user.name}?`)) return;
    try {
      const { data } = await api.delete(`/admin/users/${user._id}`);
      setNotice({ message: data.message });
      await load();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  function startEditing(user) {
    setEditing({
      _id: user._id,
      role: user.role,
      name: user.name || '',
      phone: user.phone || '',
      specialization: user.specialization || '',
      bio: user.bio || '',
      consultationFee: user.consultationFee || 0
    });
    setAvailability({ date: '', slots: '' });
  }

  async function saveUser(event) {
    event.preventDefault();
    try {
      const { data } = await api.patch(`/admin/users/${editing._id}`, {
        name: editing.name,
        phone: editing.phone,
        ...(editing.role === 'doctor' ? {
          specialization: editing.specialization,
          bio: editing.bio,
          consultationFee: Number(editing.consultationFee)
        } : {})
      });
      setNotice({ message: data.message });
      setEditing(null);
      await load();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  async function saveAvailability(event) {
    event.preventDefault();
    try {
      const slots = availability.slots.split(',').map(item => item.trim()).filter(Boolean);
      const { data } = await api.put(`/admin/doctors/${editing._id}/availability`, { date: availability.date, slots });
      setNotice({ message: data.message });
      setAvailability({ date: '', slots: '' });
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  return <div>
    <PageHeader eyebrow="Administration" title="People & access" description="Manage patient accounts and maintain your verified doctor directory." action={<button onClick={() => setShowForm(!showForm)} className="btn-primary">＋ Add a doctor</button>} />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {showForm && <form onSubmit={createDoctor} className="card mb-6">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Create doctor account</h2><p className="mt-1 text-xs text-muted">This account is immediately approved for the directory.</p></div><button type="button" onClick={() => setShowForm(false)} className="text-xl text-slate-400" aria-label="Close form">×</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ['name', 'Full name', 'text'], ['email', 'Email address', 'email'], ['password', 'Temporary password (8+ characters)', 'password'],
          ['specialization', 'Specialization', 'text'], ['phone', 'Phone (optional)', 'tel'], ['consultationFee', 'Consultation fee', 'number']
        ].map(([key, label, type]) => <label key={key}><span className="label">{label}</span><input className="field" type={type} required={!['phone', 'consultationFee'].includes(key)} min={type === 'number' ? '0' : undefined} value={doctor[key]} onChange={event => setDoctor({ ...doctor, [key]: event.target.value })} /></label>)}
      </div>
      <button disabled={saving} className="btn-primary mt-4">{saving ? 'Creating…' : 'Create doctor account'}</button>
    </form>}
    {editing && <div className="card mb-6">
      <form onSubmit={saveUser}>
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Edit {editing.role} account</h2><p className="mt-1 text-xs text-muted">Account email is immutable.</p></div><button type="button" onClick={() => setEditing(null)} className="text-xl text-slate-400" aria-label="Close form">×</button></div>
        <div className="grid gap-3 sm:grid-cols-2"><label><span className="label">Full name</span><input className="field" maxLength="100" required value={editing.name} onChange={event => setEditing({ ...editing, name: event.target.value })} /></label><label><span className="label">Phone</span><input className="field" maxLength="30" value={editing.phone} onChange={event => setEditing({ ...editing, phone: event.target.value })} /></label>
          {editing.role === 'doctor' && <><label><span className="label">Specialization</span><input className="field" maxLength="80" value={editing.specialization} onChange={event => setEditing({ ...editing, specialization: event.target.value })} /></label><label><span className="label">Consultation fee ($)</span><input className="field" type="number" min="0" step="0.01" value={editing.consultationFee} onChange={event => setEditing({ ...editing, consultationFee: event.target.value })} /></label><label className="sm:col-span-2"><span className="label">Professional bio</span><textarea rows="2" maxLength="1000" className="field resize-y" value={editing.bio} onChange={event => setEditing({ ...editing, bio: event.target.value })} /></label></>}
        </div><button className="btn-primary mt-4">Save account changes</button>
      </form>
      {editing.role === 'doctor' &&       <form onSubmit={saveAvailability} className="mt-6 border-t border-slate-100 pt-5"><h3 className="font-bold">Manage doctor availability</h3><p className="mt-1 text-xs text-muted">Leave times empty to remove that date from the doctor’s schedule.</p><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]"><label><span className="label">Date</span><input className="field" type="date" min={new Date().toISOString().slice(0, 10)} required value={availability.date} onChange={event => setAvailability({ ...availability, date: event.target.value })} /></label><label><span className="label">Times (24-hour, comma separated)</span><input className="field" placeholder="09:00, 10:30, 14:00" value={availability.slots} onChange={event => setAvailability({ ...availability, slots: event.target.value })} /></label><button className="btn-secondary self-end">Save availability</button></div></form>}
    </div>}
    <section className="card p-0">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-bold">Care community</h2><p className="mt-1 text-xs text-muted">{users.length} account{users.length === 1 ? '' : 's'}</p></div><select className="field max-w-[190px]" value={role} onChange={event => setRole(event.target.value)}><option value="">All accounts</option><option value="doctor">Doctors</option><option value="patient">Patients</option></select></div>
      {loading ? <p className="p-8 text-center text-sm text-muted">Loading accounts…</p> : users.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead><tr className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-bold">Account</th><th className="px-5 py-3 font-bold">Role</th><th className="px-5 py-3 font-bold">Joined</th><th className="px-5 py-3 font-bold">Status</th><th className="px-5 py-3 text-right font-bold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map(item => <tr key={item._id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><p className="text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-muted">{item.email}</p>{item.specialization && <p className="mt-1 text-xs text-teal-dark">{item.specialization}</p>}</td><td className="px-5 py-4"><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold capitalize text-blue-700">{item.role}</span></td><td className="px-5 py-4 text-xs text-muted">{new Date(item.createdAt).toLocaleDateString()}</td><td className="px-5 py-4">{item.role === 'doctor' ? <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.approved ? 'bg-teal/10 text-teal-dark' : 'bg-amber-50 text-amber-700'}`}>{item.approved ? 'Approved' : 'Awaiting review'}</span> : <span className="text-xs text-slate-500">Active</span>}</td>      <td className="px-5 py-4 text-right"><button onClick={() => startEditing(item)} className="mr-3 text-xs font-semibold text-blue-700 hover:underline">Edit</button>{item.role === 'doctor' && <button onClick={() => setApproval(item, !item.approved)} className="mr-3 text-xs font-semibold text-teal-dark hover:underline">{item.approved ? 'Revoke' : 'Approve'}</button>}<button onClick={() => removeUser(item)} className="text-xs font-semibold text-rose-600 hover:underline">Delete</button></td></tr>)}</tbody></table></div> : <div className="p-10 text-center text-sm text-muted">No accounts match this filter.</div>}
    </section>
  </div>;
}
