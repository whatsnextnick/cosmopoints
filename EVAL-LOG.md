# CosmoPoints — Evaluation Log

Tracks every structural lint and `pdd test` run across prompt iterations (Protocol P4 & P6). Failed runs and regressions are never deleted — they are evidence that the harness catches real issues.

| run | date | git SHA | scope | criterion pass | vector pass | AI calls | wall s | notes |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | `d2497b5` | `pdd lint` + read-only AI review (4 prompts, 12 stories, 12 tests) | n/a (lint: 0 errors, 0 warnings) | n/a (12/12 scenarios within caps) | 0 (offline lint) + 1 (read-only AI review) | 0.48 | Offline `pdd lint` clean (`0 errors, 0 warnings`). Read-only AI review against `PROMPT-REVIEW-RULES.md` caught 4 blocking ambiguities (`categories` vs `active_categories`, null `Config.parentPIN`/storage error fail-closed handling, `## Ports` headings, unambiguous error throwing + `deposit_event`/`redeem` fields) and 3 story wording leaks; all tightened in `d2497b5` and re-verified clean. |
