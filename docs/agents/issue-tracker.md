# Issue tracker: local Markdown

Specs and tickets live under .scratch/<slug>/. A spec is .scratch/<slug>/spec.md; tickets are .scratch/<slug>/issues/NN-short-name.md.

Use one directory per effort. A ticket states the behavior or refactor, its acceptance criteria, Kind, Status and any Blocked by dependencies. Status is blocked, ready-for-agent, resolved or post-v0; Blocked by holds ticket numbers, a spec/<branch> selector or none. Claim a ticket with superman claim <ticket> before implementation and release the claim only after its merge is verified.

A bugfix ticket names the red regression test as its acceptance criterion. A refactor ticket preserves the existing public tests and requires no behavior assertion. Larger efforts amend their spec before slicing tickets.

Questions use .scratch/<slug>/questions/NN-short-name.md with Status, Blocked by and an Answer section when resolved. Keep credentials, tokens, personal data and raw logs out of the tracker.
