import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function RecordsPage() {
  const { user, setNotice } = useAuth();
  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState({ patientId: '', appointmentId: '', diagnosis: '', notes: '', medication: '', dosage: '', frequency: '', duration: '' });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadRecords = useCallback(async () => {
    try {
      const { data } = await api.get('/medical-records');
      setRecords(data.records);
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadRecords();
    if (user.role === 'doctor') api.get('/doctors/me/patients').then(({ data }) => setPatients(data.patients)).catch(error => setError(getErrorMessage(error)));
  }, [loadRecords, user.role]);

  async function submit(event) {
    event.preventDefault();
    const prescriptionStarted = [form.medication, form.dosage, form.frequency, form.duration].some(value => value.trim());
    if (prescriptionStarted && ![form.medication, form.dosage, form.frequency, form.duration].every(value => value.trim())) {
      setError('Complete medication, dosage, frequency, and duration to add a prescription.');
      return;
    }
    setSaving(true);
    setError('');
    const body = new FormData();
    body.append('patientId', form.patientId);
    body.append('appointmentId', form.appointmentId);
    body.append('diagnosis', form.diagnosis);
    body.append('notes', form.notes);
    body.append('prescriptions', JSON.stringify(
      form.medication.trim() ? [{ medication: form.medication, dosage: form.dosage, frequency: form.frequency, duration: form.duration }] : []
    ));
    if (file) body.append('document', file);
    try {
      const { data } = await api.post('/medical-records', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setNotice({ message: data.message });
      setForm({ patientId: '', appointmentId: '', diagnosis: '', notes: '', medication: '', dosage: '', frequency: '', duration: '' });
      setFile(null);
      setFileKey(value => value + 1);
      await loadRecords();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setSaving(false); }
  }

  async function download(record) {
    try {
      const { data } = await api.get(`/medical-records/${record._id}/document`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = record.document.originalName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  return <div>
    <PageHeader eyebrow="Health history" title={user.role === 'doctor' ? 'Patient records' : 'Medical records'} description={user.role === 'doctor' ? 'Create visit notes and prescriptions for patients in your care.' : 'Your diagnoses, care notes, and prescriptions in one private place.'} />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {user.role === 'doctor' && <section className="card mb-6">
      <h2 className="font-bold">Add a consultation record</h2><p className="mt-1 text-xs text-muted">Only patients assigned to your care are available.</p>
      <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2">
        <label><span className="label">Patient</span><select className="field" required value={form.patientId} onChange={event => setForm({ ...form, patientId: event.target.value })}><option value="">Select a patient</option>{patients.map(patient => <option key={patient._id} value={patient._id}>{patient.name}</option>)}</select></label>
        <label><span className="label">Diagnosis</span><input className="field" required maxLength="2000" value={form.diagnosis} onChange={event => setForm({ ...form, diagnosis: event.target.value })} placeholder="Clinical diagnosis" /></label>
        <label className="md:col-span-2"><span className="label">Consultation notes</span><textarea rows="3" maxLength="5000" className="field resize-y" value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} placeholder="Visit notes and care guidance" /></label>
        <div className="rounded-xl bg-slate-50 p-4 md:col-span-2"><p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">Prescription (optional)</p><div className="grid gap-3 sm:grid-cols-2"><input className="field" placeholder="Medication" value={form.medication} onChange={event => setForm({ ...form, medication: event.target.value })} /><input className="field" placeholder="Dosage" value={form.dosage} onChange={event => setForm({ ...form, dosage: event.target.value })} /><input className="field" placeholder="Frequency" value={form.frequency} onChange={event => setForm({ ...form, frequency: event.target.value })} /><input className="field" placeholder="Duration" value={form.duration} onChange={event => setForm({ ...form, duration: event.target.value })} /></div><p className="mt-2 text-[11px] text-muted">Complete all four fields to add a prescription.</p></div>
        <label className="md:col-span-2"><span className="label">Attach medical document (optional · PDF, JPEG, PNG · max 5 MB)</span><input key={fileKey} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="field file:mr-3 file:border-0 file:bg-transparent file:text-xs file:font-semibold" onChange={event => setFile(event.target.files?.[0] || null)} /></label>
        <button disabled={saving || !patients.length} className="btn-primary md:col-span-2 md:justify-self-start">{saving ? 'Saving record…' : 'Save medical record'}</button>
      </form>
    </section>}

    {loading ? <div className="card py-12 text-center text-sm text-muted">Loading secure records…</div> : records.length ? <div className="space-y-4">
      {records.map(record => <article key={record._id} className="card">
        <div className="flex flex-col justify-between gap-3 sm:flex-row"><div><p className="text-[11px] font-bold uppercase tracking-wider text-teal-dark">{new Date(record.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p><h2 className="mt-1 text-lg font-bold">{record.diagnosis}</h2><p className="mt-1 text-sm text-muted">Dr. {record.doctor?.name || 'Care team'}{record.doctor?.specialization ? ` · ${record.doctor.specialization}` : ''}</p></div>{record.document && <button className="btn-secondary self-start px-3 py-2 text-xs" onClick={() => download(record)}>Download document ↓</button>}</div>
        {record.notes && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">{record.notes}</p>}
        {!!record.prescriptions?.length && <div className="mt-4 border-t border-slate-100 pt-4"><h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Prescriptions</h3><div className="grid gap-3 sm:grid-cols-2">{record.prescriptions.map((item, index) => <div key={`${record._id}-${index}`} className="rounded-xl border border-teal/10 bg-teal/5 p-3"><p className="text-sm font-bold text-ink">{item.medication}</p><p className="mt-1 text-xs text-slate-600">{item.dosage} · {item.frequency} · {item.duration}</p></div>)}</div></div>}
      </article>)}
    </div> : <div className="card py-16 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-soft text-xl text-blue-700">♡</div><h2 className="mt-4 font-bold">No medical records yet</h2><p className="mt-2 text-sm text-muted">{user.role === 'patient' ? 'Your care team will add visit notes and prescriptions here.' : 'Records you create for assigned patients will appear here.'}</p>{user.role === 'patient' && <Link className="mt-4 inline-block text-sm font-semibold text-teal-dark" to="/doctors">Find a doctor →</Link>}</div>}
  </div>;
}
