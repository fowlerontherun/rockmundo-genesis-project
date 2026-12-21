# Phase 12 — Education and skills (initial implementation)
Refs #5456 and #5444. Baseline e3164019a8ba59dbd15be3473232080c715d332f, after merged #5475.

- Opt-in development and university hero surfaces using registered classroom, training and campus artwork. Shared hero supports contextual labels with defaults unchanged for prior screens.
- Compact existing education and full skill catalogue tables, existing filters and skill profiles, visible tier gating, progress and actions; no new eligibility calculations or XP changes. Current recommendations, practice, XP spending and comparison flows retained.
- Illustrated learning-method buttons, compact books/courses/videos/mentors and university cards, keyboard book detail access. Existing enrolment, reading, attendance and lesson claims remain intact.
- Existing visiting professor query includes the already available starts_at in V2, shows current university city and actual UTC residency boundaries, retains established +70% attendance XP label. Discovery reports residency query failure rather than implying no visitors.
- Three presentation regression cases. No new queries, polling, mutations, permissions, XP or DB changes.

## Validation
Run app typecheck, lint, targeted education/skill and progression tests and builds in both flag states. Verify active profile isolation, unlock/tier rules including direct URLs, skill maximums, practice/spend, course enrolment/automatic attendance and completion, reading and switching books, video claims, mentors, professor bonus/location and boundary dates, desktop/mobile navigation and screenshots. Compare CI failures with main. Phase 11 CI typecheck/lint passed but full unit suite and finance/gig gates failed. Further authenticated validation and UI refinement remain open; no full installed checkout or staging session available to connector editing. Do not claim complete or enable production UI V2. Keep draft.

Follow-up: education table uses the existing definition cap explicitly rather than relying on the progress helper's max flag when XP requirements are absent. This prevents below-cap missing XP data from appearing maxed. Skill-profile scrolling tolerates environments without scrollIntoView. No changes to skill calculation or unlock rules.

## Second review
Prior head 0dd72b6: main CI 50867176333 passed application typecheck, lint, critical journeys and all three development presentation cases. Full unit suite: 201 failed / 6692 passed, 119 failing files; identical set of 206 FAIL log entries (including suite failures) compared with Phase 11 run 50860459151. Separate Education UX run 50867176360 stopped before tests or build because Node exhausted its default 4 GB heap (exit 134), not a reported TypeScript diagnostic. Finance, live-gig and Halloween gates also failed; not resolved here.
This follow-up aligns course window presentation with the existing UTC attendance window, reports missing recorded reading/course durations as unavailable rather than substituting a one-day target, and avoids personalised recommendations on unverified progress. Two additional pure presentation cases added. No learning calculation or transaction changed. Fresh verification of this commit is required.
