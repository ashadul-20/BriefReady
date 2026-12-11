import { useEffect, useMemo, useState } from 'react';
import { AnalysisSummary } from './components/AnalysisSummary.jsx';
import { BriefEditor } from './components/BriefEditor.jsx';
import { ClarificationQuestionsWidget } from './components/ClarificationQuestionsWidget.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { ErrorState } from './components/ErrorState.jsx';
import { FindingsPanel } from './components/FindingsPanel.jsx';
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

function loadInitialWorkspace() {
  const stored = readStoredJson(STORAGE_KEYS.WORKSPACE, null);
  if (!isValidStoredWorkspace(stored)) {
    return {
      rawRequest: '',
      analysis: null,
      restoredFromStorage: false,
    };
  }

  return {
    rawRequest: stored.rawRequest,
    analysis: stored.analysis,
    restoredFromStorage: Boolean(stored.rawRequest || stored.analysis),
  };
}

export default function App() {
  const [initialWorkspace] = useState(loadInitialWorkspace);
  const [requestText, setRequestText] = useState(initialWorkspace.rawRequest);
  const [analysis, setAnalysis] = useState(initialWorkspace.analysis);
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

  useEffect(() => {
    if (requestText.length === 0 && analysis === null) {
      removeStoredItem(STORAGE_KEYS.WORKSPACE);
      return;
    }

    writeStoredJson(STORAGE_KEYS.WORKSPACE, {
      version: 1,
      rawRequest: requestText,
      analysis,
      savedAt: new Date().toISOString(),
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

  function handleClearProject() {
    removeStoredItem(STORAGE_KEYS.WORKSPACE);
    removeStoredItem(STORAGE_KEYS.DRAFT_REQUEST);
    removeStoredItem(STORAGE_KEYS.LAST_BRIEF);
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

  return (
    <div className="min-h-screen text-slate-900 lg:flex">
      <Sidebar
        activeNav={activeNav}
        hasAnalysis={Boolean(analysis)}
        restoredFromStorage={restoredFromStorage}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        onSelectNav={handleSelectNav}
      />

      <main className="brief-canvas min-w-0 flex-1">
        <div className="mx-auto max-w-[1320px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {runtimeError ? (
            <ErrorState
              title="Analysis failed"
              message={runtimeError}
              onDismiss={() => setRuntimeError(null)}
            />
          ) : null}

          {!analysis && !isAnalysing ? (
            <div className="space-y-5">
              <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-[11px] font-semibold text-indigo-700 shadow-xs">
                    Evidence-linked · No silent assumptions
                  </span>
                  <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Convert vague client requests into verified project briefs
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-slate-600">
                    Every requirement stays grounded in exact client quotations, ambiguities become prioritized questions, and manual brief edits never alter verified client agreements.
                  </p>
                </div>
              </header>

              <RequestInputPanel
                value={requestText}
                onChange={handleRequestChange}
                onAnalyse={handleAnalyse}
                onClear={handleClearInput}
                onDismissError={() => setValidationError(null)}
                validationError={validationError}
                isAnalysing={isAnalysing}
              />

              <EmptyState
                title="Ready to analyse your first client request"
                description="Paste a message above or choose an example scenario to view confirmed requirements, clarification questions, Assumption Firewall checks, and an editable brief."
                actionLabel="Load Example Request"
                onAction={() => handleRequestChange(EXAMPLE_REQUESTS[0].text)}
              />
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
        projectTypeLabel={viewModel?.projectTypeLabel ?? ''}
        analysisMeta={viewModel?.analysisMeta ?? null}
        requestLength={requestText.length}
        onClose={handleCloseModal}
        onOpenActiveWorkspace={handleOpenActiveBriefFromModal}
        onNewAnalysis={handleNewAnalysis}
        onClearProject={handleClearProject}
      />
    </div>
  );
}
