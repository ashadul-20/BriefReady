import { useEffect, useMemo, useRef, useState } from 'react';
import './styles/inputWorkspace.css';
import { AnalysisSummary } from './components/AnalysisSummary.jsx';
import { BriefEditor } from './components/BriefEditor.jsx';
import { ClarificationQuestionsWidget } from './components/ClarificationQuestionsWidget.jsx';
import { ClientReviewPage } from './components/ClientReviewPage.jsx';
import { DeveloperFeedbackPanel } from './components/DeveloperFeedbackPanel.jsx';
import { ErrorState } from './components/ErrorState.jsx';
import { FindingsPanel } from './components/FindingsPanel.jsx';
import { LoadingState } from './components/LoadingState.jsx';
import { ProjectsPanel } from './components/ProjectsPanel.jsx';
import { QuestionsPanel } from './components/QuestionsPanel.jsx';
import { RequestInputPanel } from './components/RequestInputPanel.jsx';
import { RequirementsDonutChart } from './components/RequirementsDonutChart.jsx';
import { ShareReviewModal } from './components/ShareReviewModal.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { ViewBriefCtaCard } from './components/ViewBriefCtaCard.jsx';
import { WorkspaceModal } from './components/WorkspaceModal.jsx';
import { analyzeClientRequest } from './utils/analyzeClient.js';
import {
  COMPLETION_HOLD_MS,
  COMPLETION_HOLD_REDUCED_MOTION_MS,
} from './utils/loadingProgress.js';
import { validateConversationMessages } from './analysis/conversationThread.js';
import {
  EXAMPLE_REQUESTS,
  MAX_REQUEST_LENGTH,
  buildDashboardViewModel,
  editBriefItem,
  getBriefDisplaySections,
  normalizeStoredWorkspace,
  resetBriefItem,
  validateRequestInput,
} from './utils/briefAdapter.js';
import {
  createClientReview,
  loadStoredOwnerReviews,
  parseClientReviewLocation,
  resolveActiveReviewSelection,
  saveStoredOwnerReview,
} from './utils/reviewClient.js';
import {
  deleteProjectFromLibrary,
  loadProjectLibrary,
  loadProjectRecord,
  renameProjectInLibrary,
  saveProjectToLibrary,
  setActiveProjectId as persistActiveProjectId,
} from './utils/projectStore.js';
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
  const library = loadProjectLibrary();
  const activeRecord = library.activeProjectId
    ? loadProjectRecord(library.activeProjectId)
    : null;

  const fallbackLegacy = !activeRecord
    ? normalizeStoredWorkspace(readStoredJson(STORAGE_KEYS.WORKSPACE, null))
    : null;

  const candidate = activeRecord || (fallbackLegacy?.analysis ? fallbackLegacy : null);

  if (candidate && isSessionWorkspaceActive()) {
    return {
      rawRequest: candidate.rawRequest,
      analysis: candidate.analysis,
      inputMode: candidate.inputMode === 'conversation' ? 'conversation' : 'single',
      conversationMessages: Array.isArray(candidate.conversationMessages)
        ? candidate.conversationMessages
        : [],
      activeProjectId: activeRecord ? activeRecord.id : null,
      activeProjectTitle: activeRecord ? activeRecord.title : '',
      projects: library.projects,
      storageError: library.migrationError,
      savedWorkspace: candidate,
      restoredFromStorage: true,
    };
  }

  return {
    rawRequest: '',
    analysis: null,
    inputMode: 'single',
    conversationMessages: [],
    activeProjectId: null,
    activeProjectTitle: '',
    projects: library.projects,
    storageError: library.migrationError,
    savedWorkspace: candidate,
    restoredFromStorage: false,
  };
}

export default function App() {
  const [clientReviewRoute] = useState(() => parseClientReviewLocation());
  const [initialWorkspace] = useState(loadInitialWorkspace);
  const [projects, setProjects] = useState(initialWorkspace.projects);
  const [activeProjectId, setActiveProjectId] = useState(initialWorkspace.activeProjectId);
  const [activeProjectTitle, setActiveProjectTitle] = useState(
    initialWorkspace.activeProjectTitle
  );
  const [storageError, setStorageError] = useState(initialWorkspace.storageError);
  const [requestText, setRequestText] = useState(initialWorkspace.rawRequest);
  const [inputMode, setInputMode] = useState(initialWorkspace.inputMode);
  const [conversationMessages, setConversationMessages] = useState(
    initialWorkspace.conversationMessages
  );
  const [analysis, setAnalysis] = useState(initialWorkspace.analysis);
  const [savedWorkspace, setSavedWorkspace] = useState(initialWorkspace.savedWorkspace);
  const [restoredFromStorage, setRestoredFromStorage] = useState(
    initialWorkspace.restoredFromStorage
  );
  const [validationError, setValidationError] = useState(null);
  const [runtimeError, setRuntimeError] = useState(null);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [analysisRunId, setAnalysisRunId] = useState(0);
  const completionHoldTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (completionHoldTimerRef.current) {
        clearTimeout(completionHoldTimerRef.current);
      }
    };
  }, []);

  const [ownerReviews, setOwnerReviews] = useState(() => loadStoredOwnerReviews());
  const [selectedReviewId, setSelectedReviewId] = useState(
    () => loadStoredOwnerReviews()[0]?.reviewId ?? ''
  );
  const [isCreatingReview, setIsCreatingReview] = useState(false);
  const [activeReviewModal, setActiveReviewModal] = useState(null);
  const isSharingReviewRef = useRef(false);
  const pendingShareIdemRef = useRef(null);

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
      inputMode,
      conversationMessages,
      conversationMeta: analysis.conversationMeta ?? null,
      analysis,
      savedAt: new Date().toISOString(),
    };
    writeStoredJson(STORAGE_KEYS.WORKSPACE, payload);
    setSavedWorkspace({
      rawRequest: payload.rawRequest,
      inputMode: payload.inputMode,
      conversationMessages: payload.conversationMessages,
      conversationMeta: payload.conversationMeta,
      analysis: payload.analysis,
      savedAt: payload.savedAt,
    });

    const saved = saveProjectToLibrary({
      id: activeProjectId,
      title: activeProjectTitle || null,
      rawRequest: requestText,
      inputMode,
      conversationMessages,
      conversationMeta: analysis.conversationMeta ?? null,
      analysis,
    });

    if (!saved.ok) {
      setStorageError(saved.error);
    } else {
      setStorageError(null);
      if (!activeProjectId && saved.project?.id) {
        setActiveProjectId(saved.project.id);
      }
      if (!activeProjectTitle && saved.project?.title) {
        setActiveProjectTitle(saved.project.title);
      }
      if (Array.isArray(saved.projects)) {
        setProjects(saved.projects);
      }
    }
  }, [requestText, inputMode, conversationMessages, analysis, activeProjectId, activeProjectTitle]);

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

  function handleConversationMessagesChange(nextMessages) {
    setConversationMessages(nextMessages);
    if (validationError) {
      setValidationError(null);
    }
    if (runtimeError) {
      setRuntimeError(null);
    }
  }

  function handleInputModeChange(nextMode) {
    setInputMode(nextMode);
    if (validationError) {
      setValidationError(null);
    }
    if (runtimeError) {
      setRuntimeError(null);
    }
  }

  async function handleAnalyse() {
    if (isAnalysing) {
      return;
    }

    let textToAnalyze = requestText;
    let conversationMeta = null;

    if (inputMode === 'conversation') {
      const check = validateConversationMessages(
        conversationMessages,
        MAX_REQUEST_LENGTH
      );
      if (!check.valid) {
        setValidationError(check.error);
        return;
      }
      textToAnalyze = check.canonicalTranscript;
      conversationMeta = {
        inputMode: 'conversation',
        messageSpans: check.messageSpans,
      };
      setRequestText(textToAnalyze);
    } else {
      const check = validateRequestInput(requestText);
      if (!check.valid) {
        setValidationError(check.error);
        return;
      }
    }

    if (completionHoldTimerRef.current) {
      clearTimeout(completionHoldTimerRef.current);
      completionHoldTimerRef.current = null;
    }

    setValidationError(null);
    setRuntimeError(null);
    setCopyFeedback(null);
    setAnalysisComplete(false);
    setAnalysisRunId((prev) => prev + 1);
    setIsAnalysing(true);

    try {
      const result = await analyzeClientRequest(textToAnalyze, {
        conversationMeta,
      });
      setSessionWorkspaceActive(true);
      setAnalysis(result);
      setRestoredFromStorage(false);
      setIsEditingRequest(false);
      setActiveCategoryFilter(null);
      setRequestedOpenKey(null);
      setActiveTab('findings');
      setActiveNav('home');
      setAnalysisComplete(true);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const holdMs = prefersReducedMotion
        ? COMPLETION_HOLD_REDUCED_MOTION_MS
        : COMPLETION_HOLD_MS;

      await new Promise((resolve) => {
        completionHoldTimerRef.current = setTimeout(() => {
          completionHoldTimerRef.current = null;
          resolve();
        }, holdMs);
      });

      setIsAnalysing(false);
      setAnalysisComplete(false);
    } catch (error) {
      setAnalysisComplete(false);
      setRuntimeError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while analysing the client request.'
      );
      setIsAnalysing(false);
    }
  }

  function handleClearInput() {
    if (inputMode === 'conversation') {
      setConversationMessages([]);
    } else {
      setRequestText('');
    }
    setValidationError(null);
    setRuntimeError(null);
    setCopyFeedback(null);
  }

  function handleNewAnalysis() {
    setSessionWorkspaceActive(false);
    setActiveProjectId(null);
    setActiveProjectTitle('');
    setRequestText('');
    setInputMode('single');
    setConversationMessages([]);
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

  function handleOpenProject(projectId) {
    const record = loadProjectRecord(projectId);
    if (!record) {
      setStorageError('Unable to load the selected project from local storage.');
      return;
    }
    persistActiveProjectId(record.id);
    setSessionWorkspaceActive(true);
    setActiveProjectId(record.id);
    setActiveProjectTitle(record.title);
    setSelectedReviewId((prev) =>
      resolveActiveReviewSelection(ownerReviews, {
        activeProjectId: record.id,
        currentSelectedId: prev,
      })
    );
    setRequestText(record.rawRequest);
    setInputMode(record.inputMode === 'conversation' ? 'conversation' : 'single');
    setConversationMessages(
      Array.isArray(record.conversationMessages) ? record.conversationMessages : []
    );
    setAnalysis(record.analysis);
    setRestoredFromStorage(true);
    setStorageError(null);
    setValidationError(null);
    setRuntimeError(null);
    setIsEditingRequest(false);
    setActiveCategoryFilter(null);
    setRequestedOpenKey(null);
    setCopyFeedback(null);
    setActiveTab('findings');
    setActiveNav('home');
  }

  function handleRenameProject(projectId, nextTitle) {
    const res = renameProjectInLibrary(projectId, nextTitle);
    if (!res.ok) {
      setStorageError(res.error);
      return res;
    }
    setStorageError(null);
    if (Array.isArray(res.projects)) {
      setProjects(res.projects);
    }
    if (projectId === activeProjectId && res.project?.title) {
      setActiveProjectTitle(res.project.title);
    }
    return res;
  }

  function handleDeleteProject(projectId) {
    const res = deleteProjectFromLibrary(projectId);
    if (!res.ok) {
      setStorageError(res.error);
      return;
    }
    setStorageError(null);
    setProjects(res.projects);
    if (projectId === activeProjectId) {
      setSessionWorkspaceActive(false);
      setActiveProjectId(null);
      setActiveProjectTitle('');
      setRequestText('');
      setInputMode('single');
      setConversationMessages([]);
      setAnalysis(null);
      setRestoredFromStorage(false);
    }
  }

  function handleResumeSavedWorkspace() {
    if (!savedWorkspace?.analysis) {
      return;
    }
    if (savedWorkspace.id) {
      persistActiveProjectId(savedWorkspace.id);
      setActiveProjectId(savedWorkspace.id);
      setActiveProjectTitle(savedWorkspace.title || '');
      setSelectedReviewId((prev) =>
        resolveActiveReviewSelection(ownerReviews, {
          activeProjectId: savedWorkspace.id,
          currentSelectedId: prev,
        })
      );
    }
    setSessionWorkspaceActive(true);
    setRequestText(savedWorkspace.rawRequest);
    setInputMode(savedWorkspace.inputMode === 'conversation' ? 'conversation' : 'single');
    setConversationMessages(
      Array.isArray(savedWorkspace.conversationMessages)
        ? savedWorkspace.conversationMessages
        : []
    );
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
    if (activeProjectId) {
      const res = deleteProjectFromLibrary(activeProjectId);
      if (res.ok) {
        setProjects(res.projects);
      }
    }
    setSessionWorkspaceActive(false);
    removeStoredItem(STORAGE_KEYS.WORKSPACE);
    removeStoredItem(STORAGE_KEYS.DRAFT_REQUEST);
    removeStoredItem(STORAGE_KEYS.LAST_BRIEF);
    setSavedWorkspace(null);
    setActiveProjectId(null);
    setActiveProjectTitle('');
    setRequestText('');
    setInputMode('single');
    setConversationMessages([]);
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

  async function handleShareForReview() {
    if (isSharingReviewRef.current || isCreatingReview || !analysis?.generatedBrief) {
      return;
    }

    isSharingReviewRef.current = true;
    setRuntimeError(null);
    setIsCreatingReview(true);
    const projectTitle = activeProjectTitle || analysis.generatedBrief.title || 'Project Brief';
    const shareSignature = `${activeProjectId || 'unsaved'}::${projectTitle}::${analysis.generatedAt || ''}`;
    const idempotencyKey =
      pendingShareIdemRef.current?.signature === shareSignature
        ? pendingShareIdemRef.current.key
        : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `share-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    pendingShareIdemRef.current = { signature: shareSignature, key: idempotencyKey };

    try {
      const displaySections = getBriefDisplaySections(analysis.generatedBrief);
      const created = await createClientReview(
        analysis.generatedBrief,
        displaySections,
        {
          projectId: activeProjectId || '',
          projectTitle,
          idempotencyKey,
        }
      );
      pendingShareIdemRef.current = null;
      const updatedList = saveStoredOwnerReview(created);
      setOwnerReviews(updatedList);
      setSelectedReviewId(created.reviewId);
      setActiveReviewModal(created);
    } catch (error) {
      setRuntimeError(
        error instanceof Error
          ? error.message
          : 'Unable to create shareable client review link.'
      );
    } finally {
      isSharingReviewRef.current = false;
      setIsCreatingReview(false);
    }
  }

  function handleSaveRecoveredReview(recoveredRecord) {
    const updated = saveStoredOwnerReview(recoveredRecord);
    setOwnerReviews(updated);
    if (recoveredRecord?.reviewId) {
      setSelectedReviewId(recoveredRecord.reviewId);
    }
  }

  function handleSelectNav(navId) {
    setActiveNav(navId);
    if (navId === 'home' || navId === 'projects') {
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

  const isProjectsView = activeNav === 'projects';
  const isOpeningWorkspace = !isProjectsView && !analysis && !isAnalysing;

  if (clientReviewRoute?.reviewId) {
    return (
      <ClientReviewPage
        reviewId={clientReviewRoute.reviewId}
        publicToken={clientReviewRoute.token}
      />
    );
  }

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
        className={`min-w-0 flex-1 ${
          isOpeningWorkspace
            ? 'brief-input-canvas relative overflow-x-hidden lg:flex lg:h-[100dvh] lg:flex-col lg:overflow-y-auto'
            : isAnalysing
              ? 'brief-canvas flex min-h-[calc(100dvh-4.25rem)] flex-col lg:min-h-[100dvh]'
              : 'brief-canvas'
        }`}
      >
        {/* Subtle decorative flowing lavender waves (scoped strictly to input screen) */}
        {isOpeningWorkspace ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full opacity-65"
          >
            <path
              d="M-60,180 C240,90 520,260 880,140 C1140,55 1300,120 1500,60 L1500,0 L-60,0 Z"
              fill="rgba(167, 139, 250, 0.08)"
            />
            <path
              d="M-60,760 C260,640 540,830 920,700 C1180,610 1340,700 1500,640 L1500,900 L-60,900 Z"
              fill="rgba(139, 92, 246, 0.07)"
            />
          </svg>
        ) : null}

        <div
          className={`relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8 ${
            isOpeningWorkspace
              ? 'flex flex-1 flex-col gap-4 py-5 sm:py-6 lg:min-h-0 lg:py-6'
              : isAnalysing
                ? 'flex flex-1 flex-col items-center justify-center py-6'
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

          {storageError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {storageError}
            </div>
          ) : null}

          {isProjectsView ? (
            <ProjectsPanel
              projects={projects}
              activeProjectId={activeProjectId}
              hasActiveAnalysis={Boolean(analysis)}
              storageError={storageError}
              onOpenProject={handleOpenProject}
              onCreateNewProject={handleNewAnalysis}
              onRenameProject={handleRenameProject}
              onDeleteProject={handleDeleteProject}
              onBackToActiveBrief={() => setActiveNav('home')}
            />
          ) : null}

          {isOpeningWorkspace ? (
            <div className="flex flex-1 flex-col gap-4 lg:min-h-0">
              {/* Simple, Strong Top-Left Hero */}
              <header className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 max-w-3xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/95 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700 shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-600" aria-hidden="true" />
                    EVIDENCE-LINKED PROJECT INTELLIGENCE
                  </span>
                  <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.5rem] lg:leading-[1.1] xl:text-[2.85rem]">
                    Great projects start with
                    <br className="hidden sm:inline" />{' '}
                    <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 bg-clip-text text-transparent">
                      clear conversations.
                    </span>
                  </h1>
                  <p className="mt-2 text-sm text-slate-600 sm:text-[15px]">
                    Turn your client&apos;s words into a structured, evidence-backed project brief.
                  </p>
                </div>

                {savedWorkspace?.analysis ? (
                  <button
                    type="button"
                    onClick={handleResumeSavedWorkspace}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-2 self-start rounded-full border border-indigo-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <span>Resume Previous Workspace</span>
                    {savedViewModel?.projectTypeLabel ? (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                        {savedViewModel.projectTypeLabel}
                      </span>
                    ) : null}
                  </button>
                ) : null}
              </header>

              {/* Central Full-Width Client Request Composer */}
              <div className="min-w-0 flex-1 lg:min-h-0">
                <RequestInputPanel
                  fillHeight
                  value={requestText}
                  onChange={handleRequestChange}
                  inputMode={inputMode}
                  onInputModeChange={handleInputModeChange}
                  conversationMessages={conversationMessages}
                  onConversationMessagesChange={handleConversationMessagesChange}
                  onAnalyse={handleAnalyse}
                  onClear={handleClearInput}
                  onDismissError={() => setValidationError(null)}
                  validationError={validationError}
                  isAnalysing={isAnalysing}
                />
              </div>
            </div>
          ) : null}

          {!isProjectsView && isAnalysing ? (
            <LoadingState
              message="Making sense of your client's request"
              inputMode={inputMode}
              isComplete={analysisComplete}
              hasError={Boolean(runtimeError)}
              runId={analysisRunId}
            />
          ) : null}

          {!isProjectsView && analysis && !isAnalysing && viewModel ? (
            <div className="space-y-5">
              <AnalysisSummary
                viewModel={viewModel}
                activeProjectTitle={activeProjectTitle}
                activeCategoryFilter={activeCategoryFilter}
                onSelectCategoryFilter={(key) => {
                  setActiveCategoryFilter(key);
                  setActiveTab('findings');
                }}
                onOpenSectionKey={handleOpenSecondarySection}
                onEditRequest={() => setIsEditingRequest((prev) => !prev)}
                onNewAnalysis={handleNewAnalysis}
                onOpenProjects={() => handleSelectNav('projects')}
              />

              {isEditingRequest ? (
                <RequestInputPanel
                  compact
                  value={requestText}
                  onChange={handleRequestChange}
                  inputMode={inputMode}
                  onInputModeChange={handleInputModeChange}
                  conversationMessages={conversationMessages}
                  onConversationMessagesChange={handleConversationMessagesChange}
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
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'reviews'}
                    onClick={() => setActiveTab('reviews')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 ${
                      activeTab === 'reviews'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Client Review{ownerReviews.length > 0 ? ` (${ownerReviews.length})` : ''}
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
                      conversationMeta={analysis.conversationMeta ?? null}
                      activeCategoryFilter={activeCategoryFilter}
                      onSelectCategoryFilter={(key) => {
                        setActiveCategoryFilter(key);
                        setActiveTab('findings');
                      }}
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
                  conversationMeta={analysis.conversationMeta ?? null}
                  onEditItem={handleEditBriefItem}
                  onResetItem={handleResetBriefItem}
                  onCopy={handleCopy}
                  copyFeedback={copyFeedback}
                  onShareForReview={handleShareForReview}
                  isCreatingReview={isCreatingReview}
                  onBackToDashboard={() => setActiveTab('findings')}
                />
              ) : null}

              {activeTab === 'reviews' ? (
                <DeveloperFeedbackPanel
                  ownerReviews={ownerReviews}
                  selectedReviewId={selectedReviewId}
                  onSelectReviewId={setSelectedReviewId}
                  activeProjectId={activeProjectId}
                  onSaveRecoveredReview={handleSaveRecoveredReview}
                  onShareCurrentBrief={handleShareForReview}
                  isCreatingReview={isCreatingReview}
                  onBackToDashboard={() => setActiveTab('findings')}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </main>

      <ShareReviewModal
        reviewSession={activeReviewModal}
        onClose={() => setActiveReviewModal(null)}
      />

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
