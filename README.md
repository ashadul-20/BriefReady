# BriefReady

**Turn one vague client request into a clear, evidence-linked project brief.**

BriefReady is a deterministic, local-first web application for freelancers, consultants, and agencies. Paste an unstructured client email, chat thread, or discovery note, and BriefReady separates what the client explicitly confirmed from what is unclear, missing, excluded, or contradictory—without inventing requirements or sending client data to external servers.

---

## Problem Being Solved

Early client messages are messy, incomplete, and subjective (*"Make it premium"*, *"maybe add a blog"*, *"deliver in 3 days—actually next month"*). When teams turn vague notes directly into proposals or AI-expanded checklists, unverified assumptions quietly become project commitments.

BriefReady enforces a strict evidence contract:

> **"Every requirement has evidence. Every uncertainty stays visible. Never turn an assumption into an agreement."**

---

## Main Features

- **Verbatim Source Preservation**: Stores the exact original client message (`rawRequest`) with character offsets (`start`, `end`) so every extracted finding maps directly back to `rawRequest.slice(start, end)`.
- **Four-State Requirement Classification**: Classifies extracted items into `confirmed`, `unclear`, `missing`, and `needs_review`, while keeping explicitly rejected items (`"We don't need login"`) strictly in **Client Exclusions**.
- **Context-Aware Missing Detection**: Adapts missing-requirement checks to the detected project type (`portfolio`, `business_website`, `ecommerce`, `dashboard`, `mobile_app`, `web_application`, `api_backend`, or `unknown`), distinguishing physical vs. digital vs. unspecified e-commerce stores and avoiding irrelevant checklists.
- **Impact-Ranked Client Questions**: Generates natural-language clarification questions from `unclear` and `missing` items using fixed deterministic priority weights (`High`, `Medium`, `Low`).
- **Assumption Firewall & Output Validation**: Independently blocks unverified, conditional, subjective, contradictory, uninterpretable, or evidence-mismatched items from entering confirmed scope.
- **Editable Project Brief**: Displays structured brief sections (`Confirmed Project Scope`, `Functional Requirements`, `Payment & Integrations`, `Design Requirements`, `Timeline`, `Budget`, `Responsibilities`, `Deliverables`, `Acceptance Criteria`, `Client Exclusions`, `To Be Confirmed`, `Needs Human Review`). Manual wording edits are labeled **Edited by you**, preserve original generated wording and **Reset**, and cannot alter underlying client evidence or status.
- **One-Click Exports & Local Persistence**: Copy **Full Brief**, **Confirmed Scope**, **Client Questions**, or **Unresolved Checklist** to the clipboard, with automatic `localStorage` workspace persistence.

---

## Technology Stack

- **Frontend**: React (`^19.3.1`), Vite (`^8.4.2`), Tailwind CSS (`^4.3.5` via `@tailwindcss/vite`)
- **Language**: JavaScript ES Modules (`"type": "module"`)
- **Persistence**: Browser `localStorage` (no backend, accounts, or database)
- **Testing**: Node.js built-in test runner (`node:test` + `node:assert/strict`)

---

## System Architecture

BriefReady runs a deterministic, React-independent analysis pipeline in `src/analysis/`:

```text
Original Client Request (rawRequest)
  → 1. Clause Splitter            (src/analysis/splitClauses.js)
  → 2. Requirement Extractor      (src/analysis/extractRequirements.js)
  → 3. Project Classifier         (src/analysis/classifyProject.js)
  → 4. Four-State Classifier      (src/analysis/classifyRequirements.js)
  → 5. Missing Detector           (src/analysis/detectMissingRequirements.js)
  → 6. Question Generator         (src/analysis/generateQuestions.js)
  → 7. Impact Prioritizer         (src/analysis/impactPrioritizer.js)
  → 8. Assumption Firewall        (src/analysis/assumptionFirewall.js)
  → 9. Brief Generator            (src/analysis/generateBrief.js)
  → 10. Output Validator          (src/analysis/validateBrief.js)
```

### Project Structure

```text
BriefReady/
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── src/
│   ├── App.jsx
│   ├── index.css
│   ├── main.jsx
│   ├── analysis/        # Pure JS deterministic analysis engine
│   ├── components/      # Modular React UI components
│   └── utils/           # UI adapter, clipboard, storage, and text helpers
└── tests/               # node:test unit and end-to-end test suites
```

---

## Installation

### Prerequisites

- **Node.js**: `^20.19.0 || >=22.12.0` (Vite 8 requirement; verified on Node `v24.15.0`)
- **npm**: v10+ recommended (verified on npm `11.12.1`)

### Install Dependencies

```bash
npm install
```

---

## Running Locally

Start the Vite development server:

```bash
npm run dev
```

Open the local URL printed in your terminal (typically `http://localhost:5173/`).

Preview the production bundle locally:

```bash
npm run build
npm run preview
```

---

## Running Tests

Run the full automated test suite (`node:test`):

```bash
npm test
```

Build the production bundle:

```bash
npm run build
```

---

## Deployment Instructions

BriefReady compiles into a static single-page bundle (`dist/`) with no server runtime or environment variables required.

### Standard Static Hosting Settings (Netlify / Vercel / Cloudflare Pages)

- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Publish / Output Directory**: `dist`
- **Environment Variables**: None required

Because BriefReady uses local view state rather than URL path routing, no custom rewrite rules or `netlify.toml` are needed.

---

## Privacy Approach

- **100% Client-Side Execution**: All clause splitting, requirement extraction, classification, firewall checks, prioritization, and brief generation run locally in your browser.
- **Zero External Requests**: Client text is never transmitted to third-party APIs, analytics endpoints, or external AI services.
- **Browser-Scoped Persistence**: Saved drafts and edited briefs live solely in your browser's `localStorage` and can be wiped immediately via **Clear Project**.

---

## Known Limitations

- **Rule-Based Lexicon**: Analysis relies on deterministic linguistic patterns rather than an LLM; domain-specific jargon outside the supported patterns is conservatively routed to **Needs Human Review** (`uncertain`) instead of guessing.
- **Single Active Workspace**: `localStorage` persists one active project workspace per browser rather than a multi-project database.
- **Input Size Guard**: Requests are capped at `25,000` characters to keep client-side inspection responsive.
- **Text/Markdown Export Only**: Clipboard exports output structured Markdown/plain text; native PDF export is not included in this release.
