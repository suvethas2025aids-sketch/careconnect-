import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function RecordsPage() {
  const { user, setNotice } = useAuth();
  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState({
    patientId: '', appointmentId: '', recordType: 'consultation', diagnosis: '', notes: '',
    bloodPressure: '', heartRate: '', temperature: '', oxygenSaturation: '',
    medication: '', dosage: '', frequency: '', duration: '', instructions: ''
  });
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
    if (user.role === 'doctor') {
      api.get('/doctors/me/patients')
        .then(({ data }) => setPatients(data.patients))
        .catch(err => setError(getErrorMessage(err)));
    }
  }, [loadRecords, user.role]);

  async function submit(event) {
    event.preventDefault();
    const prescriptionStarted = [form.medication, form.dosage, form.frequency, form.duration].some(v => v.trim());
    if (prescriptionStarted && ![form.medication, form.dosage, form.frequency, form.duration].every(v => v.trim())) {
      setError('Complete medication, dosage, frequency, and duration to add a prescription.');
      return;
    }
    setSaving(true);
    setError('');
    const body = new FormData();
    body.append('patientId', form.patientId);
    body.append('appointmentId', form.appointmentId);
    body.append('recordType', form.recordType);
    body.append('diagnosis', form.diagnosis);
    body.append('notes', form.notes);
    body.append('vitals', JSON.stringify({
      bloodPressure: form.bloodPressure,
      heartRate: form.heartRate,
      temperature: form.temperature,
      oxygenSaturation: form.oxygenSaturation
    }));
    body.append('prescriptions', JSON.stringify(
      form.medication.trim() ? [{
        medication: form.medication,
        dosage: form.dosage,
        frequency: form.frequency,
        duration: form.duration,
        instructions: form.instructions
      }] : []
    ));
    if (file) body.append('document', file);
    try {
      const { data } = await api.post('/medical-records', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setNotice({ message: data.message });
      setForm({
        patientId: '', appointmentId: '', recordType: 'consultation', diagnosis: '', notes: '',
        bloodPressure: '', heartRate: '', temperature: '', oxygenSaturation: '',
        medication: '', dosage: '', frequency: '', duration: '', instructions: ''
      });
      setFile(null);
      setFileKey(value => value + 1);
      await loadRecords();
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setSaving(false); }
  }

  async function downloadBlob(url, filename) {
    try {
      const { data } = await api.get(url, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  return <div>
    <PageHeader eyebrow="Electronic Medical Records" title={user.role === 'doctor' ? 'Patient records & Rx' : 'Medical records & prescriptions'} description={user.role === 'doctor' ? 'Create clinical notes, vitals, and printable prescriptions for assigned patients.' : 'Your diagnoses, vitals, clinical notes, and downloadable prescriptions.'} />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {user.role === 'doctor' && <section className="card mb-6">
      <h2 className="font-bold">Add a clinical record & prescription</h2>
      <p className="mt-1 text-xs text-muted">Only patients with confirmed or completed appointments are available.</p>
      <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2">
        <label><span className="label">Patient</span><select className="field" required value={form.patientId} onChange={e => setForm({ ...form, patientId: e.target.value })}><option value="">Select a patient</option>{patients.map(p => <option key={p._id} value={p._id}>{p.name} {p.patientId ? `(${p.patientId})` : ''}</option>)}</select></label>
        <label><span className="label">Record type</span><select className="field" value={form.recordType} onChange={e => setForm({ ...form, recordType: e.target.value })}><option value="consultation">Consultation</option><option value="lab">Lab Summary</option><option value="immunization">Immunization</option><option value="discharge">Discharge Summary</option></select></label>
        <label className="md:col-span-2"><span className="label">Diagnosis</span><input className="field" required maxLength="2000" value={form.diagnosis} onChange={e => setForm({ ...form, diagnosis: e.target.value })} placeholder="Clinical diagnosis" /></label>
        <div className="grid gap-3 sm:grid-cols-4 md:col-span-2">
          <input className="field" placeholder="BP (e.g. 120/80)" value={form.bloodPressure} onChange={e => setForm({ ...form, bloodPressure: e.target.value })} />
          <input className="field" placeholder="HR (e.g. 72 bpm)" value={form.heartRate} onChange={e => setForm({ ...form, heartRate: e.target.value })} />
          <input className="field" placeholder="Temp (e.g. 98.6 F)" value={form.temperature} onChange={e => setForm({ ...form, temperature: e.target.value })} />
          <input className="field" placeholder="SpO2 (e.g. 99%)" value={form.oxygenSaturation} onChange={e => setForm({ ...form, oxygenSaturation: e.target.value })} />
        </div>
        <label className="md:col-span-2"><span className="label">Clinical notes</span><textarea rows="3" maxLength="5000" className="field resize-y" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Visit notes and care guidance" /></label>
        <div className="rounded-xl bg-slate-50 p-4 md:col-span-2">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">Prescription (optional)</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className="field" placeholder="Medication" value={form.medication} onChange={e => setForm({ ...form, medication: e.target.value })} />
            <input className="field" placeholder="Dosage (e.g. 500mg)" value={form.dosage} onChange={e => setForm({ ...form, dosage: e.target.value })} />
            <input className="field" placeholder="Frequency (e.g. Twice daily)" value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })} />
            <input className="field" placeholder="Duration (e.g. 7 days)" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })} />
            <input className="field sm:col-span-2" placeholder="Instructions (e.g. Take after meals)" value={form.instructions} onChange={e => setForm({ ...form, instructions: e.target.value })} />
          </div>
        </div>
        <label className="md:col-span-2"><span className="label">Attach medical document (optional · PDF, JPEG, PNG · max 5 MB)</span><input key={fileKey} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="field file:mr-3 file:border-0 file:bg-transparent file:text-xs file:font-semibold" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
        <button type="submit" disabled={saving || !patients.length} className="btn-primary md:col-span-2 md:justify-self-start">{saving ? 'Saving record…' : 'Save medical record'}</button>
      </form>
    </section>}

    {loading ? <div className="card py-12 text-center text-sm text-muted">Loading secure records…</div> : records.length ? <div className="space-y-4">
      {records.map(record => <article key={record._id} className="card">
        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-dark">{new Date(record.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600">{record.recordType || 'consultation'}</span>
            </div>
            <h2 className="mt-1 text-lg font-bold">{record.diagnosis}</h2>
            <p className="mt-1 text-sm text-muted">
              {user.role === 'doctor' ? `Patient: ${record.patient?.name || 'Patient'} · ` : ''}
              Dr. {record.doctor?.name || 'Care team'}{record.doctor?.specialization ? ` · ${record.doctor.specialization}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start">
            {!!record.prescriptions?.length && (
              <button className="btn-primary px-3 py-2 text-xs" onClick={() => downloadBlob(`/prescriptions/${record._id}/pdf`, `prescription-${record._id}.pdf`)}>
                Download Rx PDF ↓
              </button>
            )}
            {record.document && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={() => downloadBlob(`/medical-records/${record._id}/document`, record.document.originalName)}>
                Download document ↓
              </button>
            )}
          </div>
        </div>
        {(record.vitals?.bloodPressure || record.vitals?.heartRate || record.vitals?.temperature || record.vitals?.oxygenSaturation) && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
            {record.vitals.bloodPressure && <span className="rounded-lg bg-slate-50 px-2.5 py-1">BP: {record.vitals.bloodPressure}</span>}
            {record.vitals.heartRate && <span className="rounded-lg bg-slate-50 px-2.5 py-1">HR: {record.vitals.heartRate}</span>}
            {record.vitals.temperature && <span className="rounded-lg bg-slate-50 px-2.5 py-1">Temp: {record.vitals.temperature}</span>}
            {record.vitals.oxygenSaturation && <span className="rounded-lg bg-slate-50 px-2.5 py-1">SpO2: {record.vitals.oxygenSaturation}</span>}
          </div>
        )}
        {record.notes && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">{record.notes}</p>}
        {!!record.prescriptions?.length && <div className="mt-4 border-t border-slate-100 pt-4"><h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Prescriptions</h3><div className="grid gap-3 sm:grid-cols-2">{record.prescriptions.map((item, index) => <div key={`${record._id}-${index}`} className="rounded-xl border border-teal/10 bg-teal/5 p-3"><p className="text-sm font-bold text-ink">{item.medication}</p><p className="mt-1 text-xs text-slate-600">{item.dosage} · {item.frequency} · {item.duration}</p>{item.instructions && <p className="mt-1 text-xs text-teal-dark">{item.instructions}</p>}</div>)}</div></div>}
      </article>)}
    </div> : <div className="card py-16 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-soft text-xl text-blue-700">♡</div><h2 className="mt-4 font-bold">No medical records yet</h2><p className="mt-2 text-sm text-muted">{user.role === 'patient' ? 'Your care team will add visit notes and prescriptions here.' : 'Records you create for assigned patients will appear here.'}</p>{user.role === 'patient' && <Link className="mt-4 inline-block text-sm font-semibold text-teal-dark" to="/doctors">Find a doctor →</Link>}</div>}
  </div>;
}
