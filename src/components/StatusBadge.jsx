const VARIANT_STYLES = {
  confirmed: 'border-emerald-200/90 bg-emerald-50 text-emerald-700',
  unclear: 'border-amber-200/90 bg-amber-50 text-amber-800',
  missing: 'border-blue-200/90 bg-blue-50 text-blue-700',
  needs_review: 'border-rose-200/90 bg-rose-50 text-rose-700',
  excluded: 'border-rose-200/90 bg-rose-50 text-rose-700',
  explicitly_rejected: 'border-rose-200/90 bg-rose-50 text-rose-700',
  superseded: 'border-violet-200/90 bg-violet-50 text-violet-700',
  deferred: 'border-cyan-200/90 bg-cyan-50 text-cyan-700',
  high: 'border-rose-200/90 bg-rose-50 text-rose-700',
  medium: 'border-amber-200/90 bg-amber-50 text-amber-800',
  low: 'border-slate-200 bg-slate-100 text-slate-600',
  edited: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  restricted: 'border-rose-300 bg-rose-50 text-rose-700',
  ai: 'border-emerald-200/80 bg-white text-slate-700 shadow-xs',
  fallback: 'border-amber-300 bg-amber-50 text-amber-900 shadow-xs',
  neutral: 'border-slate-200 bg-slate-50 text-slate-700',
};

const VARIANT_LABELS = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
  needs_review: 'Needs Review',
  excluded: 'Excluded',
  explicitly_rejected: 'Excluded',
  superseded: 'Superseded',
  deferred: 'Deferred / Future',
  high: 'High Impact',
  medium: 'Medium Impact',
  low: 'Low Impact',
  edited: 'Edited by you',
  restricted: 'Restricted (Not Allowed)',
  ai: 'AI-Assisted (Gemini + Firewall)',
  fallback: 'Local Deterministic Fallback',
};

export function StatusBadge({ variant = 'neutral', label = null }) {
  const style = VARIANT_STYLES[variant] ?? VARIANT_STYLES.neutral;
  const text = label ?? VARIANT_LABELS[variant] ?? variant;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${style}`}
    >
      {text}
    </span>
  );
}
