# Nightly price refresh Implementation Plan

> **For agentic workers:** execute inline (superpowers:executing-plans), task by task.

**Goal:** Publish a code-only release every night when store prices changed.

**Architecture:** A controller workflow on `main` runs a Node script that reuses
`fetchLivePrices` from the `release/storefront` checkout and drives the existing
prepare, deploy and retention workflows. Release scripts are unchanged.

**Tech Stack:** Node 22 (`node:test`, no dependencies), GitHub Actions, `gh`.

**Spec:** docs/superpowers/specs/2026-12-11-nightly-price-refresh-design.md

## Global Constraints

- Limit of changed records per night: 200.
- Manual dispatch defaults to `report` (no writes); `prepare` stops at the candidate.
- The marker commit reaches release/storefront only through a pull request.
- Schedule `17 1 * * *` UTC (04:17 MSK).

## Review Focus

- A failed night leaves a marker commit: the next night must still run.
- Live site rolled back: must refuse, not republish the rolled-back code.
- Candidate built without prices (store unreachable): must not publish.
- Price state cache lost: at most one extra marker commit, no empty publish.
- Someone else published between marker and candidate: must refuse.

### Task 1: Decisions and orchestration

**Files:** Create `scripts/nightly-price-refresh.mjs`, test `tests/nightly-price-refresh.test.mjs`.

**Produces:** `priceState(previous, products) -> {state, changed}`, `pendingCode(dir, live) -> boolean`,
`nightlyRefresh(io) -> "unchanged"|"report"|"nothing-to-publish"|"prepared"|"published"`.

- [ ] Write failing tests for the five Review Focus lines, the limit and the trial run.
- [ ] Run `node --test tests/nightly-price-refresh.test.mjs`: fails, module missing.
- [ ] Implement; run again: passes. Commit.

### Task 2: Workflow

**Files:** Create `.github/workflows/refresh-prices.yml`.

**Consumes:** the script's env `SOURCE_DIR`, `STATE_FILE`, `MODE`, `GH_TOKEN`.

- [ ] Add the workflow (Beget quota check only in publish mode, state kept in Actions cache). Commit.
- [ ] Pull request into `main`, Quality green, merge.
- [ ] Run with `mode=report`, then `mode=prepare`: candidate built, nothing published.
