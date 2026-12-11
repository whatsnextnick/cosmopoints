# CosmoPoints — Evaluation Log

Tracks every structural lint and `pdd test` run across prompt iterations (Protocol P4 & P6). Failed runs and regressions are never deleted — they are evidence that the harness catches real issues.

| run | date | git SHA | scope | criterion pass | vector pass | AI calls | wall s | notes |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | `d2497b5` | `pdd lint` + read-only AI review (4 prompts, 12 stories, 12 tests) | n/a (lint: 0 errors, 0 warnings) | n/a (12/12 scenarios within caps) | 0 (offline lint) + 1 (read-only AI review) | 0.48 | Offline `pdd lint` clean (`0 errors, 0 warnings`). Read-only AI review against `PROMPT-REVIEW-RULES.md` caught 4 blocking ambiguities (`categories` vs `active_categories`, null `Config.parentPIN`/storage error fail-closed handling, `## Ports` headings, unambiguous error throwing + `deposit_event`/`redeem` fields) and 3 story wording leaks; all tightened in `d2497b5` and re-verified clean. |
| 2 | 2026-12-11 | `e44f972` | `pdd test` (all 12 stories — Strike 1) | `Not proved` | `Not proved` | 0 | 3.96 | Hosted runtime connection failed (`exit 4`): `Connection failed while sending lint: error sending request for url (https://runtime.promptdriven.ai/v1/lint)`. Check plan estimated ~116 interpreter calls across 12 stories. |
| 3 | 2026-12-11 | `e44f972` | `pdd test us-03-deduct` (single story — Strike 2) | `Not proved` | `Not proved` | 0 | 1.33 | Hosted runtime connection failed again (`exit 4`): `Connection failed while sending lint: error sending request for url (https://runtime.promptdriven.ai/v1/lint)`. Triggered PDD two-strike service stop rule; halted retries and disclosed `Not proved`. |
