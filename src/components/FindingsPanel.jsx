import { useState } from 'react';
import { EvidenceViewer } from './EvidenceViewer.jsx';
import { RequirementCard } from './RequirementCard.jsx';

const FINDING_GROUPS = [
  {
    key: 'confirmed',
    title: 'Confirmed Requirements',
    description: 'Explicitly requested by the client and verified against original evidence.',
    badgeVariant: 'confirmed',
    emptyText: 'No confirmed requirements extracted yet.',
  },
  {
    key: 'unclear',
    title: 'Unclear Requirements',
    description: 'Conditional, uncertain, or subjective wording needing client clarification.',
    badgeVariant: 'unclear',
    emptyText: 'No unclear requirements flagged.',
  },
  {
    key: 'missing',
    title: 'Missing Requirements',
    description: 'Context-relevant project details that were not mentioned in the request.',
    badgeVariant: 'missing',
    emptyText: 'No missing requirements detected for this project type.',
  },
  {
    key: 'needsReview',
    title: 'Needs Human Review',
    description: 'Contradictory statements or phrases that cannot be safely interpreted automatically.',
    badgeVariant: 'needs_review',
    emptyText: 'No items requiring manual review.',
  },
  {
    key: 'rejected',
    title: 'Explicitly Rejected Requirements',
    description: 'Features the client explicitly excluded from implementation scope.',
    badgeVariant: 'excluded',
    emptyText: 'No explicitly rejected requirements.',
  },
];

export function FindingsPanel({ groupedFindings, rawRequest }) {
  const [selectedFinding, setSelectedFinding] = useState(null);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        {FINDING_GROUPS.map((group) => {
          const items = groupedFindings?.[group.key] ?? [];
          return (
            <section
              key={group.key}
              aria-labelledby={`group-${group.key}-heading`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3
                    id={`group-${group.key}-heading`}
                    className="text-sm font-semibold text-slate-900"
                  >
                    {group.title}
                  </h3>
                  <p className="text-xs text-slate-500">{group.description}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-3 text-xs text-slate-500">
                  {group.emptyText}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {items.map((item) => (
                    <RequirementCard
                      key={item.id}
                      finding={item}
                      badgeVariant={group.badgeVariant}
                      isSelected={selectedFinding?.id === item.id}
                      onSelectEvidence={setSelectedFinding}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="lg:col-span-5">
        <EvidenceViewer
          rawRequest={rawRequest}
          selectedFinding={selectedFinding}
          onClearSelection={() => setSelectedFinding(null)}
        />
      </div>
    </div>
  );
}
