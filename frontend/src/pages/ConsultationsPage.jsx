import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

export default function ConsultationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/consultations');
      setItems(data.consultations);
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function openRoom(item) {
    try {
      const { data } = await api.get(`/consultations/${item._id}`);
      setRoom(data);
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
  }

  const today = new Date().toISOString().slice(0, 10);
  return <div>
    <PageHeader eyebrow="Telemedicine" title="Online consultations" description="Secure, appointment-based access to your online care sessions." />
    <div className="mb-6 flex gap-3 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><span className="text-lg">ⓘ</span><p><strong>Live video is not enabled.</strong> The appointment room works for scheduling and consultation details. A video provider adapter and server credentials must be configured before real audio/video calls can be offered.</p></div>
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {items.length ? <div className="grid gap-4 xl:grid-cols-2">{items.map(item => {
      const counterpart = user.role === 'patient' ? item.doctor : item.patient;
      const joinable = item.status === 'Confirmed' && item.date <= today;
      return <article key={item._id} className="card">
        <div className="flex items-start justify-between gap-3"><div><span className="rounded-full bg-teal/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-dark">Online consultation</span><h2 className="mt-3 font-bold">{counterpart?.name || 'CareConnect user'}</h2><p className="mt-1 text-sm text-muted">{user.role === 'patient' ? item.doctor?.specialization : 'Patient'}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.status === 'Confirmed' ? 'bg-teal/10 text-teal-dark' : 'bg-amber-50 text-amber-700'}`}>{item.status}</span></div>
        <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="text-sm font-semibold">{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · {item.time}</p><p className="mt-1 text-xs text-muted">{item.reason}</p></div>
        <button disabled={!['Confirmed', 'Completed'].includes(item.status)} onClick={() => openRoom(item)} className="btn-primary mt-4 w-full">{item.status === 'Pending' ? 'Waiting for confirmation' : 'Open consultation room →'}</button>
        {!joinable && item.status === 'Confirmed' && <p className="mt-2 text-center text-xs text-muted">The appointment is confirmed. Open its room for session details.</p>}
      </article>;
    })}</div> : <div className="card py-14 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal/10 text-xl text-teal-dark">◉</div><h2 className="mt-4 font-bold">No online consultations</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{user.role === 'patient' ? 'Choose an online appointment when booking a doctor to see your consultation here.' : 'Online appointments with your patients will appear here.'}</p></div>}
    {room && <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"><div className="w-full max-w-2xl rounded-3xl bg-white p-5 shadow-2xl sm:p-8"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-dark">Consultation room</p><h2 className="mt-1 text-xl font-bold">Your appointment is ready</h2></div><button onClick={() => setRoom(null)} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-50 text-slate-500" aria-label="Close room">×</button></div>
      <div className="my-6 grid aspect-video place-items-center rounded-2xl bg-ink p-6 text-center text-white"><div><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/10 text-2xl text-teal-300">◉</div><p className="mt-4 font-semibold">Video connection unavailable</p><p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-300">{room.video.message}</p></div></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Care team</p><p className="mt-1 text-sm font-semibold">{room.consultation.doctor?.name}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Appointment</p><p className="mt-1 text-sm font-semibold">{room.consultation.date} · {room.consultation.time}</p></div></div>
      <p className="mt-4 text-xs leading-5 text-muted">This room provides appointment details only. It does not transmit audio or video.</p>
    </div></div>}
  </div>;
}
