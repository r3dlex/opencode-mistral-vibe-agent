# Matt Pocock "retro": primary-source research

Research date: 2026-12-27  
Scope: public primary sources only. GitHub sources are pinned to mattpocock/skills commit 688f28b1fffc493a91d0d92f4a41ec1a8a853194 (2026-12-23).

## Bottom line

**Verified:** Matt Pocock's retro is the user-invoked **/retro** skill in his public skills repository. It reviews a coding session and presents candidate improvements to the coding agent's **environment**, ordered by severity. It is not a general "lessons learned" retrospective, not a code-review verdict, and not a format for directly fixing the code produced by the session.[1][2][3]

**Verified:** the reviewed primary sources do not define a repo-local Markdown retro-file template. They define session input, seven candidate categories, severity ordering, and human selection of proposals.[1][2][3]

**Inference:** capturing periodic lessons from r3dlex/rea-crabify Rust-translation work in a retro file is therefore a **local adaptation** of Pocock's skill, not a verified Pocock file format. It should not be described as an official Matt Pocock template.

## Verified meaning and format

- **Input:** read the primary sources for the session the user specifies, potentially including local session logs; default to the current session.[1]
- **Purpose:** suggest improvements to the agent's environment so the next run goes better. The docs explicitly say "environment, not the code" and "only proposes"; nothing changes until the user picks a candidate.[1][2][3]
- **Invocation:** the skill frontmatter names it retro, describes it as "Conduct a retrospective on a coding session," and sets disable-model-invocation: true. The docs say to invoke it with /retro.[1][2]
- **Output:** present improvement candidates to the user **in order of severity**.[1]
- **Categories:** the primary skill defines exactly these seven candidate categories:[1]
  1. **Navigation** - navigation pointers and hidden dependencies that affected finding files or information.
  2. **Automated checks** - linting, typing, tests, filesystem linters, pre-commit hooks, or CI; connect an existing unwired check rather than reinventing it.
  3. **Coding standards** - rules for the reviewer agent; mechanical violations get deterministic checks, while genuine judgement calls may become reviewer standards.
  4. **Global AGENTS.md** - move steering out of large global or repo AGENTS.md files into standards or checks.
  5. **Tool economy** - streamline expensive or token-inefficient tool calls and custom tooling.
  6. **No-ops** - remove steering instructions that do not change agent behavior.
  7. **Information access** - make crucial information available, for example logs or read-only service access.
- **Evidence requirement:** every candidate must point back to a specific moment in the session, not a generic best practice; discard candidates that cannot be traced to such a moment.[2][3]
- **Standards placement:** implementation agents carry the most context pressure; review agents receive a diff and should impose coding standards. AGENTS.md and CLAUDE.md should be used sparingly, usually for navigation pointers.[1][2]
- **When to run:** at the end of a session that was harder than it should have been. The docs say a smooth session has little to teach; use code-review instead when the desired output is a verdict on the code.[2][3]
- **Not a memory system:** the docs explicitly distinguish retro from a memory system. It sees one session and does not audit whether previously proposed checks remain useful.[2][3]

## Retro-file and template finding

The primary skill's final step is to **present candidates to the user**, not to write a retrospective file.[1] The documentation likewise says that retro only proposes and waits for the user to pick a candidate.[2][3] At the pinned commit, the skill directory contains SKILL.md and agents/openai.yaml; no output template is present there.[5] The reviewed documentation provides no retro filename, Markdown frontmatter, "what went well" section, periodic schedule, or persistent lessons-log schema.[1][2][3]

**Template decision:** no minimal repo-local Markdown template is proposed as a Matt Pocock format, because no specific primary-source retro-file template was found. Creating one for periodic Rust-translation lessons would be a new local format. The primary-source-supported shape is only the severity-ordered, evidence-linked candidate list using the categories above.

## Application to the requested Rust-translation retro (inference)

- A periodic retro file for r3dlex/rea-crabify would extend the source's usual one-session input and its "present to the user" output.
- To stay faithful to the verified method, entries should be specific candidate **environment** improvements, each traceable to a session moment, categorized with the seven labels above, ordered by severity, and left for human acceptance rather than applied automatically.
- A file containing general narrative lessons, code-quality verdicts, or unlinked best practices would not be a literal Matt Pocock retro. Code-quality verdicts belong to code review in the primary workflow.[2][3]
- Persistent periodic capture also goes beyond the docs' explicit statement that retro is not a memory system. That deviation should be disclosed wherever the local file format is documented.

## Licensing and attribution

**Verified:** mattpocock/skills is under the MIT License, with "Copyright (c) 2026 Matt Pocock." The license permits use, copying, modification, publication, distribution, sublicensing, and sale, subject to its conditions.[4]

The explicit condition is that the copyright notice and permission notice be included in all copies or substantial portions of the software and associated documentation.[4] No separate attribution template or additional attribution requirement was found in the reviewed primary sources. A source link is appropriate for an original local adaptation; if Pocock's skill or documentation text is copied, retain the full MIT copyright and permission notice. This is a reading of the cited license, not legal advice.

## Unresolved ambiguity

The parent request needs one explicit choice: a faithful Pocock retro (session evidence leading to severity-ordered environment proposals) or a periodic general lessons log stored in a file. Those are different artifacts. No official filename, storage location, cadence, or multi-session aggregation format is supplied by the reviewed primary sources.

## Sources

1. Matt Pocock, retro SKILL.md, pinned commit:  
   https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/skills/engineering/retro/SKILL.md
2. Matt Pocock, docs/engineering/retro.md, pinned commit:  
   https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/docs/engineering/retro.md
3. AI Hero, "The /retro Skill" (page metadata says updated 2026-12-21):  
   https://aihero.dev/skills-retro
4. Matt Pocock, skills repository MIT LICENSE, pinned commit:  
   https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/LICENSE
5. Pinned retro skill directory listing:  
   https://github.com/mattpocock/skills/tree/688f28b1fffc493a91d0d92f4a41ec1a8a853194/skills/engineering/retro
