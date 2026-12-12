import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api, { getErrorMessage } from '../services/api';

const links = {
  admin: [
    ['/', 'Overview', '◈'],
    ['/accounts', 'People & staff', '♙'],
    ['/admin-ops', 'Departments & ops', '⚙'],
    ['/appointments', 'Appointments', '▤'],
    ['/pharmacy', 'Pharmacy', '✚'],
    ['/lab', 'Laboratory', '⚗'],
    ['/billing', 'Billing', '$'],
    ['/assessments', 'Assessments', '✓']
  ],
  doctor: [
    ['/', 'Overview', '◈'],
    ['/appointments', 'Appointments', '▤'],
    ['/records', 'Medical records', '♡'],
    ['/consultations', 'Consultations', '◉'],
    ['/lab', 'Laboratory', '⚗'],
    ['/assessments', 'Assessments', '✓'],
    ['/profile', 'My profile', '⚙']
  ],
  patient: [
    ['/', 'Overview', '◈'],
    ['/doctors', 'Find a doctor', '⌕'],
    ['/appointments', 'Appointments', '▤'],
    ['/consultations', 'Consultations', '◉'],
    ['/records', 'My records', '♡'],
    ['/lab', 'Lab results', '⚗'],
    ['/billing', 'Billing & pay', '$'],
    ['/assessments', 'Assessments & AI', '✓'],
    ['/profile', 'My profile', '⚙']
  ],
  receptionist: [
    ['/', 'Overview', '◈'],
    ['/appointments', 'Appointments', '▤'],
    ['/billing', 'Billing & pay', '$'],
    ['/assessments', 'Assessments', '✓'],
    ['/profile', 'My profile', '⚙']
  ],
  pharmacist: [
    ['/', 'Overview', '◈'],
    ['/pharmacy', 'Pharmacy', '✚'],
    ['/assessments', 'Assessments', '✓'],
    ['/profile', 'My profile', '⚙']
  ],
  lab_staff: [
    ['/', 'Overview', '◈'],
    ['/lab', 'Laboratory', '⚗'],
    ['/assessments', 'Assessments', '✓'],
    ['/profile', 'My profile', '⚙']
  ]
};

function initials(name = '') {
  return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export default function AppLayout() {
  const { user, signOut, setNotice } = useAuth();
  const { notifications, setNotifications, unreadCount, setUnreadCount, refreshNotifications } = useSocket();
  const [open, setOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const navigate = useNavigate();

  async function toggleNotifications() {
    if (!showNotifications) await refreshNotifications();
    setShowNotifications(!showNotifications);
  }

  async function readNotification(notification) {
    if (!notification.read) {
      try {
        await api.patch(`/notifications/${notification._id}/read`);
        setNotifications(items => items.map(item => item._id === notification._id ? { ...item, read: true } : item));
        setUnreadCount(count => Math.max(0, count - 1));
      } catch (error) {
        setNotice({ message: getErrorMessage(error), type: 'error' });
      }
    }
  }

  async function readAll() {
    try {
      await api.patch('/notifications/read-all');
      setNotifications(items => items.map(item => ({ ...item, read: true })));
      setUnreadCount(0);
    } catch (error) {
      setNotice({ message: getErrorMessage(error), type: 'error' });
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-ink px-4 py-5 text-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-3 pb-6 pt-1">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal text-lg font-bold">✚</div>
          <div><p className="text-lg font-bold tracking-tight">CareConnect</p><p className="text-[11px] text-slate-400">CARE, CONNECTED</p></div>
          <button onClick={() => setOpen(false)} className="ml-auto text-xl text-slate-400 lg:hidden" aria-label="Close menu">×</button>
        </div>
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</p>
        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          {(links[user.role] || []).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-white/10 text-white shadow-inner' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
              <span className="w-5 text-center text-base">{icon}</span>{label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-teal/20 text-xs font-bold text-teal-300">{initials(user.name)}</div>
            {user.patientId && <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-mono text-teal-200">{user.patientId}</span>}
          </div>
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="mt-0.5 text-xs capitalize text-slate-400">{user.role.replace('_', ' ')} account</p>
          <button onClick={async () => { await signOut(); navigate('/login'); }} className="mt-3 text-xs font-semibold text-slate-300 transition hover:text-white">Sign out <span aria-hidden="true">↗</span></button>
        </div>
      </aside>

      {open && <button aria-label="Close menu overlay" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />}
      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu">☰</button>
            <div><p className="text-sm font-bold text-ink">Good day, {user.name.split(' ')[0]}</p><p className="hidden text-xs text-muted sm:block">Here’s your care overview for today.</p></div>
          </div>
          <div className="relative flex items-center gap-3">
            <button onClick={toggleNotifications} className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Notifications">
              🔔
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {showNotifications && (
              <div className="absolute right-0 top-12 z-30 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-sm font-bold">Notifications</span>
                  {unreadCount > 0 && <button onClick={readAll} className="text-xs font-semibold text-teal-dark hover:underline">Mark all read</button>}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length ? notifications.map(item => (
                    <button key={item._id} onClick={() => readNotification(item)} className={`block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50 ${item.read ? 'opacity-60' : 'bg-teal/5'}`}>
                      <span className="block text-sm font-semibold">{item.title}</span>
                      <span className="mt-1 block text-xs text-slate-500">{item.message}</span>
                    </button>
                  )) : <p className="p-5 text-sm text-slate-500">You’re all caught up.</p>}
                </div>
              </div>
            )}
            <div className="grid h-10 w-10 place-items-center rounded-full bg-blue-soft text-xs font-bold text-blue-700">{initials(user.name)}</div>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-8 sm:py-9"><Outlet /></main>
      </div>
    </div>
  );
}
