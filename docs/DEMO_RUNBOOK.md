# CareNexus demo runbook

A 20–30 minute walkthrough of the onboarding, consent, clinical and administration flows. It uses the seeded
synthetic accounts and the redesigned UI.

> **Synthetic data only.** CareNexus is a proof of concept. It is **not** HIPAA compliant and must never hold real
> patient information. Every person, organization and document in the seed is fictional.

## Before you start

1. Start Medplum and bootstrap it (README §13). Then run the API and web app (README §6). Seed with a known
   password:
   ```bash
   SEED_PASSWORD='<your demo password>' npm run seed -w apps/api
   ```
2. Open the web app (`http://localhost:5173` by default). Check that **Admin → System health** shows every service
   as *Healthy*.
3. Optional: in a second tab, open the standalone Medplum admin app (`http://localhost:3100` with the local Medplum
   stack) to show the FHIR resources behind each step. CareNexus itself never calls Medplum from the browser.
4. Tips:
   - **Ctrl/⌘ + K** opens the command palette in any portal.
   - The sun/moon button switches between light, dark and system themes.
   - To switch roles, use the user menu (bottom of the sidebar) → **Sign out**.

| Account | Role | Seeded state |
|---|---|---|
| `coordinator@carenexus.test` | Care coordinator | |
| `clinician@carenexus.test` | Clinician (Dr Synthetic Ada) | On Alex's care team |
| `clinician2@carenexus.test` | Clinician (Dr Synthetic Ben) | No patients |
| `admin@carenexus.test` | Administrator | |
| `patient.alex@carenexus.test` | Patient | Active, has a care plan |
| `patient.blair@carenexus.test` | Patient | Awaiting identity review |
| `patient.drew@carenexus.test` | Patient | Consent pending |
| `patient.emery@carenexus.test` | Patient | Entering personal information |

## 1. Patient onboarding journey (≈5 min)

1. **Emery (patient)**: sign in.
   - The home page *is* the onboarding journey. It shows "Step 3 of 7: Personal information · Part 1 of 3".
   - The **What happens next** panel says it is the patient's turn.
   - On a phone-width window, the stepper collapses to a progress bar with **All steps**.
   - Point out that progress is saved after each part, and that the server, not the browser, controls each stage.
2. **Coordinator**: sign in. The dashboard's **Onboarding pipeline** shows real counts per stage.
   - Select **In identity review**. The queue opens filtered (the URL carries `?filter=AWAITING_REVIEW`).
3. Open **Blair Synthetic**. This is the review workspace:
   - The submitted information, in readable labels.
   - **Activation readiness**: email ✓, information ✓, identity review, required consent "0 of 2 accepted".
   - The **History** timeline.
   - The decision panel: **Approve review** (primary), **Request corrections**, and a separated **Reject**.
     Rejecting or requesting corrections asks for a reason.
4. Select **Approve review**. The case moves to *Consent pending*, and the checklist updates.
5. **Drew (patient)**: sign in. Drew is at "Step 5 of 7: Consent".
   - The page counts the required documents left to review.
   - Optional documents have equally weighted **I agree** / **Decline** buttons. Nothing is preselected.
   - Accept the two required documents. The journey moves to *Ready for activation*, and the panel says the
     coordinator acts next.
6. **Coordinator**: open Drew's case. All four readiness checks are green.
   - Select **Activate patient**, then confirm in the dialog. The server performs the activation, and the FHIR
     Patient is created through the outbox.
7. In the patient's **Care team** tab, select **Assign**.
   - The searchable list marks people already on the team.
   - Choose a clinician, pick a responsibility, give a reason, then **Assign**.
   - Optional: show the new `CareTeam` resource in Medplum.

## 2. Clinical care (≈6 min)

1. **Clinician (Ada)**: the dashboard shows assigned patients, active plans, open care-team tasks and plans by
   status. All counts are real.
2. Open **Care plans → Synthetic blood pressure self-management**.
   - Tasks are grouped by what to do next: Overdue, Due today, In progress, Coming up.
   - Progress shows "x of y tasks completed", a count of tasks and not a health score.
   - Contextual actions sit in the header: **Put on hold**, **Mark complete**, **Revoke**. Each asks for
     confirmation.
3. **Add goal**: describe it, set a target date and priority. Then **Add task**: assign it to the *Patient* with a
   due date.
   - The dialogs keep your input if you click outside by accident.
   - Optional: show the `Goal` / `Task` in Medplum.
4. **Alex (patient)**: sign in. **Home** shows a **Next step** card (for example, overdue tasks) and **Today**.
   - On a task, select **Start**, then **Mark done**.
   - Each action confirms with a short toast, and the task moves to *Completed*.
5. **Clinician**: reload the plan. The task now shows as completed, and progress has increased.
6. Optional: if someone changes the same plan in another window, saving here shows **"This record changed"** with
   **Reload latest version**. Nothing is silently overwritten.

## 3. Consent enforcement (≈4 min)

1. **Alex**: go to **Consent & privacy** → *Consent to care coordination* → **Withdraw consent**.
   - The dialog lists what happens: the care team can no longer change plans, goals or tasks, and Alex can still
     view them and complete their own tasks.
   - Confirm. The status becomes *Withdrawn*, and the summary reads "1 of 2 required documents accepted".
2. **Clinician**: open Alex's care plan.
   - A warning banner explains **Clinical changes are paused · Treatment consent withdrawn**.
   - Plan actions, **Add goal**, **Add task** and the task menus are disabled.
   - The plan, goals and tasks are still readable.
3. Point out that the server enforces this rule. A direct API write returns `409 CONSENT_REQUIRED`, and the attempt
   appears in the audit log (step 5.2).
4. **Alex**: select **I agree** on the same document. **Clinician**: reload. The banner is gone, and changes are
   possible again.

## 4. Unauthorized access (≈2 min)

1. **Clinician 2 (Ben)**: **Assigned patients** is empty ("Only patients assigned to you appear here").
2. Paste the URL of Alex's patient page (copied from Ada's session).
   - The page shows **You don't have access to this** with **Back to assigned patients**.
   - No patient data is shown, and the API answered `403`.
3. An administrator who opens a clinical URL is refused in the same way. Administration never includes clinical
   records.

## 5. Administration (≈5 min)

1. **Admin**: the dashboard shows staff and patient counts, open invitations, denied requests (7 days), system
   status and people by role and account status.
2. **Audit events**: select the **Denied requests** metric, or filter **Outcome → Denied**.
   - Ben's attempts show as *Access denied*, and the consent block as *Blocked by consent policy*.
   - Expand a row (chevron) for the action code, resource, correlation ID and redacted metadata.
   - Date-range filters are available too.
3. **System health**: tiles for the CareNexus API, PostgreSQL, Medplum FHIR and the outbox, with **Last checked**
   and **Check again**.
   - Failed integration events, if any, list a readable operation and error class with **Retry**. The retry is
     safe: it re-queues and never duplicates.
   - Below are outbox counts by operation and FHIR resource sync counts.
4. **Consent documents**: each document shows its version history.
   - **New version** creates a draft. **Preview** shows the exact text.
   - **Publish** warns when the change is material, because patients must consent again. For Treatment, clinicians
     are blocked until patients re-accept.
   - Published versions cannot be edited.
5. **Users & roles**: search, role and status filters, role chips and enable/disable.
   - Your own account shows "Can't change your own account".

## Resetting the demo

The seed is idempotent but does not undo workflow changes. To start over, recreate the local database and re-run
migrations and the seed (README §7–8). Then re-run the Medplum bootstrap if you also want a clean FHIR project.
