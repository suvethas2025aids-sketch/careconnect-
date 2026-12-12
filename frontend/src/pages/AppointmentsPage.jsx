import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';

const statusClass = {
  Pending: 'bg-amber-50 text-amber-700',
  Confirmed: 'bg-teal/10 text-teal-dark',
  Completed: 'bg-blue-50 text-blue-700',
  Cancelled: 'bg-slate-100 text-slate-500',
  Rejected: 'bg-rose-50 text-rose-600'
};

function appointmentDate(date, time) {
  return `${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${time}`;
}

export default function AppointmentsPage() {
  const { user, setNotice } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reschedule, setReschedule] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/appointments');
      setAppointments(data.appointments);
      setError('');
    } catch (requestError) { setError(getErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {   void load(); }, [load]);

  async function update(id, changes, successMessage) {
    setBusy(id);
    try {
      const { data } = await api.patch(`/appointments/${id}`, changes);
      setNotice({ message: data.message || successMessage });
      setReschedule('');
      await load();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally { setBusy(''); }
  }

  const heading = user.role === 'patient' ? 'Your appointments' : user.role === 'doctor' ? 'Appointment schedule' : 'Appointment management';
  return <div>
    <PageHeader eyebrow="Care schedule" title={heading} description={user.role === 'patient' ? 'Track appointment requests, manage upcoming visits, and view your care history.' : 'Review appointment requests, check in patients, and keep schedules up to date.'} />
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {loading ? <div className="card py-12 text-center text-sm text-muted">Loading appointments…</div> : appointments.length ? <div className="space-y-4">
      {appointments.map(item => {
        const counterpart = user.role === 'patient' ? item.doctor : item.patient;
        const canCancel = user.role === 'patient' && ['Pending', 'Confirmed'].includes(item.status);
        const canRespond = user.role === 'doctor' && item.status === 'Pending';
        const canComplete = user.role === 'doctor' && item.status === 'Confirmed';
        const canCheckIn = ['receptionist', 'admin'].includes(user.role) && ['Pending', 'Confirmed'].includes(item.status) && !item.checkedInAt;
        const canAdminEdit = ['admin', 'receptionist'].includes(user.role) && !['Cancelled', 'Rejected', 'Completed'].includes(item.status);
        return <article key={item._id} className="card">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
            <div className="flex gap-4">
              <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-lg font-bold ${user.role === 'patient' ? 'bg-blue-soft text-blue-700' : 'bg-teal/10 text-teal-dark'}`}>
                {counterpart?.name?.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'CC'}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-ink">{counterpart?.name || 'CareConnect user'}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass[item.status]}`}>{item.status}</span>
                  {item.checkedInAt && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">Checked in</span>}
                  {item.fee > 0 && <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.paymentStatus === 'Paid' ? 'bg-teal/10 text-teal-dark' : 'bg-slate-100 text-slate-600'}`}>{item.paymentStatus} (${item.fee})</span>}
                </div>
                <p className="mt-1 text-sm text-muted">{user.role === 'patient' ? item.doctor?.specialization : `${item.patient?.patientId || ''} ${item.patient?.email || 'Patient'}`} · {item.type === 'online' ? 'Online consultation' : 'In-person visit'}</p>
                <p className="mt-3 text-sm font-semibold text-slate-700">◷ &nbsp;{appointmentDate(item.date, item.time)}</p>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{item.reason}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:justify-end">
              {canRespond && <><button disabled={busy === item._id} onClick={() => update(item._id, { status: 'Confirmed' })} className="btn-primary px-3 py-2 text-xs">Confirm</button><button disabled={busy === item._id} onClick={() => update(item._id, { status: 'Rejected' })} className="btn-secondary px-3 py-2 text-xs">Decline</button></>}
              {canComplete && <button disabled={busy === item._id} onClick={() => update(item._id, { status: 'Completed' })} className="btn-primary px-3 py-2 text-xs">Mark complete</button>}
              {canCheckIn && <button disabled={busy === item._id} onClick={() => update(item._id, { checkedIn: true })} className="btn-primary px-3 py-2 text-xs">Check in</button>}
              {canCancel && <button disabled={busy === item._id} onClick={() => update(item._id, { status: 'Cancelled' })} className="btn-secondary px-3 py-2 text-xs">Cancel</button>}
              {user.role === 'patient' && ['Pending', 'Confirmed'].includes(item.status) && <button onClick={() => { setReschedule(reschedule === item._id ? '' : item._id); setNewDate(item.date); setNewTime(item.time); }} className="btn-secondary px-3 py-2 text-xs">Reschedule</button>}
              {canAdminEdit && <button disabled={busy === item._id} onClick={() => update(item._id, { status: 'Cancelled' })} className="btn-secondary px-3 py-2 text-xs">Cancel booking</button>}
            </div>
          </div>
          {reschedule === item._id && <form onSubmit={event => { event.preventDefault(); void update(item._id, { date: newDate, time: newTime }); }} className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_auto]">
            <label><span className="label">New date</span><input type="date" min={new Date().toISOString().slice(0, 10)} className="field" required value={newDate} onChange={event => setNewDate(event.target.value)} /></label>
            <label><span className="label">New time</span><input type="time" className="field" required value={newTime} onChange={event => setNewTime(event.target.value)} /></label>
            <button type="submit" disabled={busy === item._id} className="btn-primary self-end">{busy === item._id ? 'Saving…' : 'Request new time'}</button>
            <p className="text-xs text-muted sm:col-span-3">The new time must be offered by the doctor. Changing the time sends the appointment back for confirmation.</p>
          </form>}
        </article>;
      })}
    </div> : <div className="card py-16 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-soft text-xl text-blue-700">▤</div><h2 className="mt-4 font-bold">No appointments yet</h2><p className="mt-2 text-sm text-muted">{user.role === 'patient' ? 'Browse doctors to find a time that works for you.' : 'New appointment activity will appear here.'}</p>{user.role === 'patient' && <Link className="mt-4 inline-block text-sm font-semibold text-teal-dark" to="/doctors">Find a doctor →</Link>}</div>}
  </div>;
}
