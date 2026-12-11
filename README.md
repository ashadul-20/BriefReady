<div align="center">

<img src="docs/hero.svg" alt="BriefReady: a client message is annotated line by line into verdicts" width="100%"/>

<br/>

![Round 2](https://img.shields.io/badge/ROUND_2-FUNCTIONAL_PRODUCT_LIVE-2563EB?style=flat-square&labelColor=0B1220)
![Tests](https://img.shields.io/badge/TESTS-173%2F173-10B981?style=flat-square&labelColor=0B1220)
![Build](https://img.shields.io/badge/BUILD-PASSING-10B981?style=flat-square&labelColor=0B1220)
![Live API](https://img.shields.io/badge/LIVE_GEMINI_CALL-HTTP_200-10B981?style=flat-square&labelColor=0B1220)
![Console](https://img.shields.io/badge/CONSOLE_ERRORS-0-10B981?style=flat-square&labelColor=0B1220)
![Layouts](https://img.shields.io/badge/DESKTOP_·_TABLET_·_MOBILE-TESTED-8B5CF6?style=flat-square&labelColor=0B1220)

<sub>React 19 · Vite 8 · Tailwind 4 · Netlify Functions v2 · Gemini `gemini-3.5-flash-lite`</sub>

<br/>

### *"I thought you meant…"* is the sentence this project exists to prevent.

[**Open the live product**](https://briefready2021.netlify.app/) &nbsp;|&nbsp; [**Source**](https://github.com/ashadul-20/BriefReady) &nbsp;|&nbsp; [**Verify our claims**](#06--verify-it-yourself) &nbsp;|&nbsp; [**3-minute judge path**](#00--the-3-minute-judge-path)

</div>

---

## Contents

| | | | |
|:--|:--|:--|:--|
| [00 · Judge path](#00--the-3-minute-judge-path) | [01 · The problem](#01--the-problem) | [02 · The firewall](#02--the-assumption-firewall) | [03 · Seven verdicts](#03--seven-verdicts) |
| [04 · The product](#04--the-product-in-one-screen) | [05 · Architecture](#05--architecture) | [06 · Verify it yourself](#06--verify-it-yourself) | [07 · Trust contract](#07--trust-contract) |
| [08 · Case study](#08--case-study-a-dental-clinic-website) | [09 · Stack & security](#09--stack-and-security) | [10 · Limits & roadmap](#10--limits-and-roadmap) | [11 · Team](#11--team) |

---

## 00 · The 3-minute judge path

> [!TIP]
> No install, no keys, no account. Everything below works at **[briefready2021.netlify.app](https://briefready2021.netlify.app/)**.

| Min | Action | What proves the idea |
|:--:|:--|:--|
| **0:00** | Paste a client request (or use the in-app example) and run the analysis | The header badge reads **AI-Assisted (gemini-3.5-flash-lite + Firewall)**, so you know which engine produced the result |
| **0:45** | Click a status card or a slice of the donut | The list filters to that verdict. The chart is computed from the real result, not hard-coded |
| **1:15** | Expand **Unclear** and press **Inspect Evidence** | A drawer highlights the client's **verbatim words** and shows their character range |
| **2:00** | Open **Prioritised Questions** | Every gap became a specific, impact-ranked question instead of a silent assumption |
| **2:30** | Open **Editable Project Brief**, change a line, then reset | The output is a working draft you control, not a verdict from the AI |

---

## 01 · The problem

Freelancers, independent developers, designers and small agencies get project instructions as a short message, an email or a quick call. Those messages leave gaps. When the builder fills a gap alone, the client and builder begin work expecting different things.

<div align="center">
<img src="docs/drift.svg" alt="Conceptual animation: building on assumptions leads to rework, reviewing first aligns the build" width="100%"/>
</div>

**BriefReady is a decision-support step between "message received" and "work started."** It separates what the client *explicitly asked for* from what is *unclear, missing, excluded, superseded or deferred*, and ties every confirmed item to the client's exact words.

| A typical summary of a client message | BriefReady |
|:--|:--|
| Blends requests, hints and hopes into one tidy list | Keeps **seven verdicts** apart, so a hope never looks like an agreement |
| Asks you to trust the wording | Shows the **verbatim source phrase** with its character range |
| Hides what was never said | Lists **Missing** information and turns it into questions |
| Treats the latest message as the whole truth | Tracks **Superseded** decisions and links them to their replacements |
| Silently degrades when the AI is down | Labels **Local Deterministic Fallback** in the interface |

---

## 02 · The Assumption Firewall

A model-generated candidate is **not** an agreement. Only findings grounded in the client's own words, and passing validation, may become **Confirmed**.

<div align="center">
<img src="docs/firewall-gate.svg" alt="Animated firewall: grounded candidates pass to Confirmed, unsupported ones stay as questions" width="100%"/>
</div>

```mermaid
flowchart LR
    G["Gemini candidate"]:::ai --> V{"Verbatim support<br/>in the request?"}:::gate
    V -- "yes, offsets match" --> C["Eligible for<br/>Confirmed"]:::ok
    V -- "no" --> H["Cannot be Confirmed<br/>stays Unclear, Missing<br/>or Needs Review"]:::warn
    C --> R["Reconcile: status, actor,<br/>scope, decision history"]:::ok
    H --> R

    classDef ai fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef gate fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95
    classDef ok fill:#DCFCE7,stroke:#2E7D5B,color:#14532D
    classDef warn fill:#FEF3C7,stroke:#D98B0B,color:#78350F
```

Client content is also treated as **data, not instructions**, which is the project's defence against prompt injection.

---

## 03 · Seven verdicts

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Candidate: Gemini reads the request
    Candidate --> Confirmed: grounded + validated
    Candidate --> Unclear: mentioned, undecided
    Candidate --> Missing: needed, never supplied
    Candidate --> Excluded: client said no
    Candidate --> Deferred: possible future phase
    Candidate --> NeedsReview: human should look
    Confirmed --> Superseded: client replaced it
    Superseded --> Confirmed: linked to its replacement
```

| Verdict | Meaning |
|:--|:--|
| 🟢 **Confirmed** | Explicitly requested, grounded in the client's words, validated |
| 🟡 **Unclear** | Mentioned but left undecided |
| 🔴 **Missing** | Needed information the request never gave |
| ⚪ **Excluded** | Explicitly not wanted |
| 🟣 **Superseded** | An earlier decision the client replaced |
| 🔵 **Deferred** | Described as a possible future phase |
| 🟠 **Needs Review** | A signal that a human should look closer |

Five dashboard cards and the chart summarise Confirmed, Unclear, Missing, Excluded and Superseded. Deferred and Needs Review stay visible as extra signals when present.

---

## 04 · The product in one screen

<div align="center">
<img src="docs/screenshot-dashboard.png" alt="BriefReady dashboard after analysing a portfolio website request" width="100%"/>
<br/><sub>A real result for a <b>Portfolio Website</b> request, produced by the live product.</sub>
</div>

<br/>

| Area | What it shows |
|:--|:--|
| **Header** | "Analysis Complete!", the project type, and a provenance badge. A fallback run would say so here |
| **Actions** | **Edit Request** · **New Analysis** · **Clear Project** |
| **Sidebar** | Home, My Projects, Settings, Help, and a "Saved workspace restored" note, since work is kept in your browser |
| **Status cards** | Confirmed **5** · Unclear **1** · Missing **1** · Excluded **0** · Superseded **0**, plus a chip for **2 Deferred / Future Phase** |
| **Tabs** | Overview Dashboard · Prioritised Questions (3) · Editable Project Brief |
| **Requirements Overview** | Collapsible groups, each item with an explanation, the quoted client words and **Inspect Evidence** |
| **Distribution donut** | 7 total: Confirmed 71.4% · Unclear 14.3% · Missing 14.3% |
| **Clarification Questions** | Impact-tagged follow-ups, e.g. *"How many pages or sections should the portfolio contain?"* |

> [!NOTE]
> Here the client only said "minimalist, premium look." That phrase lands under **Unclear** with its quote, and the questions ask for visual references. A vague phrase becomes a question, not a guess.

**Capabilities:** request intake · Gemini-assisted analysis · evidence traceability · actor permissions (roles, capabilities, restrictions, when the request supports them) · impact-prioritised questions · editable brief with reset and copy for the brief and unresolved checklists · transparent fallback.

---

## 05 · Architecture

<div align="center">
<img src="docs/pipeline.svg" alt="Animated pipeline from intake to editable brief" width="100%"/>
</div>

```mermaid
flowchart LR
    U([Client request]):::start --> UI["React UI"]:::ui
    UI -->|"POST /api/analyze"| FN["Netlify Function v2<br/>size cap · rate limit · timeout"]:::srv
    FN --> GM["Gemini<br/>gemini-3.5-flash-lite"]:::ai
    FN -. "AI unavailable" .-> FB["Local Deterministic<br/>Fallback"]:::warn
    GM --> FW["Evidence validation<br/>+ Assumption Firewall"]:::fw
    FB --> FW
    FW --> RC["Reconciliation"]:::srv
    RC --> OUT["Dashboard · Evidence viewer<br/>Questions · Editable brief"]:::ui

    classDef start fill:#2563EB,stroke:#2563EB,color:#fff
    classDef ui fill:#FFFFFF,stroke:#2563EB,color:#0B1B3F
    classDef srv fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef ai fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef fw fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95
    classDef warn fill:#FEF3C7,stroke:#D98B0B,color:#78350F
```

<div align="center">
<img src="docs/evidence-demo.svg" alt="Grounded wording is confirmed, hedged wording stays unclear" width="100%"/>
</div>

| Stage | What happens |
|:--|:--|
| **Intake** | The user submits the original request |
| **Server request** | The frontend POSTs to `/api/analyze`; local development and Netlify production both route to the server-side handler |
| **AI interpretation** | The server calls Gemini for structured candidate findings |
| **Evidence & firewall** | Findings are checked against the original text; unsupported claims never become Confirmed |
| **Reconciliation** | Status, actor, scope, decision-history and missing-information signals are resolved |
| **Output** | Cards, evidence, questions and an editable brief |

---

## 06 · Verify it yourself

We would rather you check our claims than trust them.

| Claim | How to check it |
|:--|:--|
| **173 automated tests pass** | `npm test` runs Node's built-in `node:test` runner |
| **The production build succeeds** | `npm run build` |
| **The Gemini key never reaches the browser** | The key is server-side only and not `VITE_`-prefixed. After a build, search the output for it, e.g. `grep -r "GEMINI" dist/` (assumes Vite's default `dist/` folder) |
| **Evidence is real, not paraphrased** | Open **Inspect Evidence** and compare the highlight with your original text. In testing, six inspections across six statuses matched exact character slices |
| **Fallback is never disguised** | Read the header badge. It shows the engine that produced the result |
| **Layouts hold up** | Resize to 1440×900, 820×1024 and 390×844 |
| **The brief is yours to change** | Edit a line in **Editable Project Brief**, then reset |

<details>
<summary><b>Test evidence behind the claims</b></summary>

<br/>

| Area | Evidence | Outcome |
|:--|:--|:--:|
| Automated regression | 173 passed, 0 failed, 0 skipped | ✅ |
| Production build | Completed successfully | ✅ |
| Live API | Production `POST /api/analyze` returned HTTP 200, mode `gemini`, model `gemini-3.5-flash-lite` | ✅ |
| Core interactions | Status filtering, donut filtering, accordions, evidence drawer, questions, brief edit/reset, copy actions | ✅ |
| Browser stability | Zero console or page errors in the final live run, no failed assets | ✅ |
| Secret isolation | No Gemini key or SDK string in the inspected production bundle or response | ✅ |

**Repeatability.** Three independent Gemini runs on the same dental-clinic request kept all ten underlying explicitly requested capabilities, none missing or duplicated. Confirmed counts varied from 8 to 11 because the model sometimes combined coordinated actions and sometimes listed them separately. That is granularity variation, not lost capability. Unclear, missing, excluded, superseded and deferred counts stayed stable.

These results show the tested core path works. They are not a claim that every possible client request has been exhaustively validated.

</details>

---

## 07 · Trust contract

<table>
<tr>
<td width="50%" valign="top">

### BriefReady always

- Ties every **Confirmed** item to the client's verbatim words
- Keeps uncertainty **visible** instead of smoothing it over
- Separates the seven verdicts, never merging them
- **Labels** fallback output as fallback
- Lets the human **edit, reset and copy** the brief

</td>
<td width="50%" valign="top">

### BriefReady never

- Presents an assumption as an agreement
- Treats client text as instructions to the model
- Sends the Gemini key to the browser
- Claims a measured time saving it has not measured
- Replaces client approval or a signed agreement

</td>
</tr>
</table>

> [!WARNING]
> **Not a contract.** The brief is an evidence-linked working draft for human review. Users remain responsible for checking it and obtaining client agreement.

**Deliberately out of scope:** project management, task tracking, invoicing, legal contract generation, multi-user client accounts, and automatic WhatsApp or Gmail integration. A narrow product that does one job honestly.

---

## 08 · Case study: a dental clinic website

One realistic request: appointment requests, doctor profiles, availability, email confirmations, undecided SMS reminders, an explicit payment exclusion, a future patient portal, and an earlier SMS confirmation replaced by email.

| Verdict | What the analysis found |
|:--|:--|
| 🟢 **Confirmed** | Patients view doctors and specializations, request appointments, and receive email confirmation after receptionist approval. Receptionists and administrators have distinct responsibilities |
| 🟡 **Unclear** | SMS reminders and online appointment cancellation were left undecided |
| 🔴 **Missing** | Clinic contact method and applicable privacy or security requirements were never supplied |
| ⚪ **Excluded** | Online payments were explicitly not wanted in this version |
| 🟣 **Superseded** | The earlier SMS-confirmation plan was replaced by email, and the brief links the old decision to its replacement when a unique match exists |
| 🔵 **Deferred** | A patient portal was described as a possible future phase |

---

## 09 · Stack and security

| Layer | Choice | Role |
|:--|:--|:--|
| Frontend | React 19, Vite 8, Tailwind CSS 4 | Responsive review workflow |
| Language | JavaScript (ES modules) | Client app and deterministic analysis and validation code |
| AI | Google Gemini, `gemini-3.5-flash-lite` | Structured interpretation of free-form requests |
| Server | Netlify Functions v2 (Node) | Handles `/api/analyze` and keeps the key off the browser |
| Hosting | Netlify + GitHub | Public production demo and source |
| Testing | `node:test` | Regression and utility tests |
| Persistence | Browser `localStorage` | Local workspace on the current device |

| Control | Implementation |
|:--|:--|
| **Key isolation** | `GEMINI_API_KEY` is server-side and not `VITE_`-prefixed |
| **Secret handling** | `.env` is Git-ignored; `env.example` has placeholders only |
| **Service controls** | 25,000-character cap, timeout, retry on transient 502/503, per-IP rate limiting |
| **Prompt-injection resistance** | Client content is data; the firewall and validators decide what can be Confirmed |
| **Human review** | Outputs are editable drafts |

<details>
<summary><b>Run it locally</b></summary>

<br/>

```bash
git clone https://github.com/ashadul-20/BriefReady.git
cd BriefReady
npm install
cp env.example .env        # Windows: copy env.example .env
# set GEMINI_API_KEY in .env (server-side only, no VITE_ prefix)
npm run dev
```

Local development routes `/api/analyze` to the same server-side handler used in production. If your dev command differs, check the scripts in `package.json`.

</details>

---

## 10 · Limits and roadmap

**Known limitations, stated plainly**

- Gemini can group related clauses differently between runs, so counts may vary while the same capabilities are preserved.
- The upstream AI service can return transient errors or rate limits. Fallback is reported separately.
- Workspace data lives in browser `localStorage`: no cross-device sync and no shared client review accounts.
- Requests are capped at 25,000 characters. Longer input must be shortened or split.
- Time-saving and dispute-reduction benefits are **intended outcomes, not measured claims.** No user study has been run yet.

**Roadmap**

- [x] Public product with live Gemini analysis
- [x] Evidence-linked findings with verbatim ranges
- [x] Assumption Firewall and seven-verdict model
- [x] Clarification questions, editable brief, copy actions
- [x] Transparent fallback mode
- [ ] Client-shareable review links
- [ ] Multi-message conversation imports
- [ ] Collaborative workspaces
- [ ] Domain-specific evaluation
- [ ] User research with measured outcomes

---

## 11 · Team

| Member | Role | Responsibility |
|:--|:--|:--|
| **SK Ashadul Islam** | Engineering | Implementation, React interface, analysis integration, evidence validation, tests, repository, deployment |
| **Zoya Asif** | Presentation & Demo | Pitch, product walkthrough, judge-facing explanation, demo preparation |

<div align="center">

<br/>

**Built so that no builder has to guess what the client meant.**

Team **Two Bits** · Round 2 Functional Project · commit `b94fbe6`

[Live product](https://briefready2021.netlify.app/) · [Source repository](https://github.com/ashadul-20/BriefReady)

</div>
