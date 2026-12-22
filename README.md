<div align="center">

<img src="docs/hero.svg" alt="BriefReady: a client message is annotated line by line into verdicts" width="100%"/>

<br/>

![Round 3](https://img.shields.io/badge/ROUND_3-PRODUCTION_RELEASE-2563EB?style=flat-square&labelColor=0B1220)
![Tests](https://img.shields.io/badge/TESTS-236%2F236-10B981?style=flat-square&labelColor=0B1220)
![Build](https://img.shields.io/badge/BUILD-PASSING-10B981?style=flat-square&labelColor=0B1220)
![Gemini](https://img.shields.io/badge/GEMINI-3.5--FLASH--LITE-10B981?style=flat-square&labelColor=0B1220)
![Storage](https://img.shields.io/badge/CLIENT_REVIEWS-NETLIFY_BLOBS-8B5CF6?style=flat-square&labelColor=0B1220)

<sub>React 19 · Vite 8 · Tailwind CSS v4 · Netlify Functions v2 · Netlify Blobs · Gemini `gemini-3.5-flash-lite`</sub>

<br/>

### *"I thought you meant…"* is the sentence this project exists to prevent.

[**Live Production (Round 3 Release)**](https://briefready2021.netlify.app/) &nbsp;|&nbsp; [**Source Repository**](https://github.com/ashadul-20/BriefReady) &nbsp;|&nbsp; [**Manual QA Guide**](ROUND3_MANUAL_QA.md)

</div>

---

## Contents

- [A. Project Overview](#a-project-overview)
- [B. Three Major Round 3 Improvements](#b-three-major-round-3-improvements)
- [C. Analysis Architecture](#c-analysis-architecture)
- [D. Requirement Verdict System](#d-requirement-verdict-system)
- [E. Technical Stack](#e-technical-stack)
- [F. Data Storage & Privacy](#f-data-storage--privacy)
- [G. Local Development Setup](#g-local-development-setup)
- [H. Netlify Deployment](#h-netlify-deployment)
- [I. Testing & Quality Assurance](#i-testing--quality-assurance)
- [J. Known Limitations](#j-known-limitations)
- [K. Roadmap](#k-roadmap)
- [Team](#team)

---

## A. Project Overview

Freelancers, independent developers, designers, and small agencies rarely receive clean specifications. Client requirements arrive scattered across emails, chat threads, and discovery notes—leaving critical details **unclear, contradictory, or silently superseded** by later messages. When builders fill those gaps with unverified guesses, both sides begin work expecting different things.

<div align="center">
<img src="docs/drift.svg" alt="Building on assumptions leads to rework; reviewing evidence first aligns the build" width="100%"/>
</div>

**BriefReady** converts single client requests and multi-message conversations into structured, **evidence-linked, editable Project Briefs** before implementation begins. Every confirmed requirement is tied to verbatim client wording and exact character offsets, while uncertainties, missing details, exclusions, deferrals, and conflicts remain explicitly separated.

| Unstructured Summarization | BriefReady |
|:--|:--|
| Blends requests, developer ideas, and guesses into one list | Separates **seven verdict states** and keeps developer suggestions unconfirmed until client acceptance |
| Paraphrases without proof | Links every requirement to **verbatim source quotations** and character ranges (`Inspect Evidence`) |
| Overwrites or hides earlier decisions | Tracks **Superseded** decisions and links them to their client replacement |
| Silently degrades if the AI API fails | Discloses **`Local Deterministic Fallback`** transparently in the interface |

---

## B. Three Major Round 3 Improvements

### 1. Multi-Message Conversation Intelligence
- **Single Request & Conversation Modes:** Analyze either a single pasted request or a chronological multi-message thread.
- **Speaker Attribution:** Supports `Client`, `Developer/Team`, and `Other` speakers with optional timestamps and message editing/deletion.
- **Evidence Preservation:** Canonical serialization maps every extracted requirement back to exact character offsets and message numbers without leaking synthetic message headers into evidence.
- **Explicit Corrections & Supersession:** Recognizes explicit client corrections (e.g., *"Correction: We want both Android and iOS supported..., not Android alone"*) and marks the earlier decision `Superseded` while confirming the replacement.
- **Conflict Detection:** Contradictory instructions without explicit replacement wording are flagged as `Needs Review` with a shared `conflictId`.
- **Developer Suggestion Protection:** Ideas proposed by `Developer/Team` remain `Unclear` (never promoted to `Confirmed`) unless explicitly accepted by the client.

### 2. Client Review and Feedback System
- **Shareable Public Review Links:** Developers can generate a secure share link (`/?review=<reviewId>#token=br_pub_...`) for any analyzed Project Brief.
- **Zero-Account Client Review:** Clients open the link directly in any browser without creating an account, inspect the sanitized brief, and submit **Approve** or **Request Changes** (with required explanation comments).
- **Separate Public & Owner Credentials:** Generates distinct 256-bit `br_pub_` (public share) and `br_own_` (private owner) tokens stored as SHA-256 hashes on the server (`server/reviewStore.js`). Public tokens cannot access private owner feedback endpoints.
- **Sanitized Snapshots & 30-Day Expiry:** Public snapshots strip raw conversation transcripts, speaker attribution, character offsets, and Gemini internals; links expire after 30 days.
- **Duplicate-Submission Safeguards:** Combines a synchronous `useRef` in-flight lock, stable per-action `idempotencyKey` reuse across retries, disabled repeat-approval state for unchanged approved items, and backend consecutive-identical + sequence-claim concurrency checks.
- **Review Version Management & Project Isolation:** Associates reviews with `projectId` and `projectTitle`; sharing a newer brief for the **same** project marks prior versions `Superseded Version` while preserving their snapshots, links, and feedback history, and never supersedes unrelated projects.

### 3. Interactive Project Workspace
- **Multi-Project Management (`My Projects`):** Create, open, rename, and delete independent project workspaces with automatic migration of legacy single-workspace data.
- **Search & Seven Verdict Filters:** Filter requirements inside a workspace by keyword (title, description, or verbatim evidence) and across all seven verdict states (`Confirmed`, `Unclear`, `Missing`, `Excluded`, `Superseded`, `Deferred`, `Needs Review`).
- **Visual Distribution & Evidence Navigation:** Interactive Requirements Distribution donut chart, `Inspect Evidence` traceability drawer (highlighting verbatim spans inside the original request or message thread), and responsive desktop/mobile drawer navigation.

### Additional Enhancement — Premium Animated Analysis Experience
- **Animated Progress & Timeline:** Displays a tabular percentage (`10% -> 20% -> 40% -> 60% -> 80% -> 100%`), gradient shimmer progress bar, and a 4-stage interactive timeline (`Reading Client Request`, `Extracting Requirements`, `Verifying Source Evidence`, `Preparing Project Brief`) with completed-stage checkmarks and an active-stage pulse.
- **Animated Shield & Contextual Microcopy:** Features a pulsing center shield that transitions into a completion checkmark at `100%`, stage-specific contextual messages (adapting between `Single Request` and `Conversation` modes), and a subtle background radial aura.
- **Responsive & Accessible Motion:** Uses a horizontal timeline on desktop, a vertical timeline on mobile, and `prefers-reduced-motion` support.
- **Honest Completion Gating:** Intermediate progress (`10%–80%`) is frontend stage-driven estimated progress rather than precise backend progress measurement; `100%` completion is triggered only after a valid successful response from either Live Gemini or `Local Deterministic Fallback` (never on error), while preserving the existing analysis engine, API contracts, Gemini configuration, and Assumption Firewall.

<div align="center">
<img src="docs/briefready-analysis-progress.png" alt="BriefReady animated analysis progress screen at 80% with completed stages and active stage indicator" width="90%"/>
</div>

---

## C. Analysis Architecture

<div align="center">
<img src="docs/pipeline.svg" alt="BriefReady analysis pipeline from intake to editable project brief" width="100%"/>
</div>

BriefReady uses a **hybrid AI + deterministic architecture**—Gemini proposes semantic interpretations, while deterministic JavaScript modules and the **Assumption Firewall** validate evidence and enforce safety invariants.

<div align="center">
<img src="docs/firewall-gate.svg" alt="Assumption Firewall gate validating verbatim client evidence" width="100%"/>
</div>

1. **Client Intake (`src/components/RequestInputPanel.jsx`):** Validates non-empty input up to 25,000 characters (`Single Request` or serialized `Conversation` thread).
2. **Serverless Gemini Call (`netlify/functions/analyze.mjs` -> `server/analyzeWithGeminiHandler.js`):** Sends only `{ rawRequest }` to `/api/analyze` using Google Gemini **`gemini-3.5-flash-lite`** (`DEFAULT_GEMINI_MODEL`) with structured JSON output, timeout handling, retry on transient `502`/`503`, and per-IP sliding-window rate limiting.
3. **Deterministic Fallback (`src/utils/analyzeClient.js` -> `src/analysis/analyzeRequest.js`):** When `/api/analyze` is unavailable, timed out, rate-limited, or missing `GEMINI_API_KEY`, BriefReady runs the local deterministic extraction and classification pipeline and labels the result **`Local Deterministic Fallback`**.
4. **Reconciliation & Assumption Firewall (`src/analysis/reconcileAiAnalysis.js`, `src/analysis/assumptionFirewall.js`):** Verifies verbatim evidence slices (`rawRequest.slice(start, end) === evidence`), neutralizes prompt-injection attempts, reconciles cross-message corrections/conflicts, and blocks ungrounded candidates from entering `Confirmed` scope.
5. **Brief & Question Generation (`src/analysis/generateBrief.js`, `src/analysis/generateQuestions.js`, `src/analysis/validateBrief.js`):** Categorizes findings into Project Brief sections (including dual `Functional Requirements` + `Permissions & Restrictions` mapping for role-attributed capabilities and `Technical / Compatibility Requirements` for device/browser/OS compatibility) and generates impact-prioritized, decision-domain-deduplicated clarification questions.

<div align="center">
<img src="docs/evidence-demo.svg" alt="Grounded wording is confirmed while hedged wording remains unclear" width="100%"/>
</div>

---

## D. Requirement Verdict System

| Verdict | Meaning |
|:--|:--|
| **Confirmed** | Explicitly requested by the client, grounded in verbatim text with verified character offsets, and passed by the Assumption Firewall |
| **Unclear** | Mentioned in the request or proposed by `Developer/Team`, but ambiguous, subjective, or awaiting client confirmation |
| **Missing** | Project-type-aware requirement or integration detail needed for delivery that was not specified in the request |
| **Excluded** | Explicitly rejected or marked out of scope by the client |
| **Superseded** | An earlier client requirement explicitly replaced by a later client correction (linked to its replacement) |
| **Deferred** | Explicitly described as optional or deferred to a future phase (e.g., Phase 2) |
| **Needs Review** | Contradictory, ambiguous, or ungrounded findings (including unverified evidence offsets or firewall-blocked items) requiring human verification |

---

## E. Technical Stack

Verified against [`package.json`](package.json):

| Layer | Technology | Version / Details |
|:--|:--|:--|
| **Frontend UI** | React + Vite + Tailwind CSS | `react` `^19.3.1`, `vite` `^8.4.2`, `tailwindcss` `^4.3.5` |
| **Language** | JavaScript (ES Modules) | `"type": "module"`, Node.js `^20.19.0 \|\| >=22.12.0` |
| **AI Interpretation** | Google GenAI SDK + Gemini | `@google/genai` `^3.9.0`, model `gemini-3.5-flash-lite` |
| **Serverless API** | Netlify Functions v2 | `/api/analyze` (`netlify/functions/analyze.mjs`), `/api/reviews` (`netlify/functions/reviews.mjs`) |
| **Review Persistence** | Netlify Blobs | `@netlify/blobs` `^11.1.13` (client review snapshots, token indexes, feedback events) |
| **Workspace Persistence** | Browser `localStorage` | Multi-project workspace library, active project selection, owner review references |
| **Testing** | Node.js Test Runner | `node --test tests/*.test.js` |

<div align="center">
<img src="docs/briefready-round3-dashboard.jpg" alt="BriefReady Round 3 dashboard showing Gemini-assisted analysis, requirement verdicts, and the interactive requirements overview." width="100%"/>
</div>

---

## F. Data Storage & Privacy

- **Developer Workspaces (`localStorage`):** Saved projects, drafts, and owner review references live locally in the user's browser `localStorage`. BriefReady does **not** provide user accounts, identity verification, or cross-device cloud workspace synchronization.
- **Shared Client Reviews (Netlify Blobs):** When the developer explicitly clicks **Share for Client Review**, a strictly allowlisted `sanitizedBriefSnapshot` is stored in Netlify Blobs for **30 days**.
- **Snapshot Sanitization:** Original conversation transcripts, speaker attribution, raw character offsets, and Gemini internal metadata are stripped before creating public review snapshots.
- **Credential Separation:** Public review links carry `br_pub_` tokens (`requiredRole: 'share'`), while private owner feedback retrieval requires `br_own_` keys (`requiredRole: 'owner'`). Public tokens cannot read private owner feedback history.
- **Server-Side API Key:** `GEMINI_API_KEY` is read exclusively inside Netlify Functions / server handlers (`never` prefixed with `VITE_`) and never bundled into client assets.

---

## G. Local Development Setup

### Prerequisites
- Node.js `^20.19.0 || >=22.12.0`
- npm (included with Node.js)
- A Google Gemini API key (optional if testing deterministic fallback only)

### Installation & Environment Configuration
```bash
git clone https://github.com/ashadul-20/BriefReady.git
cd BriefReady
npm install
cp env.example .env        # Windows PowerShell: Copy-Item env.example .env
```

Edit `.env` (gitignored) and configure your server-side variables without `VITE_` prefixes:

| Variable | Required | Default / Description |
|:--|:--|:--|
| `GEMINI_API_KEY` | For live Gemini | Server-side Google AI Studio API key (leave empty to test deterministic fallback) |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` |
| `GEMINI_TIMEOUT_MS` | Optional | `15000` |
| `GEMINI_RATE_LIMIT_MAX` | Optional | `15` requests per window |
| `GEMINI_RATE_LIMIT_WINDOW_MS` | Optional | `60000` ms |

### Running Locally
- **Vite frontend only** (uses deterministic fallback when `/api/analyze` is unavailable):
  ```bash
  npm run dev
  ```
- **Full local stack with Netlify Functions & Netlify Blobs emulator** (recommended for testing `/api/analyze` and `/api/reviews` at `http://localhost:8888/`):
  ```bash
  npx netlify dev
  ```
- **Automated test suite:**
  ```bash
  npm test
  ```
- **Production build & preview:**
  ```bash
  npm run build
  npm run preview
  ```

---

## H. Netlify Deployment

[`netlify.toml`](netlify.toml) configures:
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Functions directory:** `netlify/functions` (`node_bundler = "esbuild"`)
- **API routes:** `/api/analyze` and `/api/reviews` / `/api/reviews/*`

### Production Prerequisites & Verification
1. Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` in **Netlify Site Configuration -> Environment variables** (server-side only).
2. Ensure **Netlify Blobs** is enabled on the Netlify site for `/api/reviews` persistence.
3. For any future redeployment, confirm `/api/analyze` returns `HTTP 200` with `gemini-3.5-flash-lite` and `/api/reviews` persists end-to-end.

The deployed Round 3 application on [`https://briefready2021.netlify.app/`](https://briefready2021.netlify.app/) has already been smoke-tested successfully in production:

| Production workflow | Verified result |
|:--|:--|
| Homepage | HTTP 200 |
| Gemini analysis | HTTP 200 |
| Gemini model | `gemini-3.5-flash-lite` |
| Client Review creation | HTTP 201 |
| Public review retrieval | Successful |
| Feedback submission | HTTP 201 |
| Owner feedback retrieval | HTTP 200 |
| Unauthorized owner access | HTTP 401 |

---

## I. Testing & Quality Assurance

**236 / 236 automated tests passed**
- 0 failed.
- 0 skipped.

Production `vite build` succeeded.

| Test Suite | Coverage |
|:--|:--|
| `tests/conversationIntelligence.test.js` | Multi-message serialization, speaker attribution, header exclusion, corrections, conflicts, developer suggestions |
| `tests/clientReviewSystem.test.js` | Token generation, SHA-256 hashing, snapshot sanitization, owner/public auth, 30-day expiry, blob failure resilience |
| `tests/clientApprovalHardening.test.js` | One-click approval, double-click lock, unchanged re-approval prevention, retry idempotency, concurrent requests, state transitions |
| `tests/reviewVersionManagement.test.js` | Multi-project review isolation, active-review switching, same-project supersession, retry idempotency |
| `tests/interactiveWorkspace.test.js` | Multi-project creation, rename, delete, search, 7 verdict filters, legacy workspace migration |
| `tests/requirementsIntelligenceUpgrade.test.js` & `tests/releaseQualityRegression.test.js` | Dual Functional/Permissions mapping, Technical Compatibility vs Payment partitioning, semantic question deduplication, project-type-aware rules |
| `tests/assumptionFirewall.test.js`, `tests/analyzeRequest.test.js`, `tests/geminiIntegration.test.js` | Evidence offset validation, prompt-injection neutralization, Gemini reconciliation, deterministic fallback |
| `tests/semanticRegressionSuite.test.js`, `tests/sevenScenariosRegression.test.js`, `tests/releaseAudit.test.js` | End-to-end multi-domain scenarios, brief editing/reset, exports |
| `tests/loadingProgress.test.js` | Loading progress milestones, 80% pending cap, 100% completion gating, error isolation, mode-aware copy, reduced-motion & timer cleanup |

See [`ROUND3_MANUAL_QA.md`](ROUND3_MANUAL_QA.md) for the step-by-step manual QA checklist covering Conversation Intelligence, Client Review, Interactive Workspace, and Core Regressions.

---

## J. Known Limitations

- **Device-local workspace storage:** Developer projects (`My Projects`) and owner review references are stored in browser `localStorage` with no cross-device cloud synchronization or user accounts.
- **Independent brief item editing:** Positive actor-attributed capabilities appear in both `Functional Requirements` and `Permissions & Restrictions` as separate editable items sharing `sourceFindingIds`; editing wording in one section does not automatically rewrite the other.
- **AI variability & upstream limits:** Gemini can vary how it groups related clauses across runs, and transient upstream errors or rate limits fall back to the deterministic local engine (disclosed in the header provenance badge).
- **Input size cap:** Requests and serialized conversations are capped at `25,000` characters.

---

## K. Roadmap

- [ ] Cloud-synced developer workspaces across devices
- [ ] Collaborative multi-user team access and role management
- [ ] Deeper domain-specific evaluation and project revision diffs
- [ ] Export/integration connectors for freelance project-management workflows

---

## Team

| Member | Role | Responsibility |
|:--|:--|:--|
| **SK Ashadul Islam** | Engineering | Architecture, React UI, Gemini & Netlify Functions integration, Assumption Firewall, Client Review & Workspace systems, automated tests |
| **Zoya Asif** | Presentation & Demo | Product walkthrough, pitch, judge-facing explanation, demo preparation |

<div align="center">

<br/>

**Built so that no builder has to guess what the client meant.**

Team **Two Bits** · Round 3 Production Release

[Live product](https://briefready2021.netlify.app/) · [Source repository](https://github.com/ashadul-20/BriefReady)

</div>
