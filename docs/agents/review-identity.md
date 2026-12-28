# Review identity

For r3dlex/opencode-mistral-vibe-agent, the configured human approver is br4vesirrobin. The configured agent identity is the GitHub App r3dlex-superman-bot (app id 5526100), which may author commits, push authorized branches and open or update PRs. It is not an approver and never merges by default.

No separate agent review identity is configured for this repository. Do not reuse glenn-the-frog or any credential from another repository. Before any approval, review comment or merge, confirm this document and superman.config.json still agree.

An approver reviews the exact head, runs superman merge-ready <pr>, and merges only with the command it prints. Agents do not approve their own work, dismiss reviews, push, tag, publish or merge unless the task and this repository's authorization explicitly allow that act.

## Effort-scoped merge authorization

For the opencode-vibe-agent-rust landing effort, André's standing directive authorizes r3dlex-superman-bot[bot] to merge each PR only after both hosted CI legs (currently Ubuntu and Windows) are green and the full Standards and Spec review loop is complete. This merge authorization does not discharge SEAMS criterion 4, the open macOS CI requirement, or ticket 07's exact-head review for Rust-moved features. This is a recorded deviation from the default human-approver rule above, not approver status or permission to self-approve, dismiss reviews, waive gates, force-push, tag, publish or rewrite history. Record each authorized merge and any superman merge-ready refusal in the effort spec and PR body.
