const styles = {
  teal: 'bg-teal/10 text-teal-dark',
  blue: 'bg-blue-50 text-blue-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700'
};

export default function StatCard({ label, value, note, icon, tone = 'teal' }) {
  return (
    <div className="card group transition hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div><p className="text-sm font-medium text-muted">{label}</p><p className="mt-3 text-3xl font-bold tracking-tight text-ink">{value}</p></div>
        <div className={`grid h-11 w-11 place-items-center rounded-2xl text-lg ${styles[tone]}`}>{icon}</div>
      </div>
      {note && <p className="mt-4 text-xs text-slate-400">{note}</p>}
    </div>
  );
}
