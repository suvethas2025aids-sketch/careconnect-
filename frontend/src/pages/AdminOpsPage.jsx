import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function AdminOpsPage() {
  const { setNotice } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState({ hospitalName: '', contactEmail: '', contactPhone: '', address: '', sessionTimeoutMinutes: 60 });
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '', phone: '' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [deptRes, logRes, setRes] = await Promise.all([
        api.get('/admin/departments'),
        api.get('/admin/audit-logs'),
        api.get('/admin/settings')
      ]);
      setDepartments(deptRes.data.departments || []);
      setLogs(logRes.data.logs || []);
      if (setRes.data.settings) setSettings(setRes.data.settings);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addDepartment(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/admin/departments', deptForm);
      setNotice({ message: data.message });
      setDeptForm({ name: '', code: '', description: '', phone: '' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function archiveDepartment(id) {
    try {
      await api.delete(`/admin/departments/${id}`);
      setNotice({ message: 'Department archived' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function saveSettings(e) {
    e.preventDefault();
    try {
      const { data } = await api.patch('/admin/settings', {
        hospitalName: settings.hospitalName,
        contactEmail: settings.contactEmail,
        contactPhone: settings.contactPhone,
        address: settings.address,
        sessionTimeoutMinutes: Number(settings.sessionTimeoutMinutes)
      });
      setNotice({ message: data.message });
    } catch (err) { setError(getErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Departments, audit trail & settings" description="Configure clinical departments, inspect system activity logs, and manage hospital settings." />
      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-bold">Hospital departments</h2>
          <form onSubmit={addDepartment} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input required className="field" placeholder="Department name" value={deptForm.name} onChange={e => setDeptForm({ ...deptForm, name: e.target.value })} />
            <input required className="field" placeholder="Code (e.g. NEURO)" value={deptForm.code} onChange={e => setDeptForm({ ...deptForm, code: e.target.value })} />
            <input className="field sm:col-span-2" placeholder="Description" value={deptForm.description} onChange={e => setDeptForm({ ...deptForm, description: e.target.value })} />
            <button type="submit" className="btn-primary sm:col-span-2">Add department</button>
          </form>
          <div className="mt-4 space-y-2">
            {departments.map(d => (
              <div key={d._id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-sm">
                <div><p className="font-semibold">{d.name} <span className="font-mono text-xs text-teal-dark">({d.code})</span></p><p className="text-xs text-muted">{d.description}</p></div>
                <button onClick={() => archiveDepartment(d._id)} className="text-xs font-semibold text-rose-600 hover:underline">Archive</button>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="font-bold">System settings</h2>
          <form onSubmit={saveSettings} className="mt-4 space-y-3">
            <label className="block"><span className="label">Hospital name</span><input className="field" value={settings.hospitalName || ''} onChange={e => setSettings({ ...settings, hospitalName: e.target.value })} /></label>
            <label className="block"><span className="label">Contact email</span><input type="email" className="field" value={settings.contactEmail || ''} onChange={e => setSettings({ ...settings, contactEmail: e.target.value })} /></label>
            <label className="block"><span className="label">Contact phone</span><input className="field" value={settings.contactPhone || ''} onChange={e => setSettings({ ...settings, contactPhone: e.target.value })} /></label>
            <label className="block"><span className="label">Address</span><input className="field" value={settings.address || ''} onChange={e => setSettings({ ...settings, address: e.target.value })} /></label>
            <label className="block"><span className="label">Session timeout (minutes)</span><input type="number" min="5" max="1440" className="field" value={settings.sessionTimeoutMinutes || 60} onChange={e => setSettings({ ...settings, sessionTimeoutMinutes: e.target.value })} /></label>
            <button type="submit" className="btn-primary">Save settings</button>
          </form>
        </section>
      </div>

      <section className="card p-0">
        <div className="border-b border-slate-100 p-5"><h2 className="font-bold">Recent system activity & security audit log</h2></div>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="bg-slate-50 text-[10px] uppercase text-slate-500"><th className="px-4 py-2.5">Timestamp</th><th className="px-4 py-2.5">Actor</th><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Resource</th><th className="px-4 py-2.5">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map(log => (
                <tr key={log._id}>
                  <td className="px-4 py-2.5 text-muted">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-medium">{log.actorEmail || 'system'} ({log.actorRole})</td>
                  <td className="px-4 py-2.5 font-mono">{log.action}</td>
                  <td className="px-4 py-2.5">{log.resource}</td>
                  <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 font-semibold ${log.status === 'success' ? 'bg-teal/10 text-teal-dark' : 'bg-rose-50 text-rose-700'}`}>{log.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
