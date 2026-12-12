import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function ProfilePage() {
  const { user, refreshUser, setNotice } = useAuth();
  const [form, setForm] = useState({
    name: '', phone: '', bio: '',
    specialization: '', qualifications: '', experienceYears: 0, consultationFee: 0,
    dateOfBirth: '', gender: '', bloodGroup: '', address: '',
    emergencyName: '', emergencyPhone: '', emergencyRelation: '',
    allergies: '', medicalHistory: '', currentMedications: ''
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/auth/profile').then(({ data }) => {
      const u = data.user;
      setForm({
        name: u.name || '',
        phone: u.phone || '',
        bio: u.bio || '',
        specialization: u.specialization || '',
        qualifications: u.qualifications || '',
        experienceYears: u.experienceYears || 0,
        consultationFee: u.consultationFee || 0,
        dateOfBirth: u.dateOfBirth || '',
        gender: u.gender || '',
        bloodGroup: u.bloodGroup || '',
        address: u.address || '',
        emergencyName: u.emergencyContact?.name || '',
        emergencyPhone: u.emergencyContact?.phone || '',
        emergencyRelation: u.emergencyContact?.relation || '',
        allergies: (u.allergies || []).join(', '),
        medicalHistory: (u.medicalHistory || []).join(', '),
        currentMedications: (u.currentMedications || []).join(', ')
      });
    }).catch(requestError => setError(getErrorMessage(requestError)));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const splitList = str => str.split(',').map(s => s.trim()).filter(Boolean);
      const body = {
        name: form.name,
        phone: form.phone,
        bio: form.bio,
        ...(user.role === 'doctor' ? {
          specialization: form.specialization,
          qualifications: form.qualifications,
          experienceYears: Number(form.experienceYears) || 0,
          consultationFee: Number(form.consultationFee) || 0
        } : {}),
        ...(user.role === 'patient' ? {
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          bloodGroup: form.bloodGroup,
          address: form.address,
          emergencyContact: {
            name: form.emergencyName,
            phone: form.emergencyPhone,
            relation: form.emergencyRelation
          },
          allergies: splitList(form.allergies),
          medicalHistory: splitList(form.medicalHistory),
          currentMedications: splitList(form.currentMedications)
        } : {})
      };
      await api.patch('/auth/profile', body);
      await refreshUser();
      setNotice({ message: 'Your profile has been updated.' });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    setChangingPw(true);
    setError('');
    try {
      const { data } = await api.post('/auth/change-password', passwords);
      setNotice({ message: data.message });
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader eyebrow="Account settings" title="Your profile" description="Keep your contact, clinical, and security details up to date." />
      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      <form onSubmit={submit} className="card">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-soft text-lg font-bold text-blue-700">
              {user.name.split(' ').map(item => item[0]).slice(0, 2).join('').toUpperCase()}
            </div>
            <div>
              <h2 className="font-bold">{user.name}</h2>
              <p className="text-sm capitalize text-muted">{user.role.replace('_', ' ')} · {user.email}</p>
            </div>
          </div>
          {user.patientId && (
            <div className="rounded-xl border border-teal/20 bg-teal/5 px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-teal-dark">Unique Patient ID</p>
              <p className="font-mono text-sm font-bold text-ink">{user.patientId}</p>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Full name</span><input className="field" required maxLength="100" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label><span className="label">Email address</span><input className="field bg-slate-50" value={user.email} disabled /><span className="mt-1 block text-[11px] text-muted">Email is managed by administrators.</span></label>
          <label><span className="label">Phone number</span><input type="tel" className="field" maxLength="30" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>

          {user.role === 'doctor' && (
            <>
              <label><span className="label">Specialization</span><input className="field" maxLength="80" value={form.specialization} onChange={e => setForm({ ...form, specialization: e.target.value })} /></label>
              <label><span className="label">Qualifications</span><input className="field" maxLength="200" value={form.qualifications} onChange={e => setForm({ ...form, qualifications: e.target.value })} placeholder="MBBS, MD" /></label>
              <label><span className="label">Experience (years)</span><input type="number" min="0" max="80" className="field" value={form.experienceYears} onChange={e => setForm({ ...form, experienceYears: e.target.value })} /></label>
              <label><span className="label">Consultation fee ($)</span><input type="number" min="0" step="0.01" className="field" value={form.consultationFee} onChange={e => setForm({ ...form, consultationFee: e.target.value })} /></label>
            </>
          )}

          {user.role === 'patient' && (
            <>
              <label><span className="label">Date of birth</span><input type="date" className="field" value={form.dateOfBirth} onChange={e => setForm({ ...form, dateOfBirth: e.target.value })} /></label>
              <label><span className="label">Gender</span><select className="field" value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })}><option value="">Select</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option></select></label>
              <label><span className="label">Blood group</span><input className="field" maxLength="10" value={form.bloodGroup} onChange={e => setForm({ ...form, bloodGroup: e.target.value })} placeholder="e.g. O+" /></label>
              <label className="sm:col-span-2"><span className="label">Address</span><input className="field" maxLength="300" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label>
              <label><span className="label">Emergency contact name</span><input className="field" value={form.emergencyName} onChange={e => setForm({ ...form, emergencyName: e.target.value })} /></label>
              <label><span className="label">Emergency contact phone</span><input className="field" value={form.emergencyPhone} onChange={e => setForm({ ...form, emergencyPhone: e.target.value })} /></label>
              <label className="sm:col-span-2"><span className="label">Allergies (comma separated)</span><input className="field" value={form.allergies} onChange={e => setForm({ ...form, allergies: e.target.value })} placeholder="Penicillin, Peanuts" /></label>
              <label className="sm:col-span-2"><span className="label">Medical history (comma separated)</span><input className="field" value={form.medicalHistory} onChange={e => setForm({ ...form, medicalHistory: e.target.value })} placeholder="Asthma, Hypertension" /></label>
              <label className="sm:col-span-2"><span className="label">Current medications (comma separated)</span><input className="field" value={form.currentMedications} onChange={e => setForm({ ...form, currentMedications: e.target.value })} placeholder="Metformin 500mg" /></label>
            </>
          )}

          <label className="sm:col-span-2"><span className="label">{user.role === 'doctor' ? 'Professional bio' : 'About you'}</span><textarea rows="3" maxLength="1000" className="field resize-y" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} /></label>
        </div>
        <button type="submit" disabled={saving} className="btn-primary mt-6">{saving ? 'Saving…' : 'Save profile changes'}</button>
      </form>

      <form onSubmit={submitPassword} className="card">
        <h2 className="font-bold">Security · Change password</h2>
        <p className="mt-1 text-xs text-muted">Changing your password revokes other active sessions.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label><span className="label">Current password</span><input type="password" required className="field" value={passwords.currentPassword} onChange={e => setPasswords({ ...passwords, currentPassword: e.target.value })} /></label>
          <label><span className="label">New password (8+ characters)</span><input type="password" minLength="8" required className="field" value={passwords.newPassword} onChange={e => setPasswords({ ...passwords, newPassword: e.target.value })} /></label>
        </div>
        <button type="submit" disabled={changingPw} className="btn-secondary mt-4">{changingPw ? 'Updating…' : 'Update password'}</button>
      </form>
    </div>
  );
}
