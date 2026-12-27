---
id: GEN-002
title: Run tests and change-scoped gates only through superman gate
domain: general
rules: true
files: [".github/workflows/*.yml", ".github/workflows/*.yaml"]
---

Source: docs/adr/0002-tests-through-superman.md

## Context

Enforce the local adoption decision in `docs/adr/0002-tests-through-superman.md` using domain vocabulary from `GLOSSARY.md`.

## Decision

Workflow `run:` steps must not invoke direct test runners, linters, mutation tools, or direct deno test/task/run commands instead of `superman gate`.
Using `--affected` requires a scheduled, enabled `superman gate nightly` job without `--affected`.

## Compliance and Enforcement

Rules `tests-only-through-superman` and `nightly-full-run` inspect `.github/workflows/*.yml` and `.github/workflows/*.yaml`.
