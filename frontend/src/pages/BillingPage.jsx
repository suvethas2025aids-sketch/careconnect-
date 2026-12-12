import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function BillingPage() {
  const { user, setNotice } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [patients, setPatients] = useState([]);
  const [newInvoice, setNewInvoice] = useState({ patientId: '', description: '', category: 'Consultation', amount: '' });
  const [payModal, setPayModal] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('sandbox_card');
  const [cardLast4, setCardLast4] = useState('4242');
  const [refundModal, setRefundModal] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' });
  const [error, setError] = useState('');

  const canManage = ['admin', 'receptionist'].includes(user.role);

  const load = useCallback(async () => {
    try {
      const reqs = [api.get('/billing/invoices')];
      if (canManage) reqs.push(api.get('/billing/summary'), api.get('/patients'));
      const res = await Promise.all(reqs);
      setInvoices(res[0].data.invoices || []);
      if (res[1]) setSummary(res[1].data.summary);
      if (res[2]) setPatients(res[2].data.patients || []);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [canManage]);

  useEffect(() => { load(); }, [load]);

  async function createInvoice(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/billing/invoices', {
        patientId: newInvoice.patientId,
        items: [{ description: newInvoice.description, category: newInvoice.category, amount: Number(newInvoice.amount) }]
      });
      setNotice({ message: data.message });
      setNewInvoice({ patientId: '', description: '', category: 'Consultation', amount: '' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function submitPayment(e) {
    e.preventDefault();
    try {
      const payload = {
        paymentMethod,
        ...(paymentMethod === 'sandbox_card' ? { cardLast4 } : {})
      };
      const { data } = await api.post(`/billing/invoices/${payModal._id}/pay`, payload);
      setNotice({ message: data.message });
      setPayModal(null);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function submitRefund(e) {
    e.preventDefault();
    try {
      const { data } = await api.post(`/billing/invoices/${refundModal._id}/refund`, {
        amount: Number(refundForm.amount),
        reason: refundForm.reason
      });
      setNotice({ message: data.message });
      setRefundModal(null);
      setRefundForm({ amount: '', reason: '' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function downloadPdf(invoice) {
    try {
      const { data } = await api.get(`/billing/invoices/${invoice._id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoice.invoiceNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(getErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Billing & Payments" title="Invoices & sandbox checkout" description="Pay hospital invoices via tokenized sandbox checkout (no raw card numbers stored) and download PDF receipts." />
      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="card"><p className="text-xs text-muted">Gross Collected</p><p className="mt-2 text-2xl font-bold text-ink">${Number(summary.grossCollected).toFixed(2)}</p></div>
          <div className="card"><p className="text-xs text-muted">Net Revenue</p><p className="mt-2 text-2xl font-bold text-teal-dark">${Number(summary.netRevenue).toFixed(2)}</p></div>
          <div className="card"><p className="text-xs text-muted">Pending Balance</p><p className="mt-2 text-2xl font-bold text-amber-700">${Number(summary.pendingAmount).toFixed(2)}</p></div>
          <div className="card"><p className="text-xs text-muted">Total Refunded</p><p className="mt-2 text-2xl font-bold text-rose-600">${Number(summary.totalRefunded).toFixed(2)}</p></div>
        </div>
      )}

      {canManage && (
        <form onSubmit={createInvoice} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label><span className="label">Patient</span><select required className="field" value={newInvoice.patientId} onChange={e => setNewInvoice({ ...newInvoice, patientId: e.target.value })}><option value="">Select patient</option>{patients.map(p => <option key={p._id} value={p._id}>{p.name} ({p.patientId})</option>)}</select></label>
          <label><span className="label">Description</span><input required className="field" value={newInvoice.description} onChange={e => setNewInvoice({ ...newInvoice, description: e.target.value })} placeholder="Consultation / Lab fee" /></label>
          <label><span className="label">Category</span><select className="field" value={newInvoice.category} onChange={e => setNewInvoice({ ...newInvoice, category: e.target.value })}><option>Consultation</option><option>Pharmacy</option><option>Laboratory</option><option>Procedure</option><option>Other</option></select></label>
          <label><span className="label">Amount ($)</span><input type="number" min="0" step="0.01" required className="field" value={newInvoice.amount} onChange={e => setNewInvoice({ ...newInvoice, amount: e.target.value })} /></label>
          <div className="sm:col-span-2 lg:col-span-4"><button type="submit" className="btn-primary">Generate invoice</button></div>
        </form>
      )}

      <div className="space-y-4">
        {invoices.map(inv => (
          <article key={inv._id} className="card flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-ink">{inv.invoiceNumber}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${inv.status === 'Paid' ? 'bg-teal/10 text-teal-dark' : inv.status === 'Unpaid' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>{inv.status}</span>
              </div>
              <p className="mt-1 text-xs text-muted">{inv.patient?.name} · {inv.items.map(i => i.description).join(', ')}</p>
              <p className="mt-2 text-lg font-bold text-ink">${Number(inv.totalAmount).toFixed(2)}</p>
              {inv.gatewayTransactionId && <p className="text-[11px] font-mono text-muted">Ref: {inv.gatewayTransactionId}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {inv.status === 'Unpaid' && <button onClick={() => setPayModal(inv)} className="btn-primary px-3 py-2 text-xs">Pay (Sandbox)</button>}
              {user.role === 'admin' && ['Paid', 'Partially Refunded'].includes(inv.status) && <button onClick={() => setRefundModal(inv)} className="btn-secondary px-3 py-2 text-xs">Issue Refund</button>}
              <button onClick={() => downloadPdf(inv)} className="btn-secondary px-3 py-2 text-xs">Download PDF ↓</button>
            </div>
          </article>
        ))}
        {!invoices.length && <div className="card py-12 text-center text-sm text-muted">No invoices recorded yet.</div>}
      </div>

      {payModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <form onSubmit={submitPayment} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between"><h2 className="font-bold">Sandbox Checkout · {payModal.invoiceNumber}</h2><button type="button" onClick={() => setPayModal(null)} className="text-xl text-slate-400">×</button></div>
            <p className="text-sm text-muted">Amount due: <strong className="text-ink">${Number(payModal.totalAmount).toFixed(2)}</strong>. CareConnect never stores raw card numbers or CVVs.</p>
            <label className="block"><span className="label">Payment method</span><select className="field" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}><option value="sandbox_card">Sandbox Card</option><option value="sandbox_upi">Sandbox UPI / Instant</option><option value="insurance">Insurance Claim</option><option value="cash">Cash (Front Desk)</option></select></label>
            {paymentMethod === 'sandbox_card' && <label className="block"><span className="label">Card last 4 digits (demo reference only)</span><input maxLength="4" pattern="\d{4}" required className="field font-mono" value={cardLast4} onChange={e => setCardLast4(e.target.value)} /></label>}
            <button type="submit" className="btn-primary w-full">Confirm sandbox payment</button>
          </form>
        </div>
      )}

      {refundModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <form onSubmit={submitRefund} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between"><h2 className="font-bold">Process Refund · {refundModal.invoiceNumber}</h2><button type="button" onClick={() => setRefundModal(null)} className="text-xl text-slate-400">×</button></div>
            <label className="block"><span className="label">Refund amount ($)</span><input type="number" step="0.01" min="0.01" required className="field" value={refundForm.amount} onChange={e => setRefundForm({ ...refundForm, amount: e.target.value })} /></label>
            <label className="block"><span className="label">Reason</span><input required className="field" value={refundForm.reason} onChange={e => setRefundForm({ ...refundForm, reason: e.target.value })} /></label>
            <button type="submit" className="btn-primary w-full">Process refund</button>
          </form>
        </div>
      )}
    </div>
  );
}
