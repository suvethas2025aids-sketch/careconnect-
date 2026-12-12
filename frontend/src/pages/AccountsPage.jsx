import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

const blankStaff = {
  name: '', email: '', password: '', role: 'doctor',
  specialization: '', qualifications: '', experienceYears: '', phone: '', consultationFee: '', department: ''
};

export default function AccountsPage() {
  const { setNotice } = useAuth();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [role, setRole] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [staff, setStaff] = useState(blankStaff);
  const [editing, setEditing] = useState(null);
  const [availability, setAvailability] = useState({ date: '', slots: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [usersRes, deptRes] = await Promise.all([
        api.get('/admin/users', { params: role ? { role } : {} }),
        api.get('/admin/departments')
      ]);
      setUsers(usersRes.data.users);
      setDepartments(deptRes.data.departments || []);
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, [role]);

  useEffect(() => { load(); }, [load]);

  async function createStaffMember(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...staff,
        consultationFee: Number(staff.consultationFee) || 0,
        experienceYears: Number(staff.experienceYears) || 0,
        department: staff.department || null
      };
      const { data } = await api.post('/admin/staff', payload);
      setNotice({ message: data.message });
      setStaff(blankStaff);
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
    if (!window.confirm(`Deactivate the ${user.role} account for ${user.name}?`)) return;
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
      qualifications: user.qualifications || '',
      experienceYears: user.experienceYears || 0,
      bio: user.bio || '',
      consultationFee: user.consultationFee || 0,
      department: user.department?._id || ''
    });
    setAvailability({ date: '', slots: '' });
  }

  async function saveUser(event) {
    event.preventDefault();
    try {
      const { data } = await api.patch(`/admin/users/${editing._id}`, {
        name: editing.name,
        phone: editing.phone,
        role: editing.role,
        department: editing.department || null,
        ...(editing.role === 'doctor' ? {
          specialization: editing.specialization,
          qualifications: editing.qualifications,
          experienceYears: Number(editing.experienceYears) || 0,
          bio: editing.bio,
          consultationFee: Number(editing.consultationFee) || 0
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
    <PageHeader eyebrow="Administration" title="People, roles & hospital staff" description="Manage doctors, receptionists, pharmacists, lab staff, and patient accounts." action={<button onClick={() => setShowForm(!showForm)} className="btn-primary">＋ Add staff or doctor</button>} />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {showForm && <form onSubmit={createStaffMember} className="card mb-6">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Create staff or doctor account</h2><p className="mt-1 text-xs text-muted">Accounts created by an administrator are immediately active and approved.</p></div><button type="button" onClick={() => setShowForm(false)} className="text-xl text-slate-400" aria-label="Close form">×</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label><span className="label">Role</span><select className="field" value={staff.role} onChange={e => setStaff({ ...staff, role: e.target.value })}><option value="doctor">Doctor</option><option value="receptionist">Receptionist</option><option value="pharmacist">Pharmacist</option><option value="lab_staff">Laboratory Staff</option><option value="patient">Patient</option></select></label>
        <label><span className="label">Full name</span><input className="field" required value={staff.name} onChange={e => setStaff({ ...staff, name: e.target.value })} /></label>
        <label><span className="label">Email address</span><input className="field" type="email" required value={staff.email} onChange={e => setStaff({ ...staff, email: e.target.value })} /></label>
        <label><span className="label">Temporary password (8+ chars)</span><input className="field" type="password" minLength="8" required value={staff.password} onChange={e => setStaff({ ...staff, password: e.target.value })} /></label>
        <label><span className="label">Phone (optional)</span><input className="field" type="tel" value={staff.phone} onChange={e => setStaff({ ...staff, phone: e.target.value })} /></label>
        <label><span className="label">Department</span><select className="field" value={staff.department} onChange={e => setStaff({ ...staff, department: e.target.value })}><option value="">None</option>{departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
        {staff.role === 'doctor' && <>
          <label><span className="label">Specialization</span><input className="field" required value={staff.specialization} onChange={e => setStaff({ ...staff, specialization: e.target.value })} /></label>
          <label><span className="label">Qualifications</span><input className="field" value={staff.qualifications} onChange={e => setStaff({ ...staff, qualifications: e.target.value })} placeholder="MBBS, MD" /></label>
          <label><span className="label">Consultation fee ($)</span><input className="field" type="number" min="0" value={staff.consultationFee} onChange={e => setStaff({ ...staff, consultationFee: e.target.value })} /></label>
        </>}
      </div>
      <button type="submit" disabled={saving} className="btn-primary mt-4">{saving ? 'Creating…' : 'Create account'}</button>
    </form>}

    {editing && <div className="card mb-6">
      <form onSubmit={saveUser}>
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Edit {editing.role.replace('_', ' ')} account</h2><p className="mt-1 text-xs text-muted">Account email is immutable.</p></div><button type="button" onClick={() => setEditing(null)} className="text-xl text-slate-400" aria-label="Close form">×</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label><span className="label">Full name</span><input className="field" maxLength="100" required value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} /></label>
          <label><span className="label">Phone</span><input className="field" maxLength="30" value={editing.phone} onChange={e => setEditing({ ...editing, phone: e.target.value })} /></label>
          <label><span className="label">Role</span><select className="field" value={editing.role} onChange={e => setEditing({ ...editing, role: e.target.value })}><option value="doctor">Doctor</option><option value="patient">Patient</option><option value="receptionist">Receptionist</option><option value="pharmacist">Pharmacist</option><option value="lab_staff">Laboratory Staff</option></select></label>
          <label><span className="label">Department</span><select className="field" value={editing.department} onChange={e => setEditing({ ...editing, department: e.target.value })}><option value="">None</option>{departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
          {editing.role === 'doctor' && <>
            <label><span className="label">Specialization</span><input className="field" maxLength="80" value={editing.specialization} onChange={e => setEditing({ ...editing, specialization: e.target.value })} /></label>
            <label><span className="label">Qualifications</span><input className="field" maxLength="200" value={editing.qualifications} onChange={e => setEditing({ ...editing, qualifications: e.target.value })} /></label>
            <label><span className="label">Experience (years)</span><input className="field" type="number" min="0" value={editing.experienceYears} onChange={e => setEditing({ ...editing, experienceYears: e.target.value })} /></label>
            <label><span className="label">Consultation fee ($)</span><input className="field" type="number" min="0" step="0.01" value={editing.consultationFee} onChange={e => setEditing({ ...editing, consultationFee: e.target.value })} /></label>
            <label className="sm:col-span-2"><span className="label">Professional bio</span><textarea rows="2" maxLength="1000" className="field resize-y" value={editing.bio} onChange={e => setEditing({ ...editing, bio: e.target.value })} /></label>
          </>}
        </div>
        <button type="submit" className="btn-primary mt-4">Save account changes</button>
      </form>
      {editing.role === 'doctor' && <form onSubmit={saveAvailability} className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="font-bold">Manage doctor availability</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <label><span className="label">Date</span><input className="field" type="date" min={new Date().toISOString().slice(0, 10)} required value={availability.date} onChange={e => setAvailability({ ...availability, date: e.target.value })} /></label>
          <label><span className="label">Times (24-hour, comma separated)</span><input className="field" placeholder="09:00, 10:30, 14:00" value={availability.slots} onChange={e => setAvailability({ ...availability, slots: e.target.value })} /></label>
          <button type="submit" className="btn-secondary self-end">Save availability</button>
        </div>
      </form>}
    </div>}

    <section className="card p-0">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
        <div><h2 className="font-bold">Care community & staff</h2><p className="mt-1 text-xs text-muted">{users.length} active account{users.length === 1 ? '' : 's'}</p></div>
        <select className="field max-w-[200px]" value={role} onChange={e => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="doctor">Doctors</option>
          <option value="patient">Patients</option>
          <option value="receptionist">Receptionists</option>
          <option value="pharmacist">Pharmacists</option>
          <option value="lab_staff">Laboratory Staff</option>
        </select>
      </div>
      {loading ? <p className="p-8 text-center text-sm text-muted">Loading accounts…</p> : users.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-bold">Account</th><th className="px-5 py-3 font-bold">Role</th><th className="px-5 py-3 font-bold">Department</th><th className="px-5 py-3 font-bold">Status</th><th className="px-5 py-3 text-right font-bold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map(item => <tr key={item._id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><p className="text-sm font-semibold">{item.name} {item.patientId && <span className="ml-1 font-mono text-[11px] text-muted">({item.patientId})</span>}</p><p className="mt-1 text-xs text-muted">{item.email}</p>{item.specialization && <p className="mt-1 text-xs text-teal-dark">{item.specialization}{item.qualifications ? ` · ${item.qualifications}` : ''}</p>}</td><td className="px-5 py-4"><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold capitalize text-blue-700">{item.role.replace('_', ' ')}</span></td><td className="px-5 py-4 text-xs text-muted">{item.department?.name || '—'}</td><td className="px-5 py-4">{item.role === 'doctor' ? <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.approved ? 'bg-teal/10 text-teal-dark' : 'bg-amber-50 text-amber-700'}`}>{item.approved ? 'Approved' : 'Awaiting review'}</span> : <span className="text-xs text-slate-500">Active</span>}</td><td className="px-5 py-4 text-right"><button onClick={() => startEditing(item)} className="mr-3 text-xs font-semibold text-blue-700 hover:underline">Edit</button>{item.role === 'doctor' && <button onClick={() => setApproval(item, !item.approved)} className="mr-3 text-xs font-semibold text-teal-dark hover:underline">{item.approved ? 'Revoke' : 'Approve'}</button>}<button onClick={() => removeUser(item)} className="text-xs font-semibold text-rose-600 hover:underline">Deactivate</button></td></tr>)}</tbody></table></div> : <div className="p-10 text-center text-sm text-muted">No accounts match this filter.</div>}
    </section>
  </div>;
}
