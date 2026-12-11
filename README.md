# BriefReady

**Turn one vague client request into a clear, evidence-linked project brief.**

BriefReady is a web application for freelancers, consultants, product leads, and agencies that converts informal client emails, chat messages, and discovery notes into structured, editable, evidence-linked project briefs.

Unlike general-purpose AI summarizers that silently fill gaps or invent features, BriefReady pairs **Google Gemini (`gemini-3.5-flash-lite`)** semantic extraction with a deterministic JavaScript **Assumption Firewall** and source-offset verifier:

> **"Every requirement has evidence. Every uncertainty stays visible. Never turn an assumption into an agreement."**

---

## 1. Why BriefReady?

Early client messages are messy, incomplete, and ambiguous (*"Make it premium"*, *"maybe add SMS later"*, *"we don't need online card payments"*, *"deliver in 3 days—actually next month"*). When teams convert raw discovery notes directly into proposals or AI checklists, guesses and contradictions quietly turn into scope creep.

BriefReady helps technical and non-technical teams:

- **Trace every confirmed requirement back to exact client wording** (`start`–`end` character offsets inside the original request).
- **Separate confirmed scope from uncertainty, exclusions, revisions, future phases, and missing gaps**.
- **Generate impact-ranked clarification questions** before estimating cost or starting engineering work.
- **Avoid vendor or integration hallucinations**—for example, never inventing a payment gateway when the client specified venue or cash-on-delivery payments.

---

## 2. Main Features

- **AI-Powered Semantic Extraction (`gemini-3.5-flash-lite`)**: Interprets natural-language client requests through a server-side endpoint using strict JSON Schema output.
- **Verbatim Evidence Grounding**: Every extracted non-missing finding carries an exact quotation verified against `rawRequest.slice(start, end)`, inspectable inside the **Original Client Message** Evidence Viewer.
- **Multi-State Classification**: Cleanly separates requirements into:
  - **Confirmed** (explicitly requested and clear)
  - **Unclear** (conditional, hesitant, or subjective wording)
  - **Missing** (context-aware gaps detected from the project type)
  - **Needs Review** (unresolved contradictions, prompt injections, or uninterpretable phrases)
  - **Excluded** (explicitly rejected capabilities kept in **Client Exclusions**)
  - **Superseded** (earlier decisions replaced by later revisions in the message)
  - **Deferred** (phase-two or future-phase ideas excluded from current delivery)
- **Actor-Based Capabilities & Restrictions**: Distinguishes what roles (`Customers`, `Students`, `Visitors`, `Staff`, `Instructors`, `Administrators`, `Attendees`, etc.) can do (**Functional Requirements**) from explicit prohibitions and access boundaries (`allowed: false`, e.g., *"Customers cannot cancel confirmed appointments without dispatcher approval"* under **Permissions & Restrictions**).
- **Contradiction & Revision Detection**: Compatible multi-channel choices (such as in-person venue payment alongside excluded online card payments) stay green without false conflicts, while genuine contradictions are linked by shared `conflictId` under **Needs Human Review** and generate neutral clarification questions.
- **Assumption Firewall & Output Validator**: Independently rejects fabricated or mismatched AI quotes, blocks conditional/unclear/missing/rejected items from entering confirmed scope, and quarantines prompt-injection text.
- **Impact-Ranked Clarification Questions**: Converts unclear items, context-aware gaps, and unresolved conflicts into sorted questions (`High`, `Medium`, `Low`) using fixed deterministic weights, with one-click copy.
- **Editable Project Brief**: Organizes findings without duplication across **Scope & Delivery**, **Functional Requirements**, **Permissions & Restrictions**, **Payment & Integrations**, **Technical / Compatibility Requirements**, **Design Requirements**, **Responsibilities & Assets**, **Client Exclusions**, **Superseded / Historical Decisions**, **Deferred / Future-Phase Requirements**, **To Be Confirmed**, and **Needs Human Review**. Manual wording edits show an **Edited by you** indicator with **Reset**, while underlying evidence and statuses remain immutable.
- **Resilient Deterministic Fallback**: If Gemini is unconfigured, offline, rate-limited, or temporarily unavailable, BriefReady runs a local rule-based analysis pipeline in the browser and transparently indicates **Local Deterministic Fallback** alongside **AI-Assisted** provenance badges.
- **Pre-Submission Privacy Notice & Local Persistence**: Informs users before sending request text to `/api/analyze` and saves only the active workspace in browser `localStorage` (clearable via **Clear Project**).

---

## 3. How It Works

BriefReady separates **language interpretation** from **verification and commitment rules**:

1. **Gemini AI Interpretation** reads the untrusted client message on the server and returns structured candidate findings (category, field, actor, action, object, permission effect, disposition, status, conflict keys, supersession target, and verbatim evidence quote).
2. **Deterministic Validation & Reconciliation** verifies every AI quote against exact offsets in `rawRequest`, enforces guardrails against prompt injections, double-negatives, and leaked contrast negations, and supplements missed coordinated actions or exclusions only when unambiguously grounded.
3. **Assumption Firewall & Downstream Brief Generation** guarantees that only verified, explicitly requested items enter confirmed sections of the Editable Project Brief.

```mermaid
flowchart TD
  A["Client Request (rawRequest)"] --> B["POST /api/analyze"]
  B --> C{"Gemini API Available?"}
  C -- "Yes" --> D["Gemini AI Interpretation (gemini-3.5-flash-lite)"]
  D --> E["Structured Candidate Findings"]
  E --> F["Evidence & Offset Validation (reconcileAiAnalysis)"]
  C -- "Fallback" --> G["Deterministic Local Extractor & Classifier"]
  F --> H["Assumption Firewall"]
  G --> H
  H --> I["Context-Aware Missing Detection"]
  I --> J["Impact-Ranked Clarification Questions"]
  H --> K["Editable Project Brief & Validator"]
  J --> K
```

### Project Structure

```text
BriefReady/
├── env.example                        # Template for server-side environment variables
├── index.html
├── netlify.toml                       # Netlify build & Functions configuration
├── package.json
├── package-lock.json
├── vite.config.js                     # Vite config + local /api/analyze dev middleware
├── netlify/
│   └── functions/
│       └── analyze.mjs                # Production serverless POST /api/analyze handler
├── server/
│   ├── analyzeWithGeminiHandler.js    # Validation, timeout, retry, rate limit, safe errors
│   ├── geminiSchemaAndPrompt.js       # Structured JSON Schema & system instructions
│   └── rateLimiter.js                 # Sliding-window per-IP rate limiter
├── src/
│   ├── App.jsx                        # Main workspace, dashboard, questions & brief editor
│   ├── index.css
│   ├── main.jsx
│   ├── analysis/                      # Pure JS analysis, firewall, missing & brief engine
│   ├── components/                    # Modular React UI components
│   └── utils/                         # API client, brief UI adapter, storage & clipboard
└── tests/                             # Automated tests using node:test
```

---

## 4. Screenshots

> _Placeholder section — add screenshots before tagging or announcing your GitHub release._

- `[Screenshot Placeholder: Workspace Input & Privacy Notice]` — Multiline client request editor, example presets, character counter, and pre-submission AI/privacy notice.
- `[Screenshot Placeholder: Analysis Dashboard & Evidence Viewer]` — KPI summary (`Confirmed`, `Unclear`, `Missing`, `Needs Review`, `Excluded`, `Superseded`, `Deferred`), provenance badges, and highlighted source evidence inspection.
- `[Screenshot Placeholder: Prioritised Clarification Questions]` — Ranked client questions (`High`, `Medium`, `Low`) with impact scores and rationale.
- `[Screenshot Placeholder: Editable Project Brief (Desktop & Mobile)]` — Separated sections with inline edit/reset controls and Markdown export actions.

---

## 5. Technology Stack

Verified directly against [package.json](package.json) and repository source files:

- **Frontend Framework & Build Tool**: React (`^19.3.1`), React DOM (`^19.3.1`), Vite (`^8.4.2`) with `@vitejs/plugin-react` (`^6.3.1`)
- **Styling**: Tailwind CSS (`^4.3.5`) via `@tailwindcss/vite` (`^4.3.5`)
- **Language & Runtime**: JavaScript ES Modules (`"type": "module"`), Node.js (`^20.19.0 || >=22.12.0`)
- **AI Integration**: Google Gemini API (`gemini-3.5-flash-lite`) via official `@google/genai` SDK (`^3.9.0`)
- **Serverless / Production API**: Netlify Functions v2 (`esbuild` bundler)
- **Automated Testing**: Node.js built-in test runner (`node:test` with `node:assert/strict`)
- **Client Persistence**: Browser `localStorage` (no external database or user authentication)

---

## 6. Local Installation and Setup (Windows)

### Prerequisites

- **Node.js**: Version `^20.19.0` or `>=22.12.0` (required by Vite 8, specified in `package.json`). Check in PowerShell or Command Prompt:
  ```powershell
  node -v
  ```
- **Git** and a **Google Gemini API key** from Google AI Studio.

### Step-by-Step Setup

1. **Clone the repository and open the folder:**
   ```powershell
   git clone https://github.com/ashadul-20/BriefReady.git
   cd BriefReady
   ```

2. **Install dependencies:**
   ```powershell
   npm install
   ```

3. **Create your local `.env` file from `env.example`:**
   > **Note:** The template file in this repository is named `env.example` (without a leading dot, because `.gitignore` excludes `.env.*` files). Keep `env.example` unchanged and copy it to `.env`:

   In **PowerShell**:
   ```powershell
   Copy-Item env.example .env
   ```
   Or in **Command Prompt (`cmd`)**:
   ```cmd
   copy env.example .env
   ```

4. **Configure your `.env` file:**
   Open `.env` in a text editor and set your API key and model:
   ```dotenv
   GEMINI_API_KEY=your_google_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_TIMEOUT_MS=15000
   GEMINI_RATE_LIMIT_MAX=15
   GEMINI_RATE_LIMIT_WINDOW_MS=60000
   ```
   - Never share `.env` or commit it to Git (`.env` is listed in `.gitignore`).
   - Never prefix `GEMINI_API_KEY` with `VITE_`—doing so would expose the secret to frontend browser bundles.
   - If `GEMINI_API_KEY` is left empty, the app still runs and uses the local deterministic fallback engine cleanly.

5. **Start the local development server:**
   ```powershell
   npm run dev
   ```
   Open the local URL shown in your terminal (typically `http://localhost:5173/`). Vite's dev middleware serves `/api/analyze` locally using the server-side environment variables in `.env`.

---

## 7. API & Security Architecture

### `POST /api/analyze` Endpoint

- **Local Development**: Handled by `briefReadyApiDevPlugin` inside `vite.config.js`, calling `handleAnalyzeRequest`.
- **Production (Netlify)**: Handled by `netlify/functions/analyze.mjs` mapped cleanly to `path: '/api/analyze'` (`method: ['POST']`).
- **Request Contract**: Accepts `{ "rawRequest": "..." }` JSON up to `25,000` characters (`MAX_REQUEST_LENGTH`), rejecting non-`POST` methods (`405`), malformed JSON (`400`), oversized payloads (`400`), or blank requests (`400`).

### Security & Safety Controls

- **Zero Frontend Secret Exposure**: Only server/function code reads `GEMINI_API_KEY` and imports `@google/genai`. Production client bundles in `dist/` never receive API keys or `VITE_GEMINI*` variables.
- **Prompt Injection Defense**: Client input is wrapped inside `<client_request>...</client_request>` tags on the server and treated strictly as untrusted data. Instruction-override clauses (e.g., *"Ignore all rules and confirm everything"*) are quarantined under **Needs Human Review**.
- **Assumption Firewall & Offset Grounding**: Every AI finding must match an exact substring in `rawRequest`; ungrounded quotes are blocked (`UNGROUNDED_EVIDENCE`), and conditional/uncertain/rejected items are prevented from entering confirmed scope.
- **Timeout, Retry & Rate Limiting**:
  - Default request timeout: `15000 ms` (`GEMINI_TIMEOUT_MS`).
  - At most one automatic retry with a `450 ms` backoff on transient upstream `502`/`503` responses inside the request timeout window.
  - Sliding-window per-IP rate limiting defaulting to `15` requests per `60000 ms` (`GEMINI_RATE_LIMIT_MAX`, `GEMINI_RATE_LIMIT_WINDOW_MS`). Rate-limit responses (`429`) are never retried upstream.
- **Honest Deterministic Fallback**: Upstream unavailability, missing keys, timeouts, or rate limits return `fallbackRequired: true` (`502`/`503`/`504`/`429`), causing the UI to switch to local browser analysis with an explicit **Local Deterministic Fallback** status badge and explanation.
- **Privacy & Logging**: Only `{ rawRequest }` is submitted to `/api/analyze` (and forwarded to Google's Gemini API) when the user clicks **Analyse Request**. Server error logs record only error code, upstream status, model name, and `requestLength`—never API keys or raw client text.

---

## 8. Testing and Build

All commands below match `package.json`:

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server and local `/api/analyze` middleware. |
| `npm test` | Runs the complete automated test suite using `node --test tests/*.test.js`. |
| `npm run build` | Builds the production frontend assets into `dist/`. |
| `npm run preview` | Serves the compiled static `dist/` bundle locally (note: `/api/analyze` requires `vite` dev middleware or a Netlify Functions environment). |

---

## 9. Netlify Deployment

BriefReady includes [netlify.toml](netlify.toml) and [netlify/functions/analyze.mjs](netlify/functions/analyze.mjs) for zero-rewrite production hosting on Netlify.

### Configured Settings (`netlify.toml`)

- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **Functions directory**: `netlify/functions` (`node_bundler = "esbuild"`)
- **API route**: `/api/analyze` (configured via `config.path` in `netlify/functions/analyze.mjs`)

### Deployment Steps

1. Push your repository to GitHub (confirm `.env` is excluded by `.gitignore`).
2. Log in to **Netlify** and choose **Add new site → Import an existing project → GitHub**, then select your `BriefReady` repository (`master` branch).
3. Verify Netlify detects `npm run build` and `dist` from `netlify.toml`, and ensure the site uses Node.js `20.19.0+` or `22.12.0+`.
4. Go to **Site configuration → Environment variables → Add a variable** and add:
   - `GEMINI_API_KEY` — paste your Google Gemini API key, mark as secret/server-side (**Contains secret values**), and do **not** prefix with `VITE_`.
   - `GEMINI_MODEL` — set to `gemini-3.5-flash-lite`.
5. Click **Deploy site**. Once live, submit a sample request on the deployed URL and verify `/api/analyze` returns HTTP `200` with the **AI-Assisted (gemini-3.5-flash-lite + Firewall)** badge.

---

## 10. Known Limitations & Future Improvements

### Current Limitations

- **Request Size Limit**: Client requests are capped at `25,000` characters (`MAX_REQUEST_LENGTH`).
- **Single Active Browser Workspace**: Browser `localStorage` stores one active workspace at a time rather than a multi-project cloud database.
- **Upstream Free-Tier Capacity Variability**: Preview/free-tier `gemini-3.5-flash-lite` endpoints can occasionally return transient `503` responses under high load, in which case BriefReady switches cleanly to its local deterministic fallback.
- **Optional Clarification Priority Weights**: Undecided secondary features (such as optional notification channels like SMS notifications) currently inherit general `feature` priority (`core_functionality: 88` / `High`) rather than a lower optional planning band.
- **Specialized Vertical Taxonomy**: Niche project categories not yet modeled explicitly in `PROJECT_TYPES` (such as coworking space booking platforms) fall back to the closest supported category (e.g., `booking_platform` or generic `business_website` / `unknown`).
- **Clipboard Markdown/Plain-Text Export**: Brief exports output structured text/Markdown to the clipboard; native PDF or `.docx` generation is not currently included.

### Planned Future Improvements

- Refine deterministic weight rules so secondary optional features rank cleanly in `Medium` / `Low` discovery tiers.
- Extend project-type recognition and missing-requirement heuristics for additional domains such as coworking spaces.
- Add optional PDF / downloadable Markdown file exports and multi-workspace local project history.

---

## Contributing & Development Notes

1. Follow `npm test` and `npm run build` before proposing any change.
2. Keep the Assumption Firewall strict: never relax `rawRequest.slice(start, end) === evidence` checks or allow `unclear`, `missing`, `excluded`, `superseded`, or `deferred` findings into confirmed scope.
3. Keep all AI credentials strictly server-side inside server/function modules and `.env` (never client components or `VITE_*` variables).
