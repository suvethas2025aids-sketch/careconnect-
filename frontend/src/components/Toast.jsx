import { useEffect } from 'react';

export default function Toast({ notice, onClose }) {
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(onClose, 3600);
    return () => clearTimeout(timer);
  }, [notice, onClose]);
  if (!notice) return null;
  const isError = notice.type === 'error';
  return (
    <div role="status" className={`fixed right-4 top-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border p-4 shadow-xl ${isError ? 'border-rose-100 bg-white text-rose-700' : 'border-teal/15 bg-white text-ink'}`}>
      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${isError ? 'bg-rose-50' : 'bg-teal/10 text-teal-dark'}`}>{isError ? '!' : '✓'}</span>
      <div className="flex-1 text-sm font-medium">{notice.message}</div>
      <button onClick={onClose} aria-label="Dismiss notification" className="text-slate-400 hover:text-slate-700">×</button>
    </div>
  );
}
