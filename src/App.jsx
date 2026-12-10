import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzeRequest } from './analysis/analyzeRequest.js';
import { validateBriefOutput } from './analysis/validateBrief.js';
import { AnalysisSummary } from './components/AnalysisSummary.jsx';
import { BriefEditor } from './components/BriefEditor.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { ErrorState } from './components/ErrorState.jsx';
import { FindingsPanel } from './components/FindingsPanel.jsx';
import { Header } from './components/Header.jsx';
import { LoadingState } from './components/LoadingState.jsx';
import { QuestionsPanel } from './components/QuestionsPanel.jsx';
import { RequestInputPanel } from './components/RequestInputPanel.jsx';
import {
  buildDashboardViewModel,
  editBriefItem,
  EXAMPLE_REQUESTS,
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
  if (isValidStoredWorkspace(stored)) {
    return {
      rawRequest: stored.rawRequest,
      analysis: stored.analysis,
      restored: Boolean(stored.analysis),
    };
  }

  // Handle malformed or legacy stored data safely.
  if (stored !== null) {
    removeStoredItem(STORAGE_KEYS.WORKSPACE);
  }

  const legacyDraft = readStoredJson(STORAGE_KEYS.DRAFT_REQUEST, '');
  return {
    rawRequest: typeof legacyDraft === 'string' ? legacyDraft : '',
    analysis: null,
    restored: false,
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialWorkspace(), []);
  const [requestText, setRequestText] = useState(initial.rawRequest);
  const [analysis, setAnalysis] = useState(initial.analysis);
  const [restoredFromStorage, setRestoredFromStorage] = useState(initial.restored);
  const [validationError, setValidationError] = useState(null);
  const [runtimeError, setRuntimeError] = useState(null);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [activeTab, setActiveTab] = useState('findings');
  const [copyFeedback, setCopyFeedback] = useState(null);
  const copyTimerRef = useRef(null);

  const viewModel = useMemo(() => buildDashboardViewModel(analysis), [analysis]);

  useEffect(() => {
    if (!requestText && !analysis) {
      removeStoredItem(STORAGE_KEYS.WORKSPACE);
      return;
    }

    writeStoredJson(STORAGE_KEYS.WORKSPACE, {
      version: 1,
      rawRequest: requestText,
      analysis,
    });
  }, [requestText, analysis]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  function handleRequestChange(nextValue) {
    setRequestText(nextValue);
    if (validationError) {
      setValidationError(null);
    }
    if (runtimeError) {
      setRuntimeError(null);
    }
  }

  function handleAnalyse() {
    const check = validateRequestInput(requestText);
    if (!check.valid) {
      setValidationError(check.error);
      return;
    }

    setValidationError(null);
    setRuntimeError(null);
    setRestoredFromStorage(false);
    setIsAnalysing(true);

    requestAnimationFrame(() => {
      try {
        const result = analyzeRequest(requestText);
        setAnalysis(result);
        setActiveTab('findings');
      } catch (err) {
        setRuntimeError(
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred while analysing the request.'
        );
      } finally {
        setIsAnalysing(false);
      }
    });
  }

  function handleClearInput() {
    setRequestText('');
    setValidationError(null);
    setRuntimeError(null);
  }

  function handleNewAnalysis() {
    setAnalysis(null);
    setValidationError(null);
    setRuntimeError(null);
    setRestoredFromStorage(false);
    setActiveTab('findings');
  }

  function handleClearProject() {
    setRequestText('');
    setAnalysis(null);
    setValidationError(null);
    setRuntimeError(null);
    setRestoredFromStorage(false);
    setCopyFeedback(null);
    setActiveTab('findings');
    removeStoredItem(STORAGE_KEYS.WORKSPACE);
    removeStoredItem(STORAGE_KEYS.DRAFT_REQUEST);
    removeStoredItem(STORAGE_KEYS.LAST_BRIEF);
  }

  function updateBriefWithValidation(transformFn) {
    setAnalysis((prev) => {
      if (!prev || !prev.generatedBrief) {
        return prev;
      }
      const nextBrief = transformFn(prev.generatedBrief);
      const validation = validateBriefOutput({
        brief: nextBrief,
        firewall: prev.firewall,
        missing: prev.missing,
        rawRequest: prev.rawRequest,
      });

      return {
        ...prev,
        generatedBrief: validation.safeBrief,
        validation,
      };
    });
  }

  function handleEditBriefItem(sectionId, itemId, nextText) {
    updateBriefWithValidation((brief) =>
      editBriefItem(brief, sectionId, itemId, nextText)
    );
  }

  function handleResetBriefItem(sectionId, itemId) {
    updateBriefWithValidation((brief) =>
      resetBriefItem(brief, sectionId, itemId)
    );
  }

  async function handleCopy(target, text) {
    const res = await copyToClipboard(text);
    setCopyFeedback({
      target,
      ok: res.ok,
      message: res.ok ? 'Copied to clipboard' : res.error,
    });

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
    }, 3000);
  }

  const tabs = viewModel
    ? [
        {
          id: 'findings',
          label: 'Findings & Evidence',
          count: viewModel.counts.total,
        },
        {
          id: 'questions',
          label: 'Prioritised Questions',
          count: viewModel.counts.questions,
        },
        {
          id: 'brief',
          label: 'Editable Project Brief',
          count: analysis.generatedBrief?.sections?.length ?? 0,
        },
      ]
    : [];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        hasAnalysis={Boolean(analysis)}
        restoredFromStorage={restoredFromStorage}
        onNewAnalysis={handleNewAnalysis}
        onClearProject={handleClearProject}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {runtimeError ? (
          <ErrorState
            title="Analysis failed"
            message={runtimeError}
            onDismiss={() => setRuntimeError(null)}
          />
        ) : null}

        {!analysis && !isAnalysing ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <RequestInputPanel
                value={requestText}
                onChange={handleRequestChange}
                onAnalyse={handleAnalyse}
                onClear={handleClearInput}
                onDismissError={() => setValidationError(null)}
                validationError={validationError}
                isAnalysing={isAnalysing}
              />
            </div>
            <div className="lg:col-span-5">
              <EmptyState
                actionLabel="Load Photography Portfolio Example"
                onAction={() => handleRequestChange(EXAMPLE_REQUESTS[0].text)}
              />
            </div>
          </div>
        ) : null}

        {isAnalysing ? <LoadingState /> : null}

        {analysis && !isAnalysing && viewModel ? (
          <div className="space-y-6">
            <RequestInputPanel
              value={requestText}
              onChange={handleRequestChange}
              onAnalyse={handleAnalyse}
              onClear={handleClearInput}
              onDismissError={() => setValidationError(null)}
              validationError={validationError}
              isAnalysing={isAnalysing}
              compact
            />

            <AnalysisSummary viewModel={viewModel} />

            {!viewModel.validationValid && viewModel.validationErrors.length > 0 ? (
              <ErrorState
                title="Output validation caught an issue"
                message={viewModel.validationErrors.map((e) => e.message).join(' ')}
              />
            ) : null}

            <nav
              aria-label="Analysis sections"
              className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                        isActive
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </nav>

            {activeTab === 'findings' ? (
              <FindingsPanel
                groupedFindings={viewModel.groupedFindings}
                rawRequest={analysis.rawRequest}
              />
            ) : null}

            {activeTab === 'questions' ? (
              <QuestionsPanel
                questions={analysis.questions}
                onCopy={handleCopy}
                copyFeedback={copyFeedback}
              />
            ) : null}

            {activeTab === 'brief' ? (
              <BriefEditor
                brief={analysis.generatedBrief}
                questions={analysis.questions}
                onEditItem={handleEditBriefItem}
                onResetItem={handleResetBriefItem}
                onCopy={handleCopy}
                copyFeedback={copyFeedback}
              />
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
