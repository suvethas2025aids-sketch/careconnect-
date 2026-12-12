import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

const blankMed = { name: '', genericName: '', category: '', sku: '', manufacturer: '', stock: 0, lowStockThreshold: 15, unitPrice: 0, expiryDate: '', batchNumber: '' };

export default function PharmacyPage() {
  const { setNotice } = useAuth();
  const [medicines, setMedicines] = useState([]);
  const [dispenses, setDispenses] = useState([]);
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [medForm, setMedForm] = useState(blankMed);
  const [dispenseForm, setDispenseForm] = useState({ patientId: '', medicineId: '', quantity: 1, dosage: '', notes: '' });
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [medRes, dispRes, patRes] = await Promise.all([
        api.get('/pharmacy/medicines', { params: { search, lowStock: lowStockOnly ? 'true' : undefined } }),
        api.get('/pharmacy/dispenses'),
        api.get('/patients')
      ]);
      setMedicines(medRes.data.medicines || []);
      setDispenses(dispRes.data.dispenses || []);
      setPatients(patRes.data.patients || []);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [search, lowStockOnly]);

  useEffect(() => { load(); }, [load]);

  async function addMedicine(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/pharmacy/medicines', medForm);
      setNotice({ message: data.message });
      setMedForm(blankMed);
      setShowAdd(false);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function restock(med, delta) {
    try {
      const { data } = await api.patch(`/pharmacy/medicines/${med._id}`, { stock: Math.max(0, med.stock + delta) });
      setNotice({ message: data.message });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  async function dispenseMedicine(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/pharmacy/dispenses', {
        patientId: dispenseForm.patientId,
        notes: dispenseForm.notes,
        items: [{ medicineId: dispenseForm.medicineId, quantity: Number(dispenseForm.quantity), dosage: dispenseForm.dosage }]
      });
      setNotice({ message: data.message });
      setDispenseForm({ patientId: '', medicineId: '', quantity: 1, dosage: '', notes: '' });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Pharmacy" title="Medicine inventory & dispensing" description="Track stock availability, expiry dates, low-stock alerts, and dispense prescriptions." action={<button onClick={() => setShowAdd(!showAdd)} className="btn-primary">＋ Add medicine</button>} />
      {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {showAdd && (
        <form onSubmit={addMedicine} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label><span className="label">Medicine name</span><input className="field" required value={medForm.name} onChange={e => setMedForm({ ...medForm, name: e.target.value })} /></label>
          <label><span className="label">Generic name</span><input className="field" value={medForm.genericName} onChange={e => setMedForm({ ...medForm, genericName: e.target.value })} /></label>
          <label><span className="label">Category</span><input className="field" required value={medForm.category} onChange={e => setMedForm({ ...medForm, category: e.target.value })} placeholder="Antibiotic" /></label>
          <label><span className="label">SKU</span><input className="field" required value={medForm.sku} onChange={e => setMedForm({ ...medForm, sku: e.target.value })} placeholder="MED-001" /></label>
          <label><span className="label">Stock qty</span><input type="number" min="0" required className="field" value={medForm.stock} onChange={e => setMedForm({ ...medForm, stock: e.target.value })} /></label>
          <label><span className="label">Low-stock alert at</span><input type="number" min="0" className="field" value={medForm.lowStockThreshold} onChange={e => setMedForm({ ...medForm, lowStockThreshold: e.target.value })} /></label>
          <label><span className="label">Unit price ($)</span><input type="number" min="0" step="0.01" required className="field" value={medForm.unitPrice} onChange={e => setMedForm({ ...medForm, unitPrice: e.target.value })} /></label>
          <label><span className="label">Expiry date</span><input type="date" required className="field" value={medForm.expiryDate} onChange={e => setMedForm({ ...medForm, expiryDate: e.target.value })} /></label>
          <div className="sm:col-span-2 lg:col-span-4"><button type="submit" className="btn-primary">Save medicine</button></div>
        </form>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.35fr_.65fr]">
        <section className="card p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <input className="field max-w-xs" placeholder="Search medicine, generic, SKU…" value={search} onChange={e => setSearch(e.target.value)} />
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <input type="checkbox" checked={lowStockOnly} onChange={e => setLowStockOnly(e.target.checked)} /> Low stock only
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-[10px] uppercase text-slate-500"><th className="px-4 py-3">Medicine</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Expiry</th><th className="px-4 py-3 text-right">Adjust</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.map(med => {
                  const isLow = med.stock <= med.lowStockThreshold;
                  return (
                    <tr key={med._id}>
                      <td className="px-4 py-3"><p className="font-semibold">{med.name}</p><p className="text-xs text-muted">{med.sku} · ${Number(med.unitPrice).toFixed(2)}</p></td>
                      <td className="px-4 py-3 text-xs">{med.category}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${isLow ? 'bg-rose-50 text-rose-700' : 'bg-teal/10 text-teal-dark'}`}>{med.stock} units</span></td>
                      <td className="px-4 py-3 text-xs text-muted">{med.expiryDate}</td>
                      <td className="px-4 py-3 text-right"><button onClick={() => restock(med, 20)} className="text-xs font-semibold text-teal-dark hover:underline">+20 stock</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!medicines.length && <p className="p-8 text-center text-sm text-muted">No medicines in inventory.</p>}
          </div>
        </section>

        <section className="card">
          <h2 className="font-bold">Dispense prescription</h2>
          <form onSubmit={dispenseMedicine} className="mt-4 space-y-3">
            <label className="block"><span className="label">Patient</span><select required className="field" value={dispenseForm.patientId} onChange={e => setDispenseForm({ ...dispenseForm, patientId: e.target.value })}><option value="">Select patient</option>{patients.map(p => <option key={p._id} value={p._id}>{p.name} ({p.patientId})</option>)}</select></label>
            <label className="block"><span className="label">Medicine</span><select required className="field" value={dispenseForm.medicineId} onChange={e => setDispenseForm({ ...dispenseForm, medicineId: e.target.value })}><option value="">Select medicine</option>{medicines.filter(m => m.stock > 0).map(m => <option key={m._id} value={m._id}>{m.name} ({m.stock} left)</option>)}</select></label>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="label">Quantity</span><input type="number" min="1" required className="field" value={dispenseForm.quantity} onChange={e => setDispenseForm({ ...dispenseForm, quantity: e.target.value })} /></label>
              <label><span className="label">Dosage</span><input className="field" value={dispenseForm.dosage} onChange={e => setDispenseForm({ ...dispenseForm, dosage: e.target.value })} placeholder="1 tab BID" /></label>
            </div>
            <label className="block"><span className="label">Notes</span><input className="field" value={dispenseForm.notes} onChange={e => setDispenseForm({ ...dispenseForm, notes: e.target.value })} /></label>
            <button type="submit" className="btn-primary w-full">Dispense & deduct stock</button>
          </form>

          <h3 className="mt-6 border-t border-slate-100 pt-4 text-sm font-bold">Recent dispenses</h3>
          <div className="mt-3 space-y-2">
            {dispenses.slice(0, 5).map(d => (
              <div key={d._id} className="rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-semibold">{d.patient?.name} · ${Number(d.totalAmount).toFixed(2)}</p>
                <p className="mt-0.5 text-muted">{d.items.map(i => `${i.medicineName} x${i.quantity}`).join(', ')}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
