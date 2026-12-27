# Review identity

For r3dlex/opencode-mistral-vibe-agent, the configured human approver is br4vesirrobin. The configured agent identity is the GitHub App r3dlex-superman-bot (app id 5526100), which may author commits, push authorized branches and open or update PRs. It is not an approver and never merges.

No separate agent review identity is configured for this repository. Do not reuse glenn-the-frog or any credential from another repository. Before any approval, review comment or merge, confirm this document and superman.config.json still agree.

An approver reviews the exact head, runs superman merge-ready <pr>, and merges only with the command it prints. Agents do not approve their own work, dismiss reviews, push, tag, publish or merge unless the task and this repository's authorization explicitly allow that act.
