export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="w-48 h-7 bg-slate-200 rounded" />
      <div className="kpi-grid">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-28 panel bg-slate-100" />
        ))}
      </div>
      <div className="h-72 panel bg-slate-100" />
    </div>
  );
}
