import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DISTRIBUTION_CATEGORIES } from '../utils/chartDistribution.js';
import {
  STATUS_FILTER_OPTIONS,
  filterGroupedFindings,
} from '../utils/requirementFilter.js';
import { EvidenceViewer } from './EvidenceViewer.jsx';
import { RequirementCard } from './RequirementCard.jsx';
import { ArrowRightIcon, ChevronIcon, StatusCategoryIcon } from './StatusIcons.jsx';

const PRIMARY_SECTIONS = DISTRIBUTION_CATEGORIES.map((cat) => ({
  key: cat.key,
  groupKey: cat.findingGroupKey,
  title: cat.accordionTitle,
  description: cat.accordionDescription,
  badgeVariant: cat.key,
  iconBgClass: cat.iconBgClass,
  expandedHeaderClass: cat.expandedHeaderClass,
  countPillClass: cat.countPillClass,
  emptyText:
    cat.key === 'confirmed'
      ? 'No confirmed requirements extracted yet.'
      : cat.key === 'unclear'
        ? 'No unclear requirements flagged.'
        : cat.key === 'missing'
          ? 'No missing requirements detected for this project type.'
          : cat.key === 'excluded'
            ? 'No explicitly excluded items.'
            : 'No superseded historical decisions.',
}));

const SECONDARY_SECTIONS = [
  {
    key: 'needsReview',
    groupKey: 'needsReview',
    title: 'Needs Human Review',
    description: 'Contradictory statements or ambiguous text requiring human verification.',
    badgeVariant: 'needs_review',
    iconBgClass: 'bg-rose-600 text-white',
    expandedHeaderClass: 'bg-rose-50/75',
    countPillClass: 'bg-rose-100 text-rose-800',
    emptyText: 'No items requiring manual review.',
  },
  {
    key: 'deferred',
    groupKey: 'deferred',
    title: 'Deferred / Future-Phase Requirements',
    description: 'Planned for a later release and excluded from current scope.',
    badgeVariant: 'deferred',
    iconBgClass: 'bg-cyan-600 text-white',
    expandedHeaderClass: 'bg-cyan-50/75',
    countPillClass: 'bg-cyan-100 text-cyan-800',
    emptyText: 'No deferred future-phase requirements.',
  },
];

function getDefaultExpandedKeys(groupedFindings) {
  const unclearCount = (groupedFindings?.unclear ?? []).length;
  if (unclearCount > 0) {
    return new Set(['unclear']);
  }
  for (const sec of [...PRIMARY_SECTIONS, ...SECONDARY_SECTIONS]) {
    if ((groupedFindings?.[sec.groupKey] ?? []).length > 0) {
      return new Set([sec.key]);
    }
  }
  return new Set(['confirmed']);
}

export function FindingsPanel({
  groupedFindings,
  questions = [],
  rawRequest,
  conversationMeta = null,
  activeCategoryFilter = null,
  onSelectCategoryFilter = null,
  onClearCategoryFilter = null,
  requestedOpenKey = null,
  onClearRequestedOpenKey = null,
}) {
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState(() =>
    getDefaultExpandedKeys(groupedFindings)
  );
  const drawerCloseBtnRef = useRef(null);
  const lastInvokerRef = useRef(null);

  // Sync accordion expansion when user filters from Donut Chart / Status Cards
  useEffect(() => {
    if (!activeCategoryFilter) return;
    setExpandedKeys(new Set([activeCategoryFilter]));
  }, [activeCategoryFilter]);

  // Expand secondary section when clicked from Summary Signal Strip
  useEffect(() => {
    if (!requestedOpenKey) return;
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      next.add(requestedOpenKey);
      return next;
    });
    onClearRequestedOpenKey?.();
  }, [requestedOpenKey, onClearRequestedOpenKey]);

  // Close drawer cleanly on Escape, lock body scroll, and manage/restore focus
  useEffect(() => {
    if (!selectedFinding) {
      if (lastInvokerRef.current && typeof lastInvokerRef.current.focus === 'function') {
        lastInvokerRef.current.focus();
        lastInvokerRef.current = null;
      }
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      drawerCloseBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setSelectedFinding(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedFinding]);

  function handleSelectEvidenceWithFocus(finding) {
    if (finding && typeof document !== 'undefined') {
      lastInvokerRef.current = document.activeElement;
    }
    setSelectedFinding(finding);
  }

  const {
    filteredGroups,
    totalMatchingCount,
    hasSearch,
    hasStatusFilter,
  } = filterGroupedFindings(groupedFindings, {
    query: searchQuery,
    statusFilter: activeCategoryFilter,
  });

  const secondaryVisible = SECONDARY_SECTIONS.filter(
    (sec) => (groupedFindings?.[sec.groupKey] ?? []).length > 0 || activeCategoryFilter === sec.key
  );

  const allSections = [...PRIMARY_SECTIONS, ...secondaryVisible];
  const displayedSections = activeCategoryFilter
    ? allSections.filter((sec) => sec.key === activeCategoryFilter)
    : allSections;

  const allExpanded =
    displayedSections.length > 0 &&
    displayedSections.every((sec) => expandedKeys.has(sec.key));

  function toggleAccordion(key) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function handleViewAllToggle() {
    if (activeCategoryFilter && onClearCategoryFilter) {
      onClearCategoryFilter();
      setExpandedKeys(new Set(allSections.map((s) => s.key)));
      return;
    }
    if (allExpanded) {
      setExpandedKeys(new Set());
    } else {
      setExpandedKeys(new Set(allSections.map((s) => s.key)));
    }
  }

  const questionByFindingId = new Map();
  for (const q of questions) {
    for (const id of q.sourceFindingIds ?? []) {
      if (!questionByFindingId.has(id)) {
        questionByFindingId.set(id, q);
      }
    }
  }

  const activeFilterMeta = activeCategoryFilter
    ? allSections.find((s) => s.key === activeCategoryFilter)
    : null;

  return (
    <>
      <section
        aria-labelledby="requirements-overview-heading"
        className="rounded-2xl border border-slate-200/80 bg-white shadow-xs"
      >
        {/* Overview Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M6 6h9M6 10h9M6 14h6M3.5 6h.5M3.5 10h.5M3.5 14h.5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <h2
              id="requirements-overview-heading"
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              Requirements Overview
            </h2>
            {activeFilterMeta ? (
              <button
                type="button"
                onClick={onClearCategoryFilter}
                className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <span>Filtered: {activeFilterMeta.title}</span>
                <span aria-hidden="true">&times;</span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleViewAllToggle}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <span>{allExpanded && !activeCategoryFilter ? 'Collapse All' : 'View All'}</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Requirement Search & 7-Verdict Status Filter Bar */}
        <div className="space-y-3 border-b border-slate-100 bg-slate-50/45 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <label htmlFor="requirement-search-input" className="sr-only">
                Search requirements and source evidence
              </label>
              <input
                id="requirement-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requirements, descriptions, or source evidence..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3.5 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  &times;
                </button>
              ) : null}
            </div>

            <span
              role="status"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 tabular-nums"
            >
              {totalMatchingCount} {totalMatchingCount === 1 ? 'result' : 'results'}
            </span>
          </div>

          <div
            role="group"
            aria-label="Filter requirements by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const isSelected =
                opt.key === 'all'
                  ? !activeCategoryFilter
                  : activeCategoryFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (opt.key === 'all') {
                      onClearCategoryFilter?.();
                    } else if (onSelectCategoryFilter) {
                      onSelectCategoryFilter(
                        activeCategoryFilter === opt.key ? null : opt.key
                      );
                    }
                  }}
                  className={`min-h-[30px] rounded-full border px-2.5 py-1 text-[11px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-700'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Expandable Accordion Categories */}
        {totalMatchingCount === 0 && (hasSearch || hasStatusFilter) ? (
          <div className="p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No matching requirements found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try a different search keyword or clear your active status filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onClearCategoryFilter?.();
              }}
              className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Clear search &amp; filters
            </button>
          </div>
        ) : (
        <div className="divide-y divide-slate-100">
          {displayedSections.map((section) => {
            const items = filteredGroups?.[section.groupKey] ?? [];
            const isExpanded = hasSearch ? items.length > 0 : expandedKeys.has(section.key);
            const panelId = `overview-panel-${section.key}`;
            const headerId = `overview-trigger-${section.key}`;

            return (
              <div key={section.key} id={`section-${section.key}`}>
                <button
                  id={headerId}
                  type="button"
                  onClick={() => toggleAccordion(section.key)}
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 ${
                    isExpanded
                      ? section.expandedHeaderClass
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-xs ${section.iconBgClass}`}
                    >
                      <StatusCategoryIcon categoryKey={section.key} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900">
                        {section.title}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {section.description}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${section.countPillClass}`}
                    >
                      {items.length}
                    </span>
                    <ChevronIcon expanded={isExpanded} className="h-4 w-4 text-slate-400" />
                  </div>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={headerId}
                  className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                    isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    {isExpanded ? (
                      <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5 sm:py-4">
                        {items.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                            {section.emptyText}
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {items.map((item, idx) => (
                              <RequirementCard
                                key={item.id}
                                index={idx}
                                finding={item}
                                badgeVariant={section.badgeVariant}
                                relatedQuestion={questionByFindingId.get(item.id) ?? null}
                                selectedEvidence={selectedFinding}
                                onSelectEvidence={handleSelectEvidenceWithFocus}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Real Source Evidence Slide-Over Drawer (portaled to document.body above mobile navbar) */}
      {selectedFinding && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[60] flex justify-end"
              role="dialog"
              aria-modal="true"
              aria-label="Original Client Evidence Inspection"
            >
              <button
                type="button"
                aria-label="Close evidence drawer"
                onClick={() => setSelectedFinding(null)}
                className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
              />
              <div className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-slate-200 bg-[#F4F5FB] p-4 shadow-2xl sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                    Source Evidence Traceability
                  </span>
                  <button
                    ref={drawerCloseBtnRef}
                    type="button"
                    onClick={() => setSelectedFinding(null)}
                    className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
                  >
                    Close &times;
                  </button>
                </div>

                <div className="mb-3 rounded-xl border border-indigo-200/80 bg-white p-3.5 shadow-xs">
                  <p className="text-xs font-semibold text-slate-900">
                    {selectedFinding.value || selectedFinding.field}
                  </p>
                  {selectedFinding.reason ? (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {selectedFinding.reason}
                    </p>
                  ) : null}
                </div>

                <EvidenceViewer
                  rawRequest={rawRequest}
                  selectedFinding={selectedFinding}
                  conversationMeta={conversationMeta}
                  onClearSelection={() => setSelectedFinding(null)}
                />
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
