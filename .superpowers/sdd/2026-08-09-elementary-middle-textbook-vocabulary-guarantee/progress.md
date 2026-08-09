# SDD ledger — plan: docs/superpowers/plans/2026-08-09-elementary-middle-textbook-vocabulary-guarantee.md

## Status

- Branch: `codex/elementary-middle-textbook-vocabulary`
- Task 0: complete (baseline analyze, strict validation, and focused regression passed)
- Task 1: complete (commits `170c594`, `6b89d9b`; task review approved)
- Task 2: complete (commits `7c06a7e`, `f608bda`, `fa0b387`, `58a262a`, `e106557`; final scoped review approved)
- Task 3: complete (commits `1bf647e`, `6e9d962`, `1b949b2`, `9b81f1e`; final scoped review approved)
- Task 4: complete (commits `b0d43ea`, `55e8adc`, `852727a`, `018f594`, `5d84abc`, `1d9a119`; final scoped review approved)
- Task 5: complete (commits `23e5844`, `1cd6e99`, `30cb26e`, `936a6c3`, `74f6af5`, `3cf6f80`, `cb131ff`, `b628a0d`, `46dc77a`, `67bc931`, `4997b03`, `b5a373e`, `0f3ce35`, `963e454`, `3931264`, `0b7ee37`; final scoped review approved)
- Task 6: complete (commits `430187e`, `5c7e072`, `19c6474`, `1efd5fd`, `033f546`, `8e3ddfb`; final scoped review approved; corrective E2E now 23 passed/1 skipped)
- Whole-branch review: complete (corrective code/test `b8da824`, report/hash docs `aa72661`; all listed findings closed; Node 305/305, targeted E2E 10 passed, full E2E 23 passed/1 skipped)
- Final review P1/P2 follow-up: code/test `e618fe6`; scope metadata and generator split verified; Node 332/332, full search-flow 23 passed/1 skipped; documentation/hash kept separate
- Generator reproducibility P1 follow-up: code/test `36ed9d2`; school-core regeneration is byte-stable, Node 334/334, direct search-flow 23 passed/1 skipped; corrective reports/hash documentation kept separate

## Rules

- Do not stage `.playwright-mcp/`, `task6-desktop.png`, or `task6-mobile-390x844.png`.
- Keep production textbook data `unavailable` until approved artifact evidence exists.
- Preserve existing canonical IDs and official base stats `3000/800/1200/1000`.
