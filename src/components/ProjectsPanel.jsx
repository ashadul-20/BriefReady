import { useState } from 'react';
import { EmptyState } from './EmptyState.jsx';

export function ProjectsPanel({
  projects = [],
  activeProjectId = null,
  hasActiveAnalysis = false,
  storageError = null,
  onOpenProject,
  onCreateNewProject,
  onRenameProject,
  onDeleteProject,
  onBackToActiveBrief = null,
}) {
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  function startRename(project) {
    setRenamingId(project.id);
    setRenameDraft(project.title);
    setRenameError(null);
    setConfirmDeleteId(null);
  }

  function handleSaveRename(event, projectId) {
    event.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError('Project title cannot be empty.');
      return;
    }
    const res = onRenameProject(projectId, trimmed);
    if (res && res.ok === false) {
      setRenameError(res.error || 'Unable to rename project.');
      return;
    }
    setRenamingId(null);
    setRenameDraft('');
    setRenameError(null);
  }

  return (
    <section aria-labelledby="projects-panel-heading" className="space-y-5">
      {/* Header Card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-indigo-200/75 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1
              id="projects-panel-heading"
              className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              My Projects
            </h1>
            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              {projects.length} {projects.length === 1 ? 'Project' : 'Projects'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Saved locally in this browser/device. Deleting a local project removes it from this browser only and does not revoke previously shared Client Review links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasActiveAnalysis && onBackToActiveBrief ? (
            <button
              type="button"
              onClick={onBackToActiveBrief}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              &larr; Active Brief
            </button>
          ) : null}

          <button
            type="button"
            onClick={onCreateNewProject}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <span aria-hidden="true">+</span>
            <span>New Project</span>
          </button>
        </div>
      </div>

      {storageError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {storageError}
        </div>
      ) : null}

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-xs">
          <EmptyState
            title="No saved projects yet"
            description="Analyze a client request or conversation thread to create your first saved project brief in this browser."
          />
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={onCreateNewProject}
              className="min-h-[42px] rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              + Create First Project
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const isActive = project.id === activeProjectId;
            const isRenaming = renamingId === project.id;
            const isConfirmingDelete = confirmDeleteId === project.id;
            const counts = project.counts ?? {
              total: 0,
              confirmed: 0,
              unclear: 0,
              missing: 0,
              excluded: 0,
              superseded: 0,
              deferred: 0,
              needsReview: 0,
            };

            return (
              <article
                key={project.id}
                data-testid={`project-card-${project.id}`}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition ${
                  isActive
                    ? 'border-indigo-400 ring-2 ring-indigo-500/15'
                    : 'border-slate-200/85 hover:border-indigo-200'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        project.inputMode === 'conversation'
                          ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {project.inputMode === 'conversation'
                        ? `Conversation (${project.messageCount || 0} msgs)`
                        : 'Single Request'}
                    </span>

                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                        Active
                      </span>
                    ) : null}
                  </div>

                  {isRenaming ? (
                    <form
                      onSubmit={(e) => handleSaveRename(e, project.id)}
                      className="mt-3 space-y-2"
                    >
                      <label htmlFor={`rename-${project.id}`} className="sr-only">
                        Project title
                      </label>
                      <input
                        id={`rename-${project.id}`}
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        maxLength={120}
                        className="w-full rounded-xl border border-indigo-300 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                      {renameError ? (
                        <p className="text-xs text-rose-700">{renameError}</p>
                      ) : null}
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(null);
                            setRenameError(null);
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <h2 className="mt-3 text-base font-bold tracking-tight text-slate-900">
                      {project.title}
                    </h2>
                  )}

                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>
                      Updated {new Date(project.updatedAt).toLocaleDateString()}
                    </span>
                    {project.createdAt ? (
                      <span>
                        Created {new Date(project.createdAt).toLocaleDateString()}
                      </span>
                    ) : null}
                  </div>

                  {/* Real Requirement Counts */}
                  <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2 py-2">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">
                        Total
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {counts.total}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-2 py-2">
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">
                        Conf.
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-emerald-900 tabular-nums">
                        {counts.confirmed}
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-2 py-2">
                      <div className="text-[10px] font-semibold uppercase text-amber-800">
                        Unclear
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-amber-950 tabular-nums">
                        {counts.unclear}
                      </div>
                    </div>
                    <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 px-2 py-2">
                      <div className="text-[10px] font-semibold uppercase text-blue-700">
                        Missing
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-blue-950 tabular-nums">
                        {counts.missing}
                      </div>
                    </div>
                  </div>

                  {counts.excluded > 0 ||
                  counts.superseded > 0 ||
                  counts.deferred > 0 ||
                  counts.needsReview > 0 ? (
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      {[
                        counts.excluded > 0 ? `${counts.excluded} Excluded` : null,
                        counts.superseded > 0 ? `${counts.superseded} Superseded` : null,
                        counts.deferred > 0 ? `${counts.deferred} Deferred` : null,
                        counts.needsReview > 0 ? `${counts.needsReview} Needs Review` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}
                </div>

                {/* Card Actions */}
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  {isConfirmingDelete ? (
                    <div
                      role="alertdialog"
                      aria-label={`Confirm deleting ${project.title}`}
                      className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-950"
                    >
                      <p className="font-medium">
                        Delete &ldquo;{project.title}&rdquo; from this browser? Previously shared Client Review links in Netlify Blobs will not be deleted.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(project.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="min-h-[38px] flex-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        Open Project
                      </button>
                      <button
                        type="button"
                        onClick={() => startRename(project)}
                        className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(project.id);
                          setRenamingId(null);
                        }}
                        className="min-h-[38px] rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
