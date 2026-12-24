<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code and GSD Core" width="820">

# GSD Core, enhanced by Rocket Code

**Everything in GSD Core, plus the engineering decisions that come before the code and the checks that make them stick.**

**English** · [Español](README.es.md) · [Português](README.pt-BR.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja-JP.md) · [한국어](README.ko-KR.md)

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## What this is

[GSD Core](https://github.com/open-gsd/gsd-core) guides AI coding agents through a fixed loop: discuss, plan, execute, verify, ship. Heavy work runs in fresh sessions, so quality doesn't drop as the conversation grows.

**This is an enhanced fork of it, maintained by [Rocket Code](https://github.com/TheRocketCodeMX).** We merge upstream releases in full, then add what we need to build and maintain production software. This version is based on GSD Core **v1.25.0**. It is an independent project, not affiliated with the GSD Core team.

## What we add

| | GSD Core | This fork adds |
|---|---|---|
| **Before the code** | Questions, research, requirements, roadmap | Product, domain, architecture, security, frontend, testing, infrastructure and CI/CD decisions, each sized to your project |
| **Roadmap** | Written when the project starts | Written after those decisions, so phases follow them |
| **Planning** | Plans checked against the phase goal | Plans must also cite your decisions; a script checks the citations against the real files |
| **Existing code** | A map of the codebase | Any strategy runs on its own, without setting up a project first. It reads the decisions your team already wrote and leaves them where they are. Rewrites start with an inventory, so no feature is lost |
| **Review** | Bugs, security and quality | The reviewer also checks your decisions. A commented-out access check, or a list that allows when it is empty, blocks the change |
| **Verification** | Tests and user acceptance | The agent also tries the feature as a user would, where the project allows it, and records the evidence |
| **Tests and CI** | – | Measures what each change really costs, and whether changes are merged before their tests finish. Rules that keep the suite from growing without limit |
| **Knowledge** | Project and phase files | Facts linked to the code they came from and rechecked for changes. Calm reminders to save them, a check that finds outdated notes, and an optional private backup |
| **Learning** | – | `/gsd-learn` explains the engineering ideas behind the decisions |

**The principle behind all of it: neither too much nor too little engineering.** Each strategy starts from a simple default and moves up only for a concrete reason, which it writes down.

## The strategies

Run the ones your project needs. A small tool skips most of them, and skipped steps are recorded so you aren't asked again.

| Command | Decides | Writes |
|---|---|---|
| `/gsd-discover-product` | What to build, for whom, and why | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | Shared vocabulary; where the real complexity is | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | How to organize the code, and whether to split it into services | An ADR |
| `/gsd-security-strategy` | Data sensitivity, permissions, required controls | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | Structure, state, rendering, design system | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | What to test, at which level, and what not to | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | Where it runs and what it should cost | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | The smallest pipeline that is enough | `CICD-STRATEGY.md` |

`/gsd-legacy-inventory` comes first when you are replacing an old system. `/gsd-roadmap` turns the decisions into phases. At the end of each milestone, GSD checks whether the decisions still hold.

**When something is already wrong:**

| You have | Run |
|---|---|
| A slow, red or expensive pipeline | `/gsd-cicd-strategy --diagnose` finds the decision that causes it |
| Routes that may be open | `/gsd-security-strategy` lists what can be reached, and how to protect it |
| An agent that forgets or repeats itself | `/gsd-context check` tests whether a new session could continue from its notes |
| A project nobody uses | `/gsd-infrastructure-strategy --retire` plans a safe end. GSD never deletes anything itself |

## Get started

You need Node.js 22 or newer.

```bash
npx -y @therocketcode/gsd-core@latest
```

The installer asks which tool you use and whether to install for one project or all of them.

**New project**

```
/gsd-new-project
```

It asks about your idea, recommends which strategies are worth running, and then builds the roadmap.

**Existing project**

```
/gsd-onboard
```

It maps the code and brings in the documents you already have. If you only need one decision, run that strategy directly, for example `/gsd-testing-strategy`: it works without the rest.

Then repeat for each phase: `/gsd-discuss-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-ship`. If you're not sure what comes next, run `/gsd-next`.

## Coming from GSD Core

Run the install command above once. It replaces the GSD files with this fork's versions, and `/gsd-update` follows this fork from then on. Your `.planning/` folder keeps working.

## Good to know

- **Supported tools:** the installer covers 19, including Claude Code, Codex, Copilot, Cursor, OpenCode and Windsurf. Claude Code is where we use it most, and some features, such as the context reminders, depend on what each tool allows.
- **Your notes stay yours.** Backups are optional, go only to a private repository, and stop if a file may hold a secret.
- **They recommend; you decide.** You can change or skip any of them.

## Documentation

- [Your first project](docs/tutorials/your-first-project.md)
- [Onboarding an existing codebase](docs/tutorials/onboarding-an-existing-codebase.md)
- [Using a strategy on an existing project](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [All commands](docs/COMMANDS.md) · [Configuration](docs/CONFIGURATION.md) · [How it works](docs/explanation/the-phase-loop.md)
- [What changed in each version](CHANGELOG.md)
- [Exactly what this fork changes, file by file](docs/FORK-DELTA.md)

## Credits and license

Built on [GSD Core](https://github.com/open-gsd/gsd-core) by its maintainers and contributors. If you don't need the additions above, use the original.

MIT License. See [LICENSE](LICENSE).
