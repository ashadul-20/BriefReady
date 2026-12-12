import { useEffect, useMemo, useState } from 'react';
import { AnalysisSummary } from './components/AnalysisSummary.jsx';
import { BottomWorkflowStrip } from './components/BottomWorkflowStrip.jsx';
import { BriefEditor } from './components/BriefEditor.jsx';
import { ClarificationQuestionsWidget } from './components/ClarificationQuestionsWidget.jsx';
import { ErrorState } from './components/ErrorState.jsx';
import { FindingsPanel } from './components/FindingsPanel.jsx';
import { InputHeroVisual } from './components/InputHeroVisual.jsx';
import { InputRightPanel } from './components/InputRightPanel.jsx';
import { LoadingState } from './components/LoadingState.jsx';
import { QuestionsPanel } from './components/QuestionsPanel.jsx';
import { RequestInputPanel } from './components/RequestInputPanel.jsx';
import { RequirementsDonutChart } from './components/RequirementsDonutChart.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { ViewBriefCtaCard } from './components/ViewBriefCtaCard.jsx';
import { WorkspaceModal } from './components/WorkspaceModal.jsx';
import { analyzeClientRequest } from './utils/analyzeClient.js';
import {
  EXAMPLE_REQUESTS,
  buildDashboardViewModel,
  editBriefItem,
  isValidStoredWorkspace,
  resetBriefItem,
  validateRequestInput,
} from './utils/briefAdapter.js';
import { copyToClipboard } from './utils/clipboard.js';
import {
  STORAGE_KEYS,
  readStoredJson,
  removeStoredItem,
  writeStoredJson,
} from './utils/storage.js';

const SESSION_ACTIVE_KEY = 'briefready.activeSessionWorkspace';

function isSessionWorkspaceActive() {
  try {
    return typeof window !== 'undefined' && window.sessionStorage?.getItem(SESSION_ACTIVE_KEY) === 'active';
  } catch {
    return false;
  }
}

function setSessionWorkspaceActive(active) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (active) {
      window.sessionStorage.setItem(SESSION_ACTIVE_KEY, 'active');
    } else {
      window.sessionStorage.removeItem(SESSION_ACTIVE_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions cleanly.
  }
}

function loadInitialWorkspace() {
  const stored = readStoredJson(STORAGE_KEYS.WORKSPACE, null);
  const validStored = isValidStoredWorkspace(stored) && stored.analysis
    ? {
        rawRequest: stored.rawRequest,
        analysis: stored.analysis,
        savedAt: stored.savedAt ?? null,
      }
    : null;

  if (validStored && isSessionWorkspaceActive()) {
    return {
      rawRequest: validStored.rawRequest,
      analysis: validStored.analysis,
      savedWorkspace: validStored,
      restoredFromStorage: true,
    };
  }

  return {
    rawRequest: '',
    analysis: null,
    savedWorkspace: validStored,
    restoredFromStorage: false,
  };
}

export default function App() {
  const [initialWorkspace] = useState(loadInitialWorkspace);
  const [requestText, setRequestText] = useState(initialWorkspace.rawRequest);
  const [analysis, setAnalysis] = useState(initialWorkspace.analysis);
  const [savedWorkspace, setSavedWorkspace] = useState(initialWorkspace.savedWorkspace);
  const [restoredFromStorage, setRestoredFromStorage] = useState(
    initialWorkspace.restoredFromStorage
  );
  const [validationError, setValidationError] = useState(null);
  const [runtimeError, setRuntimeError] = useState(null);
  const [isAnalysing, setIsAnalysing] = useState(false);

  const [activeTab, setActiveTab] = useState('findings');
  const [activeNav, setActiveNav] = useState('home');
  const [modalPanel, setModalPanel] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isEditingRequest, setIsEditingRequest] = useState(false);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState(null);
  const [requestedOpenKey, setRequestedOpenKey] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(null);

  const viewModel = useMemo(() => buildDashboardViewModel(analysis), [analysis]);
  const savedViewModel = useMemo(
    () => buildDashboardViewModel(savedWorkspace?.analysis ?? null),
    [savedWorkspace]
  );

  useEffect(() => {
    if (analysis === null) {
      return;
    }

    const payload = {
      version: 1,
      rawRequest: requestText,
      analysis,
      savedAt: new Date().toISOString(),
    };
    writeStoredJson(STORAGE_KEYS.WORKSPACE, payload);
    setSavedWorkspace({
      rawRequest: payload.rawRequest,
      analysis: payload.analysis,
      savedAt: payload.savedAt,
    });
  }, [requestText, analysis]);

  useEffect(() => {
    if (!copyFeedback) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setCopyFeedback(null);
    }, 3200);
    return () => clearTimeout(timer);
  }, [copyFeedback]);

  function handleRequestChange(nextValue) {
    setRequestText(nextValue);
    if (validationError) {
      setValidationError(null);
    }
    if (runtimeError) {
      setRuntimeError(null);
    }
  }

  async function handleAnalyse() {
    const check = validateRequestInput(requestText);
    if (!check.valid) {
      setValidationError(check.error);
      return;
    }

    setValidationError(null);
    setRuntimeError(null);
    setCopyFeedback(null);
    setIsAnalysing(true);

    try {
      const result = await analyzeClientRequest(requestText);
      setSessionWorkspaceActive(true);
      setAnalysis(result);
      setRestoredFromStorage(false);
      setIsEditingRequest(false);
      setActiveCategoryFilter(null);
      setRequestedOpenKey(null);
      setActiveTab('findings');
      setActiveNav('home');
    } catch (error) {
      setRuntimeError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while analysing the client request.'
      );
    } finally {
      setIsAnalysing(false);
    }
  }

  function handleClearInput() {
    setRequestText('');
    setValidationError(null);
    setRuntimeError(null);
    setCopyFeedback(null);
  }

  function handleNewAnalysis() {
    setSessionWorkspaceActive(false);
    setRequestText('');
    setAnalysis(null);
    setRestoredFromStorage(false);
    setValidationError(null);
    setRuntimeError(null);
    setIsEditingRequest(false);
    setActiveCategoryFilter(null);
    setRequestedOpenKey(null);
    setCopyFeedback(null);
    setActiveTab('findings');
    setActiveNav('home');
  }

  function handleResumeSavedWorkspace() {
    if (!savedWorkspace?.analysis) {
      return;
    }
    setSessionWorkspaceActive(true);
    setRequestText(savedWorkspace.rawRequest);
    setAnalysis(savedWorkspace.analysis);
    setRestoredFromStorage(true);
    setValidationError(null);
    setRuntimeError(null);
    setIsEditingRequest(false);
    setActiveCategoryFilter(null);
    setRequestedOpenKey(null);
    setCopyFeedback(null);
    setActiveTab('findings');
    setActiveNav('home');
  }

  function handleClearProject() {
    setSessionWorkspaceActive(false);
    removeStoredItem(STORAGE_KEYS.WORKSPACE);
    removeStoredItem(STORAGE_KEYS.DRAFT_REQUEST);
    removeStoredItem(STORAGE_KEYS.LAST_BRIEF);
    setSavedWorkspace(null);
    setRequestText('');
    setAnalysis(null);
    setRestoredFromStorage(false);
    setValidationError(null);
    setRuntimeError(null);
    setIsEditingRequest(false);
    setActiveCategoryFilter(null);
    setRequestedOpenKey(null);
    setCopyFeedback(null);
    setActiveTab('findings');
    setActiveNav('home');
  }

  function handleEditBriefItem(sectionId, itemId, nextText) {
    setAnalysis((prev) => {
      if (!prev?.generatedBrief) {
        return prev;
      }
      return {
        ...prev,
        generatedBrief: editBriefItem(prev.generatedBrief, sectionId, itemId, nextText),
      };
    });
  }

  function handleResetBriefItem(sectionId, itemId) {
    setAnalysis((prev) => {
      if (!prev?.generatedBrief) {
        return prev;
      }
      return {
        ...prev,
        generatedBrief: resetBriefItem(prev.generatedBrief, sectionId, itemId),
      };
    });
  }

  async function handleCopy(target, text) {
    const result = await copyToClipboard(text);
    setCopyFeedback({
      target,
      ok: result.ok,
      message: result.ok ? 'Copied to clipboard' : result.error,
    });
  }

  function handleSelectNav(navId) {
    setActiveNav(navId);
    if (navId === 'home') {
      setModalPanel(null);
    } else {
      setModalPanel(navId);
    }
  }

  function handleCloseModal() {
    setModalPanel(null);
    setActiveNav('home');
  }

  function handleOpenActiveBriefFromModal() {
    setModalPanel(null);
    setActiveNav('home');
    setActiveTab('brief');
  }

  function handleOpenSecondarySection(sectionKey) {
    setActiveCategoryFilter(null);
    setRequestedOpenKey(sectionKey);
    setActiveTab('findings');
  }

  const isOpeningWorkspace = !analysis && !isAnalysing;

  return (
    <div className="min-h-screen text-slate-900 lg:flex">
      <Sidebar
        activeNav={activeNav}
        hasAnalysis={Boolean(analysis || savedWorkspace?.analysis)}
        restoredFromStorage={restoredFromStorage}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        onSelectNav={handleSelectNav}
      />

      <main
        className={`brief-canvas min-w-0 flex-1 ${
          isOpeningWorkspace ? 'lg:flex lg:h-[100dvh] lg:flex-col lg:overflow-y-auto' : ''
        }`}
      >
        <div
          className={`mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8 ${
            isOpeningWorkspace
              ? 'flex flex-1 flex-col gap-4 py-4 sm:py-5 lg:min-h-0 lg:py-5'
              : 'space-y-5 py-6 lg:py-7'
          }`}
        >
          {runtimeError ? (
            <ErrorState
              title="Analysis failed"
              message={runtimeError}
              onDismiss={() => setRuntimeError(null)}
            />
          ) : null}

          {isOpeningWorkspace ? (
            <div className="flex flex-1 flex-col gap-3 lg:min-h-0">
              {/* Compact Hero Section */}
              <header className="flex shrink-0 flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 shadow-2xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" aria-hidden="true" />
                      Evidence-linked project intelligence
                    </span>
                    {savedWorkspace?.analysis ? (
                      <button
                        type="button"
                        onClick={handleResumeSavedWorkspace}
                        className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <span>Resume Previous Workspace</span>
                        {savedViewModel?.projectTypeLabel ? (
                          <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                            {savedViewModel.projectTypeLabel}
                          </span>
                        ) : null}
                      </button>
                    ) : null}
                  </div>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem] sm:leading-tight">
                    Turn client conversations into{' '}
                    <span className="bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 bg-clip-text text-transparent">
                      project clarity.
                    </span>
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                    Understand what is agreed, uncover what is missing, and build a brief backed by the client&apos;s actual words.
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-700">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-0.5 shadow-2xs">
                      <span className="text-emerald-600">&#10003;</span>
                      Evidence-backed requirements
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-0.5 shadow-2xs">
                      <span className="text-indigo-600">&#10003;</span>
                      Assumption Firewall
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-0.5 shadow-2xs">
                      <span className="text-violet-600">&#10003;</span>
                      Editable project brief
                    </span>
                  </div>
                </div>

                <InputHeroVisual />
              </header>

              {/* Main Panels: 66–68% Left Composer / 32–34% Right Legend + Output Preview */}
              <div className="grid flex-1 grid-cols-1 gap-3.5 lg:min-h-0 lg:grid-cols-12 lg:gap-4">
                <div className="min-w-0 lg:col-span-8 lg:min-h-0">
                  <RequestInputPanel
                    fillHeight
                    value={requestText}
                    onChange={handleRequestChange}
                    onAnalyse={handleAnalyse}
                    onClear={handleClearInput}
                    onDismissError={() => setValidationError(null)}
                    validationError={validationError}
                    isAnalysing={isAnalysing}
                  />
                </div>

                <div className="min-w-0 lg:col-span-4 lg:min-h-0">
                  <InputRightPanel />
                </div>
              </div>

              {/* Bottom Workflow Strip */}
              <BottomWorkflowStrip />
            </div>
          ) : null}

          {isAnalysing ? (
            <LoadingState message="Analysing client request and verifying evidence…" />
          ) : null}

          {analysis && !isAnalysing && viewModel ? (
            <div className="space-y-5">
              <AnalysisSummary
                viewModel={viewModel}
                activeCategoryFilter={activeCategoryFilter}
                onSelectCategoryFilter={(key) => {
                  setActiveCategoryFilter(key);
                  setActiveTab('findings');
                }}
                onOpenSectionKey={handleOpenSecondarySection}
                onEditRequest={() => setIsEditingRequest((prev) => !prev)}
                onNewAnalysis={handleNewAnalysis}
              />

              {isEditingRequest ? (
                <RequestInputPanel
                  compact
                  value={requestText}
                  onChange={handleRequestChange}
                  onAnalyse={handleAnalyse}
                  onClear={handleClearInput}
                  onDismissError={() => setValidationError(null)}
                  validationError={validationError}
                  isAnalysing={isAnalysing}
                />
              ) : null}

              {/* Workspace Sub-Navigation + Clear Project */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                <div
                  role="tablist"
                  aria-label="Analysis workspace views"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'findings'}
                    onClick={() => setActiveTab('findings')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 ${
                      activeTab === 'findings'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Overview Dashboard
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'questions'}
                    onClick={() => setActiveTab('questions')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 ${
                      activeTab === 'questions'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Prioritised Questions ({analysis.questions.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'brief'}
                    onClick={() => setActiveTab('brief')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 ${
                      activeTab === 'brief'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Editable Project Brief
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleClearProject}
                  className="min-h-[40px] rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500 sm:min-h-0"
                >
                  Clear Project
                </button>
              </div>

              {activeTab === 'findings' ? (
                <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                  <div className="min-w-0 xl:col-span-7">
                    <FindingsPanel
                      groupedFindings={viewModel.groupedFindings}
                      questions={analysis.questions}
                      rawRequest={analysis.rawRequest}
                      activeCategoryFilter={activeCategoryFilter}
                      onClearCategoryFilter={() => setActiveCategoryFilter(null)}
                      requestedOpenKey={requestedOpenKey}
                      onClearRequestedOpenKey={() => setRequestedOpenKey(null)}
                    />
                  </div>

                  <div className="min-w-0 space-y-5 xl:col-span-5">
                    <RequirementsDonutChart
                      counts={viewModel.counts}
                      activeCategoryFilter={activeCategoryFilter}
                      onSelectCategory={setActiveCategoryFilter}
                    />
                    <ClarificationQuestionsWidget
                      questions={analysis.questions}
                      onViewAll={() => setActiveTab('questions')}
                      onSelectQuestion={() => setActiveTab('questions')}
                    />
                    <ViewBriefCtaCard onOpenBrief={() => setActiveTab('brief')} />
                  </div>
                </div>
              ) : null}

              {activeTab === 'questions' ? (
                <QuestionsPanel
                  questions={analysis.questions}
                  onCopy={handleCopy}
                  copyFeedback={copyFeedback}
                  onBackToDashboard={() => setActiveTab('findings')}
                />
              ) : null}

              {activeTab === 'brief' ? (
                <BriefEditor
                  brief={analysis.generatedBrief}
                  questions={analysis.questions}
                  rawRequest={analysis.rawRequest}
                  onEditItem={handleEditBriefItem}
                  onResetItem={handleResetBriefItem}
                  onCopy={handleCopy}
                  copyFeedback={copyFeedback}
                  onBackToDashboard={() => setActiveTab('findings')}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </main>

      <WorkspaceModal
        panelId={modalPanel}
        hasAnalysis={Boolean(analysis)}
        hasSavedWorkspace={Boolean(savedWorkspace?.analysis)}
        projectTypeLabel={viewModel?.projectTypeLabel ?? savedViewModel?.projectTypeLabel ?? ''}
        analysisMeta={viewModel?.analysisMeta ?? savedViewModel?.analysisMeta ?? null}
        requestLength={analysis ? requestText.length : savedWorkspace?.rawRequest?.length ?? 0}
        onClose={handleCloseModal}
        onOpenActiveWorkspace={handleOpenActiveBriefFromModal}
        onResumeSavedWorkspace={handleResumeSavedWorkspace}
        onNewAnalysis={handleNewAnalysis}
        onClearProject={handleClearProject}
      />
    </div>
  );
}
