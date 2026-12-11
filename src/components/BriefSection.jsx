import { useState } from 'react';
import { StatusBadge } from './StatusBadge.jsx';

function EditableBriefItem({ item, onSaveEdit, onResetEdit }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.text);

  function handleStartEdit() {
    setDraftText(item.text);
    setIsEditing(true);
  }

  function handleSave(event) {
    event.preventDefault();
    if (!draftText.trim()) {
      return;
    }
    onSaveEdit(item.sourceSectionId, item.id, draftText);
    setIsEditing(false);
  }

  function handleCancel() {
    setDraftText(item.text);
    setIsEditing(false);
  }

  return (
    <li
      id={`brief-item-${item.id}`}
      className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 scroll-mt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge variant={item.status} />
          {item.status !== 'superseded' &&
          item.disposition !== 'superseded' &&
          item.status !== 'excluded' &&
          item.disposition !== 'explicitly_rejected' &&
          (item.allowed === false || item.permissionEffect === 'restricted') ? (
            <StatusBadge variant="restricted" />
          ) : null}
          {item.actor ? (
            <StatusBadge variant="neutral" label={`Role: ${item.actor}`} />
          ) : null}
          {item.edited ? <StatusBadge variant="edited" /> : null}
          {item.conflictId ? (
            <StatusBadge variant="needs_review" label={`Conflict: ${item.conflictId}`} />
          ) : null}
        </div>

        {!isEditing ? (
          <div className="flex items-center gap-1.5">
            {item.edited ? (
              <button
                type="button"
                onClick={() => onResetEdit(item.sourceSectionId, item.id)}
                className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-2 sm:py-1"
              >
                Reset
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleStartEdit}
              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-2.5 sm:py-1"
            >
              Edit
            </button>
          </div>
        ) : null}
      </div>

      {isEditing ? (
        <form onSubmit={handleSave} className="mt-2.5 space-y-2">
          <label htmlFor={`edit-${item.id}`} className="sr-only">
            Edit brief item text
          </label>
          <textarea
            id={`edit-${item.id}`}
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
            rows={2}
            className="w-full rounded-md border border-indigo-300 bg-white p-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <p className="text-[11px] text-slate-500">
            Editing wording updates display text only. Original client evidence, classification status, and source links remain unchanged.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!draftText.trim()}
              className="min-h-[44px] rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 sm:min-h-0 sm:px-3 sm:py-1.5"
            >
              Save
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-3 sm:py-1.5"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : item.replacementTargetItemId &&
        item.replacementTargetText &&
        item.text.includes(item.replacementTargetText) ? (
        <p className="mt-2 text-sm font-medium text-slate-900 break-words">
          {item.text.slice(0, item.text.indexOf(item.replacementTargetText))}
          <a
            href={`#brief-item-${item.replacementTargetItemId}`}
            className="font-semibold text-indigo-700 underline decoration-indigo-300 underline-offset-2 transition hover:text-indigo-900"
          >
            {item.replacementTargetText}
          </a>
          {item.text.slice(
            item.text.indexOf(item.replacementTargetText) + item.replacementTargetText.length
          )}
        </p>
      ) : (
        <p className="mt-2 text-sm font-medium text-slate-900 break-words">
          {item.text}
        </p>
      )}

      {item.edited ? (
        <p className="mt-1.5 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Original generated wording: </span>
          {item.generatedText}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {Array.isArray(item.evidenceReferences) && item.evidenceReferences.length > 1 ? (
          <span className="font-mono text-[11px] text-slate-700">
            Evidence:{' '}
            {item.evidenceReferences.map((ref, idx) => (
              <span key={`${ref.start}-${ref.end}`}>
                {idx > 0 ? ' · ' : ''}
                &ldquo;{ref.evidence}&rdquo;
              </span>
            ))}
          </span>
        ) : item.evidence ? (
          <span className="font-mono text-[11px] text-slate-700">
            Evidence: &ldquo;{item.evidence}&rdquo;
          </span>
        ) : (
          <span className="italic text-slate-500">No client evidence (unresolved item)</span>
        )}
        <span className="text-[11px] text-slate-400">
          Sources: {item.sourceFindingIds.join(', ')}
        </span>
      </div>
    </li>
  );
}

export function BriefSection({ section, onSaveEdit, onResetEdit }) {
  return (
    <section
      aria-labelledby={`brief-section-${section.id}`}
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4
          id={`brief-section-${section.id}`}
          className="text-sm font-semibold text-slate-900"
        >
          {section.title}
        </h4>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
          {section.items.length}
        </span>
      </div>

      {section.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs text-slate-500">
          {section.placeholder || 'To be confirmed.'}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {section.items.map((item) => (
            <EditableBriefItem
              key={item.id}
              item={item}
              onSaveEdit={onSaveEdit}
              onResetEdit={onResetEdit}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
