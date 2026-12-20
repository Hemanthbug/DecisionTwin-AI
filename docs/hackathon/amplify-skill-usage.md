# Amplify skill usage evidence

DecisionTwin AI was built and deployed with the **aws-amplify skill (v3)** from the
AWS Agent Toolkit. This page records where the skill is installed and what it was
used for. Every deployment ID below can be checked with the read-only commands at
the end.

## 1. Installation

| Agent | Skill path | SHA-256 |
|---|---|---|
| Claude Code | `~/.claude/skills/aws-amplify/SKILL.md` | `14ff3d0279a0b3cd783ef6f13881cd97fbfe05a9ff7fe2bf0679a6974cfff551` |
| Universal agents (Codex and others) | `~/.agents/skills/aws-amplify/SKILL.md` | `14ff3d0279a0b3cd783ef6f13881cd97fbfe05a9ff7fe2bf0679a6974cfff551` |

The skill's frontmatter reports `version: 3`. Both copies have the same hash as the
December 15, 2026 preflight record. The preflight record and installation inventory
are kept locally and left out of Git, because they contain machine-specific details.

## 2. How the skill was used to build the app

| Date (2026) | What the agent did with the skill | Result |
|---|---|---|
| Dec 15 | Ran the skill's generation check and Gen 3 preflight. Checked identity and regional app listing. Added a name-only Gen 3 config in `frontend/`. | Local preflight record |
| Dec 17 | Created the Gen 3 app `decisiontwin-ai` (us-east-2, Basic free plan) and its first preview deployments. | Preview `ooi6z3wouv`, `ug2cwy7bux` |
| Dec 18 | Built and deployed the production release, following the skill's rule that production needs explicit owner approval. | Production `mzxx7o693e` |
| Dec 20 | Connected the GitHub repository with root directory `frontend`. Set up a `preview` environment for branches and a `production` environment for `main`. | Git connection on the app |
| Dec 20 | Diagnosed a failed preview (`OUTPUT_DIRECTORY_NOT_FOUND`). Because the app's root directory is `frontend`, the CLI must upload the whole repository. Fixed by deploying a `git archive` of the repo. | `emxzdkn493` failed, then `l84i66fn46` succeeded |
| Dec 20 | Deployed the landing site, accounts and Data Studio to preview, smoke-tested it, then to production after owner approval. | Preview `l84i66fn46`, production `npzf4t3grm` |
| Dec 20 | Deployed the US-dollar update to preview (`az26csxr82`, `wurskuwjt4`, `7t7s5lgrih`), verified it, then promoted it to production after owner approval. | Production `a8ud2w1fd3` (active) |

Skill rules the agent followed:

- It used **Gen 3** commands (`aws amplifygen3`) and the `amplify.jsonc` app config, not Gen 2 or Gen 1.
- Every change went to **preview first** and was checked at the preview URL before going to production.
- **Production deploys only happened after explicit owner approval.**
- The **Basic (free) plan** stayed in place, with no paid services added.

## 3. Amplify configuration

[`frontend/amplify.jsonc`](../../frontend/amplify.jsonc):

```jsonc
{
  "name": "decisiontwin-ai",
  "deploy": {
    "install": "npm ci --include=dev",
    "build": "npm run build",
    "output_directory": "dist"
  }
}
```

| Setting | Value |
|---|---|
| App | `decisiontwin-ai` |
| Region / plan | `us-east-2` · Basic (free) |
| Repository | https://github.com/Hemanthbug/DecisionTwin-AI (root directory `frontend`) |
| Production | https://decisiontwin-ai.amplify.app |
| Preview | https://preview-qakl--decisiontwin-ai.amplify.app |

## 4. Deployment history

Production:

| Deployment | Status | Created (EST) |
|---|---|---|
| `a8ud2w1fd3` (active) | SUCCEEDED | 2026-12-20 16:13 |
| `npzf4t3grm` | SUCCEEDED | 2026-12-20 15:37 |
| `mzxx7o693e` | SUCCEEDED | 2026-12-18 12:49 |

Preview:

| Deployment | Status | Created (EST) |
|---|---|---|
| `7t7s5lgrih` (active) | SUCCEEDED | 2026-12-20 16:12 |
| `wurskuwjt4` | SUCCEEDED | 2026-12-20 16:07 |
| `az26csxr82` | SUCCEEDED | 2026-12-20 15:56 |
| `l84i66fn46` | SUCCEEDED | 2026-12-20 15:33 |
| `emxzdkn493` | FAILED (root-directory fix above) | 2026-12-20 15:32 |
| `mfher0bnpk` | SUCCEEDED | 2026-12-18 12:35 |
| `kmzwurje8y` | SUCCEEDED | 2026-12-18 12:29 |
| `ug2cwy7bux` | SUCCEEDED | 2026-12-17 21:40 |
| `ooi6z3wouv` | SUCCEEDED | 2026-12-17 21:39 |

## 5. Check it yourself (read-only)

With credentials for the account:

```bash
aws amplifygen3 app get --app decisiontwin-ai --region us-east-2
aws amplifygen3 env list --app decisiontwin-ai --region us-east-2
aws amplifygen3 deployment list --app decisiontwin-ai -e production --region us-east-2
aws amplifygen3 deployment list --app decisiontwin-ai -e preview --region us-east-2
curl -sS -o /dev/null -w '%{http_code}\n' https://decisiontwin-ai.amplify.app/
shasum -a 256 ~/.claude/skills/aws-amplify/SKILL.md
```

Account IDs, credentials and local profile names are left out on purpose.
