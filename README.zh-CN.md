<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code 与 GSD Core" width="820">

# GSD Core，Rocket Code 增强版

**包含 GSD Core 的全部功能，并补上写代码之前的工程决策，以及确保这些决策得到落实的检查。**

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md) · **简体中文** · [日本語](README.ja-JP.md) · [한국어](README.ko-KR.md)

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## 这是什么

[GSD Core](https://github.com/open-gsd/gsd-core) 引导 AI 编程代理按固定的循环工作：讨论、规划、执行、验证、交付。繁重的工作在全新的会话中运行，因此质量不会随着对话变长而下降。

**这是它的一个增强版 fork，由 [Rocket Code](https://github.com/TheRocketCodeMX) 维护。** 我们完整合并上游的各个版本，再加入我们构建和维护生产软件所需的功能。当前版本基于 GSD Core **v1.25.0**。这是一个独立项目，与 GSD Core 团队没有隶属关系。

## 我们增加了什么

| | GSD Core | 本 fork 增加的内容 |
|---|---|---|
| **写代码之前** | 提问、调研、需求、路线图 | 产品、领域、架构、安全、前端、测试、基础设施和 CI/CD 决策，每一项都与项目规模相称 |
| **路线图** | 在项目启动时编写 | 在这些决策之后编写，让各阶段以决策为依据 |
| **规划** | 对照阶段目标检查计划 | 计划还必须引用你的决策；由脚本对照实际文件检查这些引用 |
| **已有代码** | 一份代码库地图 | 任何策略都可以单独运行，无需先建立项目。它会读取团队已经写下的决策，并让它们留在原处。重写从盘点开始，因此不会遗漏任何功能 |
| **审查** | 缺陷、安全和质量 | 审查者还会检查你的决策。如果访问检查被注释掉，或者某个列表为空时会放行，该变更就会被阻止 |
| **验证** | 测试和用户验收 | 在项目允许的情况下，代理还会像用户一样试用功能，并记录证据 |
| **测试与 CI** | – | 衡量每次变更的实际成本，以及是否有变更在测试完成前就被合并。用规则防止测试套件无限增长 |
| **知识** | 项目文件和阶段文件 | 事实与其来源代码相关联，并会重新检查是否有变化。温和地提醒你保存，检查并找出过时的笔记，还可选择进行私有备份 |
| **学习** | – | `/gsd-learn` 讲解这些决策背后的工程理念 |

**这一切背后的原则：工程投入既不过度，也不不足。** 每个策略都从简单的默认方案开始，只有存在具体理由时才会升级，并把理由写下来。

## 策略

只运行项目需要的策略。小工具可以跳过其中大部分；跳过的步骤会被记录下来，不会再次询问你。

| 命令 | 决定什么 | 产出 |
|---|---|---|
| `/gsd-discover-product` | 做什么、为谁做、为什么做 | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | 共同的术语；真正的复杂性在哪里 | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | 如何组织代码，以及是否要拆分为服务 | 一份 ADR |
| `/gsd-security-strategy` | 数据敏感程度、权限、必需的控制措施 | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | 结构、状态、渲染、设计系统 | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | 测什么、在哪个层级测，以及不测什么 | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | 在哪里运行，以及应当花多少钱 | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | 够用的最小流水线 | `CICD-STRATEGY.md` |

如果要替换旧系统，请先运行 `/gsd-legacy-inventory`。`/gsd-roadmap` 把决策转化为阶段。每个里程碑结束时，GSD 会检查这些决策是否仍然成立。

**当问题已经出现时：**

| 你遇到的情况 | 运行 |
|---|---|
| 流水线缓慢、失败或昂贵 | `/gsd-cicd-strategy --diagnose` 找出造成问题的决策 |
| 有些路由可能是开放的 | `/gsd-security-strategy` 列出哪些内容可以被访问，以及如何保护 |
| 代理会遗忘或重复工作 | `/gsd-context check` 测试新会话能否根据它的笔记继续工作 |
| 项目已无人使用 | `/gsd-infrastructure-strategy --retire` 规划如何安全下线。GSD 自身绝不会删除任何内容 |

## 开始使用

需要 Node.js 22 或更高版本。

```bash
npx -y @therocketcode/gsd-core@latest
```

安装程序会询问你使用哪个工具，以及要为单个项目还是所有项目安装。

**新项目**

```
/gsd-new-project
```

它会询问你的想法，推荐值得运行的策略，然后制定路线图。

**已有项目**

```
/gsd-onboard
```

它会梳理代码，并导入你已有的文档。如果只需要做一项决策，直接运行对应的策略即可，例如 `/gsd-testing-strategy`：它不依赖其他部分。

然后在每个阶段重复：`/gsd-discuss-phase`、`/gsd-plan-phase`、`/gsd-execute-phase`、`/gsd-verify-work`、`/gsd-ship`。如果不确定下一步做什么，运行 `/gsd-next`。

## 从 GSD Core 迁移

运行一次上面的安装命令。它会把 GSD 文件替换为本 fork 的版本，此后 `/gsd-update` 会跟随本 fork 更新。你的 `.planning/` 文件夹可以继续使用。

## 须知

- **支持的工具：** 安装程序支持 19 种工具，包括 Claude Code、Codex、Copilot、Cursor、OpenCode 和 Windsurf。我们用得最多的是 Claude Code；上下文提醒等部分功能取决于各工具允许的范围。
- **你的笔记始终属于你。** 备份是可选的，只会存入私有仓库；如果某个文件可能含有机密信息，备份就会停止。
- **策略只提建议，由你决定。** 你可以修改或跳过其中任何一项。

## 文档

- [你的第一个项目](docs/tutorials/your-first-project.md)
- [接入已有代码库](docs/tutorials/onboarding-an-existing-codebase.md)
- [在已有项目上使用策略](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [所有命令](docs/COMMANDS.md) · [配置](docs/CONFIGURATION.md) · [工作原理](docs/explanation/the-phase-loop.md)
- [各版本的变更](CHANGELOG.md)
- [本 fork 的具体改动，逐个文件列出](docs/FORK-DELTA.md)

## 致谢与许可证

本项目基于 [GSD Core](https://github.com/open-gsd/gsd-core) 构建，感谢其维护者和贡献者。如果你不需要上述新增功能，请使用原版。

MIT License。详见 [LICENSE](LICENSE)。
