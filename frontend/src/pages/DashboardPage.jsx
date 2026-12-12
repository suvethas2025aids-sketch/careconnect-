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
        if (user.role === 'admin') {
          const { data: dashboard } = await api.get('/admin/dashboard');
          if (active) setData(dashboard);
        } else if (user.role === 'pharmacist') {
          const { data: pharm } = await api.get('/pharmacy/dashboard');
          if (active) setData({ pharmacy: pharm });
        } else if (user.role === 'lab_staff') {
          const { data: lab } = await api.get('/lab/tests');
          if (active) setData({ labTests: lab.tests || [] });
        } else if (user.role === 'receptionist') {
          const [apptRes, billRes] = await Promise.all([api.get('/appointments'), api.get('/billing/summary')]);
          if (active) setData({ appointments: apptRes.data.appointments, billing: billRes.data.summary });
        } else {
          const [appointmentsResult, peopleResult] = await Promise.all([
            api.get('/appointments'),
            user.role === 'patient' ? api.get('/doctors') : api.get('/doctors/me/patients')
          ]);
          if (active) {
            setData({ appointments: appointmentsResult.data.appointments, people: peopleResult.data.doctors || peopleResult.data.patients || [] });
          }
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      }
    }
    void load();
    return () => { active = false; };
  }, [user.role, user.approved]);

  const appointments = data?.appointments || [];
  const upcoming = appointments.filter(item => ['Pending', 'Confirmed'].includes(item.status) && item.date >= new Date().toISOString().slice(0, 10)).slice(0, 5);
  const pending = appointments.filter(item => item.status === 'Pending').length;
  const nextAppointment = upcoming[0];

  return (
    <div>
      <PageHeader
        eyebrow={`${user.role.replace('_', ' ')} workspace`}
        title={user.role === 'admin' ? 'Hospital analytics & operations' : `Welcome back, ${user.name.split(' ')[0]}`}
        description={user.role === 'patient' ? 'Your health, appointments, and care team at a glance.' : user.role === 'doctor' ? 'Your schedule and patient care, all in one place.' : 'Live operational overview backed by MongoDB.'}
        action={user.role === 'patient' && <Link to="/doctors" className="btn-primary">Find a doctor <span>→</span></Link>}
      />
      {error && <div role="alert" className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      {user.role === 'admin' && data?.stats && <AdminOverview data={data} />}
      {user.role === 'doctor' && !user.approved && <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm leading-6 text-amber-900"><strong>Your doctor profile is awaiting review.</strong><p className="mt-1">Add your specialization in your profile, then an administrator can approve your account for appointments and the doctor directory.</p><Link to="/profile" className="mt-3 inline-block font-semibold text-amber-900 underline">Complete your profile →</Link></div>}
      {user.role === 'doctor' && user.approved && <DoctorOverview appointments={appointments} patients={data?.people || []} pending={pending} setNotice={setNotice} />}
      {user.role === 'patient' && <PatientOverview appointments={appointments} doctors={data?.people || []} nextAppointment={nextAppointment} />}
      {user.role === 'receptionist' && data && <ReceptionistOverview appointments={appointments} billing={data.billing} />}
      {user.role === 'pharmacist' && data?.pharmacy && <PharmacistOverview pharmacy={data.pharmacy} />}
      {user.role === 'lab_staff' && data && <LabStaffOverview tests={data.labTests || []} />}
    </div>
  );
}

function AdminOverview({ data }) {
  const stats = data.stats;
  const cards = [
    ['Patients', stats.patients, 'Active patient accounts', '♙', 'teal'],
    ['Doctors', stats.doctors, `${stats.doctorsWithAvailability} with open slots (${stats.openSlotsCount} slots)`, '⚕', 'blue'],
    ['Total Appointments', stats.appointments, `${stats.todaysAppointments} scheduled today`, '▤', 'violet'],
    ['Pending Review', stats.pendingAppointments, `${stats.confirmedAppointments} confirmed`, '◌', 'amber'],
    ['Completed Visits', stats.completedAppointments, `${stats.cancelledAppointments} cancelled/rejected`, '✓', 'teal'],
    ['Paid Revenue', `$${Number(stats.paidRevenue || 0).toLocaleString()}`, `Est. fees: $${Number(stats.estimatedRevenue || 0).toLocaleString()}`, '$', 'blue']
  ];
  return <div className="space-y-7">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label, value, note, icon, tone]) => <StatCard key={label} label={label} value={value} note={note} icon={icon} tone={tone} />)}</div>

    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card">
        <h2 className="font-bold text-ink">Department-wise Statistics</h2>
        <p className="mt-1 text-xs text-muted">Appointments grouped by clinical specialty</p>
        <div className="mt-4 space-y-3">
          {data.departmentStats?.length ? data.departmentStats.map(dep => (
            <div key={dep.department}>
              <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-ink">{dep.department}</span><span className="text-muted">{dep.appointments} total ({dep.completed} completed)</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal" style={{ width: `${Math.min(100, stats.appointments ? (dep.appointments / stats.appointments) * 100 : 0)}%` }} /></div>
            </div>
          )) : <p className="py-4 text-sm text-muted">No department activity recorded yet.</p>}
        </div>
      </section>

      <section className="card">
        <h2 className="font-bold text-ink">Monthly Appointment Trends</h2>
        <p className="mt-1 text-xs text-muted">Last 6 months volume from MongoDB</p>
        <div className="mt-4 space-y-3">
          {data.monthlyTrends?.length ? data.monthlyTrends.map(m => (
            <div key={m._id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5 text-xs">
              <span className="font-mono font-bold text-ink">{m._id}</span>
              <span className="text-slate-600">{m.total} total · <strong className="text-teal-dark">{m.completed} completed</strong> · {m.cancelled} cancelled</span>
            </div>
          )) : <p className="py-4 text-sm text-muted">No monthly trend data yet.</p>}
        </div>
      </section>
    </div>

    <div className="grid gap-5 xl:grid-cols-2">
      <section className="card">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-ink">Recent appointments</h2><p className="mt-1 text-xs text-muted">Latest activity across your hospital</p></div><Link to="/appointments" className="text-xs font-semibold text-teal-dark hover:underline">View all →</Link></div>
        {data.recentAppointments?.length ? <div className="space-y-1">{data.recentAppointments.map(item => <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3"><div className="min-w-[150px]"><p className="text-sm font-semibold">{item.patient?.name || 'Patient'}</p><p className="mt-1 text-xs text-muted">with Dr. {item.doctor?.name || 'Doctor'} · {dateLabel(item.date, item.time)}</p></div><Status value={item.status} /></div>)}</div> : <EmptyState text="No appointments have been booked yet." />}
      </section>
      <section className="card">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-ink">Operations & Alerts</h2><p className="mt-1 text-xs text-muted">Pharmacy, laboratory, and staff counts</p></div><Link to="/admin-ops" className="text-xs font-semibold text-teal-dark">Audit & settings →</Link></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-muted">Support Staff</p><p className="mt-1 text-xl font-bold">{stats.staffCount}</p></div>
          <div className="rounded-xl bg-amber-50 p-3"><p className="text-xs text-amber-800">Low-Stock Meds</p><p className="mt-1 text-xl font-bold text-amber-700">{stats.lowStockMedicines}</p></div>
          <div className="rounded-xl bg-blue-50 p-3"><p className="text-xs text-blue-800">Active Lab Orders</p><p className="mt-1 text-xl font-bold text-blue-700">{stats.pendingLabTests}</p></div>
        </div>
        <div className="mt-4 space-y-1">
          {data.recentUsers?.map(member => <div key={member._id} className="flex items-center justify-between border-t border-slate-100 py-2.5 text-xs"><span><strong>{member.name}</strong> ({member.email})</span><span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold capitalize text-blue-700">{member.role.replace('_', ' ')}</span></div>)}
        </div>
      </section>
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
        <section className="card"><h2 className="font-bold">Set availability</h2><p className="mt-1 text-xs leading-5 text-muted">Offer appointment times on a date (24-hour HH:MM, comma separated).</p><form onSubmit={saveAvailability} className="mt-4 space-y-3"><label className="block"><span className="label">Date</span><input type="date" min={today} required value={date} onChange={event => setDate(event.target.value)} className="field" /></label><label className="block"><span className="label">Available times</span><input className="field" placeholder="09:00, 10:30, 14:00" value={slots} onChange={event => setSlots(event.target.value)} /></label><button type="submit" disabled={saving} className="btn-primary w-full">{saving ? 'Saving…' : 'Save availability'}</button></form></section>
        <section className="card"><div className="flex justify-between"><h2 className="font-bold">Your patients</h2><Link to="/records" className="text-xs font-semibold text-teal-dark">Records</Link></div>{patients.length ? patients.slice(0, 4).map(patient => <p key={patient._id} className="mt-3 border-t border-slate-100 pt-3 text-sm font-medium">{patient.name} {patient.patientId ? <span className="text-xs text-muted">({patient.patientId})</span> : ''}</p>) : <p className="mt-3 text-sm text-muted">Patients with appointments will appear here.</p>}</section>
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
        {appointments.length ? appointments.slice(0, 5).map(item => <div key={item._id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3"><div><p className="text-sm font-semibold">Dr. {item.doctor?.name || 'Care team'}</p><p className="mt-1 text-xs text-muted">{item.doctor?.specialization || 'Consultation'} · {dateLabel(item.date, item.time)}</p></div><Status value={item.status} /></div>) : <EmptyState text="Book your first visit to start your care journey." action={<Link className="font-semibold text-teal-dark" to="/doctors">Find a doctor →</Link>} />}
      </section>
      <section className="overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-card">
        <div className="flex items-center justify-between"><div className="rounded-full bg-teal/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-teal-200">Next up</div><span className="text-2xl text-teal-300">♡</span></div>
        {nextAppointment ? <><h2 className="mt-5 text-xl font-bold">Dr. {nextAppointment.doctor?.name || 'Your care team'}</h2><p className="mt-1 text-sm text-slate-300">{nextAppointment.doctor?.specialization || 'Medical consultation'}</p><div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm font-semibold">{dateLabel(nextAppointment.date, nextAppointment.time)}</p><p className="mt-1 text-xs text-slate-400">{nextAppointment.type === 'online' ? 'Online consultation' : 'In-person visit'}</p></div><Link to="/consultations" className="mt-4 inline-block text-sm font-semibold text-teal-300">Consultations →</Link></> : <><h2 className="mt-5 text-xl font-bold">Care, on your schedule.</h2><p className="mt-2 text-sm leading-6 text-slate-300">Browse verified doctors and book a time that works for you.</p><Link to="/doctors" className="mt-6 inline-flex rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-dark">Find a doctor →</Link></>}
        <p className="mt-4 border-t border-white/10 pt-4 text-xs text-slate-400">{doctors.length} verified doctors available</p>
      </section>
    </div>
  </div>;
}

function ReceptionistOverview({ appointments, billing }) {
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Total Appointments" value={appointments.length} note="Front-desk schedule" icon="▤" tone="blue" />
      <StatCard label="Pending Confirmation" value={appointments.filter(a => a.status === 'Pending').length} note="Awaiting review" icon="◌" tone="amber" />
      <StatCard label="Unpaid Invoices" value={billing?.unpaidCount || 0} note={`$${Number(billing?.pendingAmount || 0).toFixed(2)} pending`} icon="$" tone="teal" />
    </div>
    <div className="flex gap-3">
      <Link to="/appointments" className="btn-primary">Manage Appointments & Check-ins</Link>
      <Link to="/billing" className="btn-secondary">Open Billing Desk</Link>
    </div>
  </div>;
}

function PharmacistOverview({ pharmacy }) {
  const s = pharmacy.stats || {};
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-4">
      <StatCard label="Medicines" value={s.totalMedicines || 0} note="Active SKUs" icon="✚" tone="teal" />
      <StatCard label="Low Stock Alerts" value={s.lowStockCount || 0} note="Need restock" icon="!" tone="amber" />
      <StatCard label="Expiring Soon" value={s.expiringSoonCount || 0} note="Within 30 days" icon="◷" tone="violet" />
      <StatCard label="Dispenses" value={s.totalDispenses || 0} note="Recorded orders" icon="✓" tone="blue" />
    </div>
    <Link to="/pharmacy" className="btn-primary inline-flex">Open Pharmacy Inventory & Dispensing →</Link>
  </div>;
}

function LabStaffOverview({ tests }) {
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Requested Tests" value={tests.filter(t => t.status === 'Requested').length} note="Awaiting sample" icon="⚗" tone="amber" />
      <StatCard label="Processing" value={tests.filter(t => ['Sample Collected', 'Processing'].includes(t.status)).length} note="In laboratory" icon="◷" tone="blue" />
      <StatCard label="Completed Reports" value={tests.filter(t => t.status === 'Completed').length} note="Published" icon="✓" tone="teal" />
    </div>
    <Link to="/lab" className="btn-primary inline-flex">Open Laboratory Queue →</Link>
  </div>;
}

function EmptyState({ text, action }) {
  return <div className="grid min-h-36 place-items-center text-center"><div><div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-slate-50 text-lg text-slate-400">⌕</div><p className="text-sm text-muted">{text}</p>{action && <div className="mt-2 text-sm">{action}</div>}</div></div>;
}
