import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function LabPage() {
  const { user, setNotice } = useAuth();
  const [tests, setTests] = useState([]);
  const [patients, setPatients] = useState([]);
  const [orderForm, setOrderForm] = useState({ patientId: '', testName: '', category: 'General Pathology', priority: 'Routine', notes: '' });
  const [resultModal, setResultModal] = useState(null);
  const [resultSummary, setResultSummary] = useState('');
  const [reportFile, setReportFile] = useState(null);
  const [error, setError] = useState('');

  const canOrder = ['doctor', 'admin'].includes(user.role);
  const canProcess = ['lab_staff', 'admin'].includes(user.role);

  const load = useCallback(async () => {
    try {
      const reqs = [api.get('/lab/tests')];
      if (user.role === 'doctor') reqs.push(api.get('/doctors/me/patients'));
      else if (user.role === 'admin') reqs.push(api.get('/patients'));
      const res = await Promise.all(reqs);
      setTests(res[0].data.tests || []);
      if (res[1]) setPatients(res[1].data.patients || []);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [user.role]);

  useEffect(() => { load(); }, [load]);

  async function requestTest(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/lab/tests', orderForm);
      setNotice({ message: data.message });
      setOrderForm({ patientId: '', testName: '', category: 'General Pathology', priority: 'Routine', notes: '' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function setStatus(testId, status) {
    try {
      const { data } = await api.patch(`/lab/tests/${testId}/status`, { status });
      setNotice({ message: data.message });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function submitResults(e) {
    e.preventDefault();
    try {
      const body = new FormData();
      body.append('resultSummary', resultSummary);
      if (reportFile) body.append('report', reportFile);
      const { data } = await api.post(`/lab/tests/${resultModal._id}/results`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setNotice({ message: data.message });
      setResultModal(null);
      setResultSummary('');
      setReportFile(null);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function downloadReport(test) {
    try {
      const { data } = await api.get(`/lab/tests/${test._id}/report`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = test.reportDocument.originalName || 'lab-report.pdf';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(getErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Diagnostics" title="Laboratory management" description="Manage lab test requests, sample collection, processing status, and verified reports." />
      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {canOrder && (
        <form onSubmit={requestTest} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label><span className="label">Patient</span><select required className="field" value={orderForm.patientId} onChange={e => setOrderForm({ ...orderForm, patientId: e.target.value })}><option value="">Select patient</option>{patients.map(p => <option key={p._id} value={p._id}>{p.name} ({p.patientId})</option>)}</select></label>
          <label><span className="label">Test name</span><input required className="field" value={orderForm.testName} onChange={e => setOrderForm({ ...orderForm, testName: e.target.value })} placeholder="Complete Blood Count (CBC)" /></label>
          <label><span className="label">Category</span><input className="field" value={orderForm.category} onChange={e => setOrderForm({ ...orderForm, category: e.target.value })} /></label>
          <label><span className="label">Priority</span><select className="field" value={orderForm.priority} onChange={e => setOrderForm({ ...orderForm, priority: e.target.value })}><option>Routine</option><option>Urgent</option><option>STAT</option></select></label>
          <div className="sm:col-span-2 lg:col-span-4"><button type="submit" className="btn-primary">Order lab test</button></div>
        </form>
      )}

      <div className="space-y-4">
        {tests.map(test => (
          <article key={test._id} className="card flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-ink">{test.testName}</h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">{test.status}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">{test.priority}</span>
              </div>
              <p className="mt-1 text-xs text-muted">Patient: {test.patient?.name} ({test.patient?.patientId}) · Ordered by Dr. {test.doctor?.name}</p>
              {test.resultSummary && <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{test.resultSummary}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {canProcess && test.status === 'Requested' && <button onClick={() => setStatus(test._id, 'Sample Collected')} className="btn-secondary px-3 py-2 text-xs">Sample Collected</button>}
              {canProcess && test.status === 'Sample Collected' && <button onClick={() => setStatus(test._id, 'Processing')} className="btn-secondary px-3 py-2 text-xs">Start Processing</button>}
              {canProcess && ['Requested', 'Sample Collected', 'Processing'].includes(test.status) && <button onClick={() => setResultModal(test)} className="btn-primary px-3 py-2 text-xs">Publish Results</button>}
              {test.reportDocument && <button onClick={() => downloadReport(test)} className="btn-secondary px-3 py-2 text-xs">Download Report ↓</button>}
            </div>
          </article>
        ))}
        {!tests.length && <div className="card py-12 text-center text-sm text-muted">No laboratory tests found.</div>}
      </div>

      {resultModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <form onSubmit={submitResults} className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between"><h2 className="font-bold">Publish results: {resultModal.testName}</h2><button type="button" onClick={() => setResultModal(null)} className="text-xl text-slate-400">×</button></div>
            <label className="block"><span className="label">Result summary</span><textarea required rows="4" className="field" value={resultSummary} onChange={e => setResultSummary(e.target.value)} placeholder="Enter verified diagnostic findings…" /></label>
            <label className="block"><span className="label">Attach lab report (optional · PDF, JPEG, PNG · max 5 MB)</span><input type="file" accept=".pdf,.jpg,.jpeg,.png" className="field" onChange={e => setReportFile(e.target.files?.[0] || null)} /></label>
            <button type="submit" className="btn-primary w-full">Publish & notify patient and doctor</button>
          </form>
        </div>
      )}
    </div>
  );
}
