import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';

function dateLabel(date, time) {
  if (!date) return '—';
  return `${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${time ? ` · ${time}` : ''}`;
}

function Status({ value }) {
  const tone = { Confirmed: 'bg-teal/10 text-teal-dark', Pending: 'bg-amber-50 text-amber-700', Completed: 'bg-blue-50 text-blue-700', Cancelled: 'bg-slate-100 text-slate-500', Rejected: 'bg-rose-50 text-rose-600' };
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone[value] || 'bg-slate-100 text-slate-600'}`}>{value}</span>;
}

export default function DashboardPage() {
  const { user, setNotice } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (user.role === 'doctor' && !user.approved) {
        setData({ appointments: [], people: [] });
        return;
      }
      try {
        const [appointmentsResult, peopleResult] = await Promise.all([
          api.get('/appointments'),
          user.role === 'patient' ? api.get('/doctors') : user.role === 'doctor' ? api.get('/doctors/me/patients') : Promise.resolve({ data: {} })
        ]);
        if (user.role === 'admin') {
          const { data: dashboard } = await api.get('/admin/dashboard');
          if (active) setData(dashboard);
        } else if (active) {
          setData({ appointments: appointmentsResult.data.appointments, people: peopleResult.data.doctors || peopleResult.data.patients || [] });
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      }
    }
    load();
    return () => { active = false; };
  }, [user.role]);

  const appointments = data?.appointments || [];
  const upcoming = appointments.filter(item => ['Pending', 'Confirmed'].includes(item.status) && item.date >= new Date().toISOString().slice(0, 10)).slice(0, 5);
  const pending = appointments.filter(item => item.status === 'Pending').length;
  const nextAppointment = upcoming[0];

  return (
    <div>
      <PageHeader eyebrow={`${user.role} workspace`} title={user.role === 'admin' ? 'Operations overview' : `Welcome back, ${user.name.split(' ')[0]}`} description={user.role === 'patient' ? 'Your health, appointments, and care team at a glance.' : user.role === 'doctor' ? 'Your schedule and patient care, all in one place.' : 'A clear view of your hospital’s activity and care delivery.'} action={user.role === 'patient' && <Link to="/doctors" className="btn-primary">Find a doctor <span>→</span></Link>} />
      {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {user.role === 'admin' && data?.stats && <AdminOverview data={data} />}
      {user.role === 'doctor' && !user.approved && <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm leading-6 text-amber-900"><strong>Your doctor profile is awaiting review.</strong><p className="mt-1">Add your specialization in your profile, then an administrator can approve your account for appointments and the doctor directory.</p><Link to="/profile" className="mt-3 inline-block font-semibold text-amber-900 underline">Complete your profile →</Link></div>}
      {user.role === 'doctor' && <DoctorOverview appointments={appointments} patients={data?.people || []} pending={pending} setNotice={setNotice} />}
      {user.role === 'patient' && <PatientOverview appointments={appointments} doctors={data?.people || []} nextAppointment={nextAppointment} />}
    </div>
  );
}

function AdminOverview({ data }) {
  const stats = data.stats;
  const cards = [
    ['Patients', stats.patients, 'Registered patient accounts', '♙', 'teal'],
    ['Doctors', stats.doctors, 'Care team members', '⚕', 'blue'],
    ['Appointments', stats.appointments, 'All-time appointments', '▤', 'violet'],
    ["Today's visits", stats.todaysAppointments, 'Scheduled for today', '◷', 'amber'],
    ['Awaiting review', stats.pendingAppointments, 'Pending appointments', '◌', 'amber'],
    ['Completed', stats.completedAppointments, 'Care delivered', '✓', 'teal']
  ];
  return <div className="space-y-7">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value, note, icon, tone]) => <StatCard key={label} label={label} value={value} note={note} icon={icon} tone={tone} />)}</div>
    <div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
      <section className="card">
        <div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold text-ink">Recent appointments</h2><p className="mt-1 text-xs text-muted">Latest activity across your hospital</p></div><Link to="/appointments" className="text-xs font-semibold text-teal-dark hover:underline">View all →</Link></div>
        {data.recentAppointments?.length ? <div className="space-y-1">{data.recentAppointments.map(item => <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3"><div className="min-w-[150px]"><p className="text-sm font-semibold">{item.patient?.name || 'Patient'}</p><p className="mt-1 text-xs text-muted">with {item.doctor?.name || 'Doctor'} · {dateLabel(item.date, item.time)}</p></div><Status value={item.status} /></div>)}</div> : <EmptyState text="No appointments have been booked yet." />}
      </section>
      <section className="card"><div className="flex items-start justify-between"><div><h2 className="font-bold text-ink">Completed care</h2><p className="mt-1 text-xs text-muted">Estimated fees for completed consultations</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal/10 text-teal-dark">$</span></div><p className="mt-7 text-4xl font-bold tracking-tight text-ink">${Number(stats.revenue || 0).toLocaleString()}</p><div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal" style={{ width: `${Math.min(100, stats.appointments ? stats.completedAppointments / stats.appointments * 100 : 0)}%` }} /></div><p className="mt-2 text-xs text-muted">{stats.completedAppointments} completed appointment{stats.completedAppointments === 1 ? '' : 's'} · fees are not payment records</p><Link to="/accounts" className="btn-secondary mt-6 w-full">Manage people & access</Link></section>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card"><div className="mb-5"><h2 className="font-bold text-ink">Appointment status</h2><p className="mt-1 text-xs text-muted">Current distribution of recorded care</p></div><div className="space-y-4">{[['Completed', stats.completedAppointments, 'bg-teal'], ['Pending', stats.pendingAppointments, 'bg-amber-400'], ['Scheduled today', stats.todaysAppointments, 'bg-blue-500']].map(([label, value, color]) => <div key={label}><div className="mb-1.5 flex justify-between text-xs"><span className="font-medium text-slate-600">{label}</span><span className="font-bold text-ink">{value}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, stats.appointments ? value / stats.appointments * 100 : 0)}%` }} /></div></div>)}</div></section>
      <section className="card"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-ink">Recent registrations</h2><p className="mt-1 text-xs text-muted">Newest members of your care community</p></div><Link to="/accounts" className="text-xs font-semibold text-teal-dark">Manage →</Link></div>{data.recentUsers?.length ? data.recentUsers.map(member => <div key={member._id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="text-sm font-semibold">{member.name}</p><p className="mt-1 text-xs text-muted">{member.email}</p></div><div className="text-right"><span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold capitalize text-blue-700">{member.role}</span><p className="mt-1 text-[10px] text-slate-400">{new Date(member.createdAt).toLocaleDateString()}</p></div></div>) : <p className="py-6 text-sm text-muted">No registrations yet.</p>}</section>
    </div>
  </div>;
}

function DoctorOverview({ appointments, patients, pending, setNotice }) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState('');
  const [saving, setSaving] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = appointments.filter(item => ['Pending', 'Confirmed'].includes(item.status) && item.date >= today);

  async function saveAvailability(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const list = slots.split(',').map(item => item.trim()).filter(Boolean);
      await api.put('/doctors/me/availability', { date, slots: list });
      setNotice({ message: 'Your availability has been updated.' });
      setSlots('');
    } catch (error) {
      setNotice({ message: getErrorMessage(error), type: 'error' });
    } finally { setSaving(false); }
  }

  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Upcoming appointments" value={upcoming.length} note="Pending and confirmed visits" icon="◷" tone="blue" /><StatCard label="Needs your review" value={pending} note="Appointment requests" icon="◌" tone="amber" /><StatCard label="Assigned patients" value={patients.length} note="Patients in your care" icon="♙" tone="teal" /></div>
    <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
      <section className="card"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Upcoming appointments</h2><p className="mt-1 text-xs text-muted">Stay on top of your patient schedule</p></div><Link to="/appointments" className="text-xs font-semibold text-teal-dark hover:underline">Manage schedule →</Link></div>
        {upcoming.length ? upcoming.slice(0, 6).map(item => <div key={item._id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="text-sm font-semibold">{item.patient?.name || 'Patient'}</p><p className="mt-1 text-xs text-muted">{dateLabel(item.date, item.time)} · {item.type === 'online' ? 'Online' : 'In person'}</p></div><Status value={item.status} /></div>) : <EmptyState text="Your upcoming schedule is clear." />}</section>
      <div className="space-y-5">
        <section className="card"><h2 className="font-bold">Set availability</h2><p className="mt-1 text-xs leading-5 text-muted">Offer appointment times on a date. Separate times with commas (24-hour clock). Leave times empty to remove the date.</p><form onSubmit={saveAvailability} className="mt-4 space-y-3"><label className="block"><span className="label">Date</span><input type="date" min={today} required value={date} onChange={event => setDate(event.target.value)} className="field" /></label><label className="block"><span className="label">Available times</span><input className="field" placeholder="09:00, 10:30, 14:00" value={slots} onChange={event => setSlots(event.target.value)} /></label><button disabled={saving} className="btn-primary w-full">{saving ? 'Saving…' : 'Save availability'}</button></form></section>
        <section className="card"><div className="flex justify-between"><h2 className="font-bold">Your patients</h2><Link to="/records" className="text-xs font-semibold text-teal-dark">Records</Link></div>{patients.length ? patients.slice(0, 4).map(patient => <p key={patient._id} className="mt-3 border-t border-slate-100 pt-3 text-sm font-medium">{patient.name}</p>) : <p className="mt-3 text-sm text-muted">Patients with appointments will appear here.</p>}</section>
      </div>
    </div>
  </div>;
}

function PatientOverview({ appointments, doctors, nextAppointment }) {
  const completed = appointments.filter(item => item.status === 'Completed').length;
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Appointments" value={appointments.length} note="Your complete care history" icon="▤" tone="blue" /><StatCard label="Upcoming visits" value={appointments.filter(item => ['Pending', 'Confirmed'].includes(item.status) && item.date >= new Date().toISOString().slice(0, 10)).length} note="Stay ready for your next visit" icon="◷" tone="teal" /><StatCard label="Completed visits" value={completed} note="Your care journey so far" icon="✓" tone="violet" /></div>
    <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
      <section className="card"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold">Your appointments</h2><p className="mt-1 text-xs text-muted">Recent and upcoming visits</p></div><Link to="/appointments" className="text-xs font-semibold text-teal-dark">View all →</Link></div>
        {appointments.length ? appointments.slice(0, 5).map(item => <div key={item._id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="text-sm font-semibold">{item.doctor?.name || 'Care team'}</p><p className="mt-1 text-xs text-muted">{item.doctor?.specialization || 'Consultation'} · {dateLabel(item.date, item.time)}</p></div><Status value={item.status} /></div>) : <EmptyState text="Book your first visit to start your care journey." action={<Link className="font-semibold text-teal-dark" to="/doctors">Find a doctor →</Link>} />}
      </section>
      <section className="overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-card">
        <div className="flex items-center justify-between"><div className="rounded-full bg-teal/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal-200">Next up</div><span className="text-2xl text-teal-300">♡</span></div>
        {nextAppointment ? <><h2 className="mt-5 text-xl font-bold">{nextAppointment.doctor?.name || 'Your care team'}</h2><p className="mt-1 text-sm text-slate-300">{nextAppointment.doctor?.specialization || 'Medical consultation'}</p><div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm font-semibold">{dateLabel(nextAppointment.date, nextAppointment.time)}</p><p className="mt-1 text-xs text-slate-400">{nextAppointment.type === 'online' ? 'Online consultation' : 'In-person visit'}</p></div><Link to="/appointments" className="mt-4 inline-block text-sm font-semibold text-teal-300">Appointment details →</Link></> : <><h2 className="mt-5 text-xl font-bold">Care, on your schedule.</h2><p className="mt-2 text-sm leading-6 text-slate-300">Browse verified doctors and book a time that works for you.</p><Link to="/doctors" className="mt-6 inline-flex rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-dark">Find a doctor →</Link></>}
        <p className="mt-4 border-t border-white/10 pt-4 text-xs text-slate-400">{doctors.length} verified doctors available</p>
      </section>
    </div>
  </div>;
}

function EmptyState({ text, action }) {
  return <div className="grid min-h-36 place-items-center text-center"><div><div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-slate-50 text-lg text-slate-400">⌕</div><p className="text-sm text-muted">{text}</p>{action && <div className="mt-2 text-sm">{action}</div>}</div></div>;
}
