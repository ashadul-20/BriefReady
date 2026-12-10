const VARIANT_STYLES = {
  confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  unclear: 'border-amber-200 bg-amber-50 text-amber-800',
  missing: 'border-orange-200 bg-orange-50 text-orange-800',
  needs_review: 'border-rose-200 bg-rose-50 text-rose-800',
  excluded: 'border-slate-300 bg-slate-100 text-slate-700',
  explicitly_rejected: 'border-slate-300 bg-slate-100 text-slate-700',
  high: 'border-rose-200 bg-rose-50 text-rose-800',
  medium: 'border-amber-200 bg-amber-50 text-amber-800',
  low: 'border-slate-200 bg-slate-100 text-slate-700',
  edited: 'border-sky-200 bg-sky-50 text-sky-800',
  neutral: 'border-slate-200 bg-slate-50 text-slate-700',
};

const VARIANT_LABELS = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
  needs_review: 'Needs Review',
  excluded: 'Excluded',
  explicitly_rejected: 'Explicitly Rejected',
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
  edited: 'Edited by you',
};

export function StatusBadge({ variant = 'neutral', label = null }) {
  const style = VARIANT_STYLES[variant] ?? VARIANT_STYLES.neutral;
  const text = label ?? VARIANT_LABELS[variant] ?? variant;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {text}
    </span>
  );
}
