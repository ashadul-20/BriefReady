# BriefReady — Round 3 Final Personal Manual QA Guide

**Local URL:** `http://localhost:8888/`
**Branch:** `master`
**Stack:** React 19 + Vite 8 · Tailwind CSS v4 · Netlify Functions (`/api/analyze`, `/api/reviews`) · Gemini `gemini-3.5-flash-lite` · Netlify Blobs · `localStorage`

> **Test Data & Privacy Rule:** Use **only** disposable dummy data prefixed with `[QA-DUMMY]` (e.g., `[QA-DUMMY] Clinic Conversation`, `[QA-DUMMY] Review Snapshot`). Do not edit or delete any pre-existing saved projects.

---

## Test Group A — Multi-Message Conversation Intelligence

1. Open `http://localhost:8888/` and click **Start New Analysis** (if an analysis is open).
2. Switch from **Single Request** mode to **Conversation** mode.
3. Add at least 4 chronological messages using **Client**, **Developer/Team**, and **Other** speakers (for example:
   - `Client` (`2026-04-01 09:00`): `"We need a clinic website. Patients can view doctors and book appointments."`
   - `Developer/Team` (`2026-04-01 09:05`): `"We could also add an AI symptom checker if you want."`
   - `Client` (`2026-04-01 09:10`): `"Initially we planned SMS reminders, but that decision is replaced: send email confirmations instead."`
   - `Client` (`2026-04-01 09:15`): `"Deliver within two weeks. Actually, deliver next month."`)
4. Edit one message's text and delete a temporary extra message to verify editing and deletion work cleanly.
5. Click **Analyze Request** (or **Analyze Conversation**).
6. Inspect the AI provenance badge (`AI-Assisted (gemini-3.5-flash-lite + Firewall)`).
7. Inspect speaker attribution badges (`Client`, `Developer/Team`, `Message #N`) on the extracted findings.
8. Verify `"email confirmations"` is **Confirmed**, `"SMS reminders"` is **Superseded**, and its replacement points to the email confirmation requirement.
9. Verify the two contradictory deadlines (`"within two weeks"` vs `"next month"`) without explicit replacement wording are flagged as **Needs Review** with a shared conflict ID.
10. Verify the unconfirmed `Developer/Team` suggestion (`"AI symptom checker"`) is **blocked / Needs Review** and **not** promoted to **Confirmed**.
11. Click **Inspect Evidence** on multiple findings and verify exact source quotations and the original-message viewer.
12. Refresh the browser (`F5`) and verify the conversation thread and analysis restore from `localStorage`.

**Expected:**
- Speaker attribution (`Client`, `Developer/Team`, `Other`) and message numbers are retained.
- Explicit client corrections become `Superseded` while unsupported contradictions become `Needs Review`.
- Unconfirmed developer suggestions never enter Confirmed scope.
- Every evidence quote matches its original message text verbatim.
- Conversation state persists across page refresh.

---

## Test Group B — Client Review and Feedback

1. Create or open a disposable analyzed project (name it `[QA-DUMMY] Client Review Test`).
2. Open **View Your Project Brief** and click **Share for Client Review**.
3. Generate the review link and copy **both** the **Public Review Link** (`/?review=...#token=br_pub_...`) and the **Private Owner Key** (`br_own_...`) into a temporary scratchpad (never share secrets publicly).
4. Open the **Public Review Link** in a **fresh Incognito / Private browser window**.
5. Verify the sanitized Project Brief renders without requiring login or account creation, and inspect that **no** raw conversation transcript, Gemini prompt/model internals, or owner key are visible.
6. Submit an **Approve** decision on the review page.
7. Return to the main browser window, create a second disposable review (`[QA-DUMMY] Change Request Test`), open its public link in Incognito, and submit a **Request Changes** decision with a dummy comment (e.g., `"[QA-DUMMY] Please clarify delivery hours."`).
8. Return to the owner application, open the **Client Review** dashboard / owner feedback panel, and retrieve feedback using the **Private Owner Key**.
9. Verify both the approval and the change-request comment appear accurately.
10. Attempt to fetch private owner feedback using only the public token (or without the `x-owner-key` / valid authorization) and confirm it is rejected (`401`/`403`).

**Expected:**
- Public review page shows only the sanitized brief snapshot without an account.
- Approvals and change requests with comments persist via Netlify Blobs.
- Owner feedback retrieval works only with valid owner authorization; public tokens cannot read private owner feedback.
- Expiry and authorization rules remain enforced.

---

## Test Group C — Interactive Project Workspace

1. Open **My Projects** from the left sidebar.
2. Create 2–3 disposable projects (e.g., `[QA-DUMMY] Alpha Bakery`, `[QA-DUMMY] Beta Fitness`, `[QA-DUMMY] Gamma Store`).
3. Open each project and verify each retains its own independent analysis, brief, and counts.
4. Rename `[QA-DUMMY] Alpha Bakery` to `[QA-DUMMY] Alpha Artisan Bakery` and verify only that project's title updates.
5. Test **Search** by project name (`"Artisan"`) and by requirement text inside the active workspace.
6. Test all **seven verdict filters** (`Confirmed`, `Unclear`, `Missing`, `Needs Review`, `Excluded`, `Superseded`, `Deferred`).
7. Combine **Search** + **verdict filters** simultaneously.
8. Inspect requirement counts and the Project Overview / Requirements Distribution donut chart to verify totals match visible items.
9. Delete one disposable project (`[QA-DUMMY] Gamma Store`) and confirm other saved projects (including any pre-existing projects) remain untouched.
10. Refresh the browser (`F5`) and verify renamed/remaining projects persist.

**Expected:**
- Each project maintains independent state.
- Search and all 7 verdict filters work individually and together.
- Counts and chart totals match actual findings.
- Rename and delete affect only the targeted project; legacy workspace data remains intact.

---

## Test Group D — Core Regression Checks

1. **Normal Single Request:** Run the **Photography Portfolio** sample in Single Request mode and verify `Confirmed`, `Unclear`, `Excluded`/`Deferred`, and `Content Ownership` (`I'll provide all photographs`).
2. **Restaurant Website (`Spice Garden`):**
   - Input: `"We need a restaurant website for Spice Garden. Customers can browse the food menu with prices and order food online. Administrators can add, edit, and remove menu items. Online table reservations are not required. Loyalty points may be added in phase two. Customers will pay cash on delivery."`
   - Verify: `Functional Requirements` & `Permissions & Restrictions` both populated; website device/browser question appears; **no** `product_nature` question; `Online table reservations` excluded; `Loyalty points` deferred; no invented restrictions.
3. **Food Delivery Mobile Application:**
   - Input: `"We want to build a food delivery mobile app. Customers should be able to register, browse restaurants, and place food orders. Sign-in method has not been finalized. Push notifications for order confirmations, order status updates and delivery notifications. Restaurant administrators can manage menus and accept orders. Delivery partners can view assigned deliveries and update delivery status. Whether to launch on Android or iOS first has not been decided yet. Customers can pay online, and the payment gateway has not been chosen yet."`
   - Verify: **1** Android/iOS platform question; **1** sign-in method question (`email and password, phone number with OTP, or another method?`); **no** missing push notification question; **1** payment gateway question (`"Which payment gateway would you prefer to integrate?"`); actorless push notifications in `Functional Requirements` only (not `Permissions & Restrictions`).
4. **E-commerce Website (Physical + Digital + Confirmed Online Payment):**
   - Input: `"We need an e-commerce website selling physical printed books and digital ebooks. Customers can browse products, view product descriptions, view product photographs, add items to cart, and place orders. Customers can pay online, while the payment gateway has not been selected yet. Administrators can upload product photographs and manage inventory. The client will provide brand assets. The website must support desktop, tablet, and mobile and work on Chrome, Firefox, Safari, and Edge."`
   - Verify: `view product descriptions` & `view product photographs` in `Functional Requirements` & `Permissions & Restrictions` (**not** `Responsibilities & Assets`); `desktop/tablet/mobile` & `Chrome/Firefox/Safari/Edge` in `Technical / Compatibility Requirements` (**not** `Payment & Integrations`); `Customers can pay online` in `Payment & Integrations`; `"Which payment gateway would you prefer to integrate?"` asked once (**no** `checkout_payment` question); separate `shipping_fulfilment` and `digital_delivery` questions; zero platform/browser questions.
5. **Evidence & Verdicts:** Spot-check `Inspect Evidence` across `Confirmed`, `Unclear`, `Missing`, `Excluded`, `Superseded`, and `Deferred` verdicts to ensure exact source text highlighting.
6. **Desktop & Mobile UX:** Check desktop (`1440×900`) and mobile (`390×844` via DevTools) for sidebar drawer open/close (`Escape`), brief editor alignment, evidence modal positioning, empty states, and 0 console/network errors.
7. **Deterministic Fallback Disclosure (Optional):** Temporarily test offline/unavailable API behavior (or inspect fallback banner when simulated) and verify `Local Deterministic Fallback` is clearly disclosed without claiming Gemini analysis.

---

## Disposable Test Data Cleanup Instructions

After completing your manual QA:
1. Open **My Projects** in `http://localhost:8888/`.
2. Delete only the disposable projects prefixed with `[QA-DUMMY]`:
   - `[QA-DUMMY] Client Review Test`
   - `[QA-DUMMY] Change Request Test`
   - `[QA-DUMMY] Alpha Artisan Bakery`
   - `[QA-DUMMY] Beta Fitness`
3. Local Netlify Blobs emulator data created during local testing lives only inside `.netlify/blobs-serve/` (gitignored) and does not affect production Netlify Blobs.
4. Do **not** delete your real saved projects.
