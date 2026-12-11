<div align="center">

<img src="docs/banner.svg" alt="BriefReady: turn vague client requests into clear, evidence-linked project briefs" width="100%"/>

<br/>

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Gemini](https://img.shields.io/badge/Google_Gemini-gemini--3.5--flash--lite-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://aistudio.google.com/)
[![Netlify](https://img.shields.io/badge/Netlify-Functions_v2-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://www.netlify.com/)

![Round](https://img.shields.io/badge/Round_2-functional_product_live-2563EB?style=flat-square)
![Tests](https://img.shields.io/badge/tests-173%2F173_passing-2E7D5B?style=flat-square)
![Build](https://img.shields.io/badge/production_build-passing-2E7D5B?style=flat-square)
![Console](https://img.shields.io/badge/console_errors_in_final_live_test-0-0284C7?style=flat-square)
![Responsive](https://img.shields.io/badge/desktop_·_tablet_·_mobile-tested-7C3AED?style=flat-square)
![Team](https://img.shields.io/badge/team-Two_Bits-D98B0B?style=flat-square)

### Paste a vague client message. Get back what was actually agreed, with proof.

[**🚀 Open the live demo**](https://briefready2021.netlify.app/) &nbsp;·&nbsp; [**⚡ 60-second tour**](#-try-it-in-60-seconds) &nbsp;·&nbsp; [**🛡️ Assumption Firewall**](#️-the-assumption-firewall) &nbsp;·&nbsp; [**🧭 Architecture**](#-architecture) &nbsp;·&nbsp; [**🧪 Verification**](#-verification-evidence)

</div>

---

## 💡 The pitch

Freelancers and small agencies get project instructions as a short message, an email, or a quick call. Those messages leave gaps. When the builder silently fills a gap with a guess, the client and builder start work expecting different things, and the result is **rework, delays, and scope disputes**.

```text
Vague request  →  Silent guess  →  Mismatch  →  Rework and dispute
```

**BriefReady sits between "message received" and "work started".** It reads the request and sorts every finding into what was *explicitly requested* versus what is *unclear, missing, excluded, superseded, or deferred*. Every confirmed requirement points back to the client's exact words.

<div align="center">
<img src="docs/pipeline.svg" alt="Animated pipeline from intake to editable brief" width="100%"/>
</div>

> [!IMPORTANT]
> **Core design rule:** every confirmed requirement must be supported by client evidence. Uncertainty stays visible. Assumptions are never presented as agreements.

<div align="center">
<img src="docs/screenshot-dashboard.png" alt="BriefReady dashboard after analysing a portfolio website request: status cards, requirements overview, distribution donut, and clarification questions" width="100%"/>
<br/><sub><b>The live dashboard</b> after analysing a portfolio-website request, badge reading "AI-Assisted (gemini-3.5-flash-lite + Firewall)".</sub>
</div>

---

## ⚡ Try it in 60 seconds

> [!TIP]
> **Nothing to install.** The product is live at **[briefready2021.netlify.app](https://briefready2021.netlify.app/)**. Open it in any browser.

| # | Do this | You will see |
|:--:|:--|:--|
| **1** | Paste a client request, or use the in-app example if shown | The original request stays available the whole time |
| **2** | Run the analysis | Status cards and a **Requirements Distribution** chart built from the real result |
| **3** | Click a status card or a donut slice | The list filters to that status only |
| **4** | Expand a requirement group and choose **Inspect Evidence** | A drawer that highlights the **verbatim source phrase** and its character range |
| **5** | Open **Clarification Questions** | Questions generated from unresolved items, ranked by impact |
| **6** | Open the **Editable Project Brief** | Edit the wording, reset your edits, and copy the brief or the unresolved checklists |

<div align="center">
<img src="docs/evidence-demo.svg" alt="Animated example: a grounded finding is confirmed, a hedged one stays unclear" width="100%"/>
<br/><sub>Illustration of the idea: grounded wording can be confirmed, hedged wording stays a question.</sub>
</div>

---

## 🖥️ A tour of the dashboard

The screenshot above is a real result for a **Portfolio Website** request. Here is how to read it.

| Area | What it shows |
|:--|:--|
| **Header** | "Analysis Complete!" with the project type, plus a provenance badge: **AI-Assisted (gemini-3.5-flash-lite + Firewall)**. A fallback run would say so here instead |
| **Header actions** | **Edit Request** (change the original text), **New Analysis**, and **Clear Project** |
| **Sidebar** | Home, My Projects, Settings, Help, and a "Saved workspace restored" note, since work is kept in your browser |
| **Status cards** | Confirmed **5**, Unclear **1**, Missing **1**, Excluded **0**, Superseded **0**, with a separate chip for **2 Deferred / Future Phase** |
| **Tabs** | **Overview Dashboard** · **Prioritised Questions (3)** · **Editable Project Brief** |
| **Requirements Overview** | Collapsible groups per status. Each item has a one-line explanation, the client's quoted words, and an **Inspect Evidence** link |
| **Requirements Distribution** | A donut built from the real result: 7 total, Confirmed 71.4%, Unclear 14.3%, Missing 14.3% |
| **Clarification Questions** | Specific follow-ups with an impact tag (for example *Medium Impact*), such as "How many pages or sections should the portfolio contain?" |

> [!NOTE]
> In this run the client only said they wanted a "minimalist, premium look", so that item sits under **Unclear** with its quote, and the questions ask what visual references would define it. That is the product working as intended: a vague phrase becomes a question, not a silent assumption.

---

## 🧩 What you can do

| Capability | What the user sees | Why it matters |
|:--|:--|:--|
| **Request intake** | Paste text, load an example, submit | One clear starting point |
| **AI-assisted analysis** | Gemini produces structured candidate findings through a server-side endpoint | Handles natural client language without treating every suggestion as agreement |
| **Evidence traceability** | Verbatim source phrase with its character range | Anyone can verify where a finding came from |
| **Requirement status model** | Confirmed, Unclear, Missing, Excluded, Superseded, Deferred, Needs Review | Decisions and uncertainty stay separate |
| **Actor permissions** | Roles, capabilities, and restrictions, when the request supports them | Makes "who can do what" visible |
| **Clarification questions** | Impact-prioritised questions from unresolved items | Turns gaps into specific follow-ups |
| **Editable project brief** | Edit, reset, copy the brief or unresolved checklists | A practical draft to refine and share |
| **Transparent fallback** | Shows **Local Deterministic Fallback** when Gemini is unavailable | Fallback output is never passed off as AI-assisted |

### 🏷️ The status language

| Status | Meaning |
|:--|:--|
| 🟢 **Confirmed** | Explicitly requested, grounded in the client's words, passed validation |
| 🟡 **Unclear** | Mentioned but left undecided |
| 🔴 **Missing** | Needed information the request never supplied |
| ⚪ **Excluded** | The client said they do **not** want it |
| 🟣 **Superseded** | An earlier decision the client replaced with a newer one |
| 🔵 **Deferred** | Described as a possible future phase, not current scope |
| 🟠 **Needs Review** | A signal that a human should look closer |

The five dashboard cards and the chart summarise Confirmed, Unclear, Missing, Excluded, and Superseded. Deferred and Needs Review stay visible as extra signals when present. All counts are calculated from the actual result data.

---

## 🛡️ The Assumption Firewall

This is the central safeguard. A model-generated candidate is **not** an agreement.

```mermaid
flowchart LR
    G["Gemini candidate<br/>finding"]:::ai --> V{"Quote found in<br/>the original request?"}:::decide
    V -- "yes, offsets match" --> OK["Eligible for<br/>Confirmed"]:::ok
    V -- "no support" --> NO["Cannot become<br/>Confirmed"]:::warn
    OK --> R["Reconcile status, actor,<br/>scope, decision history"]:::ok
    NO --> R2["Stays Unclear, Missing<br/>or Needs Review"]:::warn

    classDef ai fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef decide fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95
    classDef ok fill:#DCFCE7,stroke:#2E7D5B,color:#14532D
    classDef warn fill:#FEF3C7,stroke:#D98B0B,color:#78350F
```

- **Evidence before confirmation.** Confirmed scope must be grounded in the client's own words.
- **Decisions never blur.** Unclear, missing, excluded, superseded, and deferred items stay separate instead of being quietly promoted into scope.
- **Client text is data, not instructions.** This is the project's defence against prompt injection.
- **Honest provenance.** The UI tells you whether a result is Gemini-assisted or a local fallback.

---

## 🧭 Architecture

```mermaid
flowchart LR
    U([Client request]):::start --> UI["React UI<br/>Request intake"]:::ui
    UI -->|"POST /api/analyze"| FN["Netlify Function v2<br/>server-side handler"]:::srv
    FN --> GM["Gemini<br/>gemini-3.5-flash-lite"]:::ai
    GM --> VAL["Evidence validation<br/>+ Assumption Firewall"]:::fw
    FN -. "AI unavailable" .-> FB["Local Deterministic<br/>Fallback"]:::warn
    FB --> VAL
    VAL --> REC["Reconciliation<br/>status · actor · scope · history"]:::srv
    REC --> OUT

    subgraph OUT ["What the user gets"]
      D["Dashboard<br/>+ distribution chart"]:::ui
      E["Evidence viewer"]:::ui
      Q["Clarification questions"]:::ui
      B["Editable project brief"]:::ui
    end

    classDef start fill:#2563EB,stroke:#2563EB,color:#fff
    classDef ui fill:#FFFFFF,stroke:#2563EB,color:#0B1B3F
    classDef srv fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef ai fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef fw fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95
    classDef warn fill:#FEF3C7,stroke:#D98B0B,color:#78350F
```

<details>
<summary><b>🔁 One request, step by step (sequence diagram)</b></summary>

<br/>

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as React UI
    participant API as /api/analyze (Netlify)
    participant AI as Gemini
    participant FW as Validation + Firewall

    User->>UI: Paste client request
    UI->>API: POST request text
    API->>API: Size cap, rate limit, timeout
    API->>AI: Structured analysis prompt
    alt Gemini responds
        AI-->>API: Candidate findings
    else transient 502/503
        API->>AI: Retry
    else still unavailable
        API-->>UI: Deterministic fallback, clearly labelled
    end
    API->>FW: Check findings against the original text
    FW-->>UI: Reconciled, evidence-linked result
    UI-->>User: Cards, chart, evidence, questions, brief
```

</details>

| Stage | What happens |
|:--|:--|
| **1. Intake** | The user submits the original request from the React interface |
| **2. Server request** | The frontend POSTs to `/api/analyze`; local development and Netlify production both route to the server-side handler |
| **3. AI interpretation** | The server calls Gemini (`gemini-3.5-flash-lite`) for structured candidate findings |
| **4. Evidence and firewall** | Findings are checked against the original request; unsupported claims never become Confirmed |
| **5. Reconciliation** | Status, actor, scope, decision-history, and missing-information signals are resolved by existing rules |
| **6. User output** | Status cards, evidence inspection, clarification questions, and an editable brief |

---

## 🦷 Worked scenario: a dental clinic website

The live end-to-end check used one realistic request. It mentioned appointment requests, doctor profiles, availability, email confirmations, undecided SMS reminders, an explicit payment exclusion, a future patient portal, and an earlier SMS confirmation that was replaced by email.

| Status | Example from the scenario |
|:--|:--|
| 🟢 **Confirmed** | Patients view doctors and specializations, request appointments, and get email confirmation after receptionist approval. Receptionists and administrators have distinct responsibilities |
| 🟡 **Unclear** | SMS reminders and online appointment cancellation were left undecided |
| 🔴 **Missing** | Information the request never gave, such as the clinic contact method and applicable privacy or security requirements |
| ⚪ **Excluded** | Online payments were explicitly not wanted in this version |
| 🟣 **Superseded** | The earlier SMS-confirmation plan was replaced by email; the brief links the old decision to its replacement when a unique match exists |
| 🔵 **Deferred** | A patient portal was described as a possible future phase |

Six evidence inspections (confirmed, permission, unclear, excluded, superseded, deferred) matched the exact character slices of the original request.

---

## 🧪 Verification evidence

<div align="center">

| 🧬 Automated tests | 🏗️ Production build | 🌐 Live Gemini call | 🧯 Browser errors |
|:--:|:--:|:--:|:--:|
| **173 / 173** passed | **PASS** | **HTTP 200** | **0** in final live test |

</div>

| Area | Evidence | Outcome |
|:--|:--|:--:|
| Automated regression | `npm test`: 173 passed, 0 failed, 0 skipped | ✅ |
| Production build | `npm run build` completed successfully | ✅ |
| Live API | Production `POST /api/analyze` returned HTTP 200 with mode `gemini` and model `gemini-3.5-flash-lite` | ✅ |
| Responsive layouts | Desktop 1440×900, tablet 820×1024, mobile 390×844 | ✅ |
| Core interactions | Status filtering, donut filtering, accordions, evidence drawer, questions, brief edit/reset, copy actions | ✅ |
| Evidence offsets | Inspected quotes matched exact slices of the submitted request in tested scenarios | ✅ |
| Browser stability | Zero console or page errors, no failed assets in that run | ✅ |
| Secret isolation | No Gemini key or SDK string found in the inspected production bundle or analysis response | ✅ |

<details>
<summary><b>📊 Repeatability: why confirmed counts moved between 8 and 11</b></summary>

<br/>

Three independent Gemini runs on the same dental-clinic request kept **all ten** underlying explicitly requested capabilities, with none missing or duplicated. Confirmed-item counts varied from 8 to 11 because the model sometimes combined coordinated actions and sometimes listed them separately. In one run the project-level website label was also emitted as a finding. Unclear, missing, excluded, superseded, and deferred counts stayed stable.

This is **granularity variation, not lost capability**. These results show the tested core path works; they are not a claim that every possible client request has been exhaustively validated.

</details>

---

## 🧰 Tech stack

| Layer | Choice | Role |
|:--|:--|:--|
| **Frontend** | React 19, Vite 8, Tailwind CSS 4 | Responsive interface and review workflow |
| **Language** | JavaScript (ES modules) | Client app plus deterministic analysis and validation code |
| **AI** | Google Gemini API, `gemini-3.5-flash-lite` | Structured interpretation of free-form requests |
| **Server** | Netlify Functions v2 (Node handler) | Receives `/api/analyze`, calls Gemini without exposing the key |
| **Hosting** | Netlify + GitHub | Public production demo and source |
| **Testing** | Node's built-in `node:test` runner | Regression and utility tests |
| **Persistence** | Browser `localStorage` | Local workspace data on the current device |

---

## 🔒 Security and responsible handling

| Control | How |
|:--|:--|
| **API-key isolation** | `GEMINI_API_KEY` lives server-side and is not prefixed with `VITE_`, so it is never meant for the browser |
| **Secret handling** | `.env` is Git-ignored; `env.example` holds placeholders only |
| **Input and service controls** | 25,000-character request cap, timeout, retry on transient 502/503, per-IP rate limiting |
| **Prompt-injection resistance** | Client content is treated as request data; the firewall and validators decide what can become Confirmed |
| **Human review** | Outputs are editable drafts. The user checks the brief and obtains client agreement |

> [!WARNING]
> **Not a contract.** The brief is an evidence-linked working draft for human review. It does not replace client approval, professional judgement, or a signed legal agreement.

---

## 🛠️ Run it locally

```bash
git clone https://github.com/ashadul-20/BriefReady.git
cd BriefReady
npm install
cp env.example .env        # Windows: copy env.example .env
# set GEMINI_API_KEY in .env (server-side only, no VITE_ prefix)
npm run dev
```

```bash
npm test          # 173 automated tests
npm run build     # production build
```

> Local development routes `/api/analyze` to the same server-side handler used in production. If your dev command differs, check `package.json` scripts.

---

## ⚠️ Known limitations

- Gemini can group related clauses differently between runs, so counts may vary while the same capabilities are preserved.
- The upstream AI service can return transient errors or rate limits. Deterministic fallback is reported separately.
- The workspace uses browser `localStorage`: no cross-device sync, no shared client review accounts.
- Requests are capped at 25,000 characters. Longer input must be shortened or split.
- Time-saving and dispute-reduction benefits are **intended outcomes, not measured claims**. No user study has been run yet.

## 🗺️ Roadmap

- [x] Public, browser-accessible product with live Gemini analysis
- [x] Evidence-linked findings with verbatim ranges
- [x] Assumption Firewall and seven-status model
- [x] Clarification questions, editable brief, copy actions
- [x] Transparent fallback mode
- [ ] Client-shareable review links
- [ ] Multi-message conversation imports
- [ ] Collaborative workspaces
- [ ] Domain-specific evaluation
- [ ] User research with measured outcomes

**Out of scope by design:** project management, task tracking, invoicing, legal contract generation, multi-user client accounts, and automatic WhatsApp or Gmail integrations.

---

## ❓ FAQ

<details>
<summary><b>Does it write the contract for me?</b></summary>
<br/>No. It produces a working draft to review. You still need client approval and, where relevant, a proper agreement.
</details>

<details>
<summary><b>What if Gemini is down?</b></summary>
<br/>The app switches to a deterministic local fallback and labels it as such, so you always know which kind of result you are reading.
</details>

<details>
<summary><b>Why can the counts differ between two runs of the same request?</b></summary>
<br/>The model sometimes combines related actions into one finding and sometimes splits them. In testing, the underlying capabilities were preserved every time.
</details>

<details>
<summary><b>Is my request stored in the cloud?</b></summary>
<br/>Workspace data is kept in your browser's <code>localStorage</code>. The request text is sent to the server function and on to Gemini for analysis.
</details>

---

## 👥 Team Two Bits

| Member | Role | Responsibility |
|:--|:--|:--|
| **SK Ashadul Islam** | Engineering | Implementation, React interface, analysis integration, evidence validation, tests, repository and deployment |
| **Zoya Asif** | Presentation & Demo | Pitch, product walkthrough, judge-facing explanation, demo preparation |

<div align="center">

### Built so that no builder has to guess what the client meant.

**Round 2 Functional Project** · [Live demo](https://briefready2021.netlify.app/) · [Source](https://github.com/ashadul-20/BriefReady) · commit `b94fbe6`

<sub>If BriefReady saves you a scope dispute, a ⭐ on the repository is a small and welcome thank you.</sub>

</div>
