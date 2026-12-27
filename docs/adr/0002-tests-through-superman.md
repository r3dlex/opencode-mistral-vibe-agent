---
Status: accepted
---

# Run tests and change-scoped gates only through superman gate

Repository decisions live under `docs/adr/` and domain terms live in `GLOSSARY.md`.

## Decision

Once CI workflows invoke `superman gate`, every test runner and change-scoped quality gate executes exclusively through `superman gate` rather than direct runner commands or direct deno test/task/run invocations.
When a non-nightly workflow uses `superman gate ... --affected`, a scheduled workflow must run full uncached `superman gate nightly` without `--affected` or `if: false`.
