import { useEffect, useMemo, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/PageHeader';

function DoctorAvatar({ name }) {
  const letters = name.split(' ').map(item => item[0]).slice(0, 2).join('').toUpperCase();
  return <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-teal/15 to-blue-soft text-lg font-bold text-teal-dark">{letters}</div>;
}

export default function DoctorsPage() {
  const { setNotice } = useAuth();
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [appointmentType, setAppointmentType] = useState('online');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDoctors() {
    setLoading(true);
    try {
      const [doctorResult, specializationResult] = await Promise.all([
        api.get('/doctors', { params: { search, specialization } }),
        api.get('/doctors/specializations')
      ]);
      setDoctors(doctorResult.data.doctors);
      setSpecializations(specializationResult.data.specializations);
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadDoctors(); }, [search, specialization]);

  const availableSlots = useMemo(() => {
    const now = Date.now();
    return selected?.availability?.flatMap(day =>
      day.slots
        .map(time => ({ date: day.date, time }))
        .filter(slot => new Date(`${slot.date}T${slot.time}:00`).getTime() > now)
    ) || [];
  }, [selected]);

  async function book(slot) {
    if (!reason.trim()) return setError('Please add a short reason for your visit.');
    setBusy(true);
    try {
      const { data } = await api.post('/appointments', { doctorId: selected._id, date: slot.date, time: slot.time, reason, type: appointmentType });
      setNotice({ message: data.message });
      setSelected(null);
      setReason('');
      await loadDoctors();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally { setBusy(false); }
  }

  return <div>
    <PageHeader eyebrow="Care team" title="Find your doctor" description="Explore verified specialists and choose an open consultation time." />
    <div className="card mb-6">
      <div className="grid gap-3 md:grid-cols-[1fr_260px_auto]">
        <label className="relative"><span className="sr-only">Search doctors</span><span className="absolute left-3.5 top-2.5 text-slate-400">⌕</span><input className="field pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by doctor name" /></label>
        <label><span className="sr-only">Filter by specialization</span><select className="field" value={specialization} onChange={event => setSpecialization(event.target.value)}><option value="">All specializations</option>{specializations.map(item => <option key={item}>{item}</option>)}</select></label>
        <div className="flex items-center px-2 text-xs text-muted">{doctors.length} doctor{doctors.length === 1 ? '' : 's'} available</div>
      </div>
    </div>
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {loading ? <div className="card py-12 text-center text-sm text-muted">Finding available doctors…</div> : doctors.length ? <div className="grid gap-4 xl:grid-cols-2">
      {doctors.map(doctor => <article key={doctor._id} className="card transition hover:-translate-y-0.5">
        <div className="flex items-start gap-4"><DoctorAvatar name={doctor.name} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-bold text-ink">Dr. {doctor.name}</h2><p className="mt-1 text-sm font-medium text-teal-dark">{doctor.specialization}{doctor.qualifications ? ` · ${doctor.qualifications}` : ''}</p>{doctor.experienceYears > 0 && <p className="mt-0.5 text-xs text-muted">{doctor.experienceYears} yrs experience</p>}</div><div className="rounded-xl bg-slate-50 px-3 py-2 text-right"><p className="text-[10px] uppercase tracking-wide text-muted">Consultation</p><p className="mt-0.5 text-sm font-bold text-ink">${Number(doctor.consultationFee || 0).toFixed(2)}</p></div></div><p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">{doctor.bio || 'A verified CareConnect specialist, ready to support your care.'}</p><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4"><p className="text-xs text-muted">{doctor.availability?.reduce((sum, day) => sum + day.slots.length, 0) || 0} open time slots</p><button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setSelected(doctor); setError(''); }}>View times <span>→</span></button></div></div></div>
      </article>)}
    </div> : <div className="card py-14 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-soft text-xl text-blue-700">⌕</div><h2 className="mt-4 font-bold">No doctors found</h2><p className="mt-2 text-sm text-muted">Try another name or specialization.</p></div>}

    {selected && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/50 p-4" role="dialog" aria-modal="true" aria-labelledby="book-title">
      <div className="my-auto w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-dark">Book a visit</p><h2 id="book-title" className="mt-1 text-xl font-bold">Dr. {selected.name}</h2><p className="mt-1 text-sm text-muted">{selected.specialization}</p></div><button onClick={() => setSelected(null)} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-50 text-slate-500" aria-label="Close">×</button></div>
        <label className="mt-5 block"><span className="label">Reason for visit</span><textarea rows="2" maxLength="1000" className="field resize-none" value={reason} onChange={event => setReason(event.target.value)} placeholder="Briefly tell the doctor what you need help with" /></label>
        <label className="mt-3 block"><span className="label">Appointment type</span><select className="field" value={appointmentType} onChange={event => setAppointmentType(event.target.value)}><option value="online">Online consultation (Video & Chat)</option><option value="in-person">In-person visit</option></select></label>
        <div className="mt-5"><p className="label">Open dates & times</p>{availableSlots.length ? <div className="max-h-52 space-y-2 overflow-auto">{availableSlots.map(slot => <button key={`${slot.date}-${slot.time}`} onClick={() => book(slot)} disabled={busy} className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-teal/50 hover:bg-teal/5 disabled:opacity-50"><span className="text-sm font-semibold">{new Date(`${slot.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="text-sm font-semibold text-teal-dark">{slot.time} →</span></button>)}</div> : <div className="rounded-xl bg-slate-50 p-4 text-sm text-muted">This doctor has no open future slots right now.</div>}</div>
        <p className="mt-4 text-xs text-muted">Fee: ${Number(selected.consultationFee || 0).toFixed(2)}. Invoice is generated automatically upon booking.</p>
        {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      </div>
    </div>}
  </div>;
}
