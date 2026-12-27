---
id: ARC-002
title: Workflows execute defined scripts and immutable supply-chain inputs
domain: architecture
rules: true
files: [".github/workflows/*.yml", ".github/workflows/*.yaml", "package.json"]
---

Source: docs/adr/0004-executable-ci-and-supply-chain.md

## Context

A missing package script or mutable action tag breaks the link between the reviewed repository and the code CI executes.

## Decision

Workflow bun run references name existing package scripts. Remote actions use full commit SHAs. The publish npm CLI installation uses an exact semantic version.

## Compliance and enforcement

Rule scripts-and-pins reads workflow lines and package.json through RuleContext. test/architecture-rules.test.ts covers a valid pinned workflow and a hostile workflow with a mutable action, missing script and floating npm version.
