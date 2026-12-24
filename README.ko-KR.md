<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code와 GSD Core" width="820">

# GSD Core, Rocket Code 확장판

**GSD Core의 모든 기능에, 코드를 작성하기 전에 내려야 할 엔지니어링 결정과 그 결정이 지켜지는지 확인하는 검사를 더했습니다.**

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja-JP.md) · **한국어**

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## 소개

[GSD Core](https://github.com/open-gsd/gsd-core)는 AI 코딩 에이전트가 논의, 계획, 실행, 검증, 출시라는 정해진 루프를 따르도록 안내합니다. 무거운 작업은 새 세션에서 실행되므로 대화가 길어져도 품질이 떨어지지 않습니다.

**이 프로젝트는 GSD Core를 확장한 포크이며, [Rocket Code](https://github.com/TheRocketCodeMX)에서 관리합니다.** 업스트림 릴리스를 빠짐없이 병합한 다음, 프로덕션 소프트웨어를 만들고 유지보수하는 데 필요한 것을 추가합니다. 이 버전은 GSD Core **v1.25.0**을 기반으로 합니다. 독립적인 프로젝트이며 GSD Core 팀과 제휴 관계가 없습니다.

## 추가한 것

| | GSD Core | 이 포크가 추가하는 것 |
|---|---|---|
| **코드 작성 전** | 질문, 조사, 요구 사항, 로드맵 | 제품, 도메인, 아키텍처, 보안, 프런트엔드, 테스트, 인프라, CI/CD에 관한 결정. 각각 프로젝트 규모에 맞춥니다 |
| **로드맵** | 프로젝트를 시작할 때 작성 | 이러한 결정을 내린 뒤에 작성하므로 단계가 결정을 따릅니다 |
| **계획** | 단계 목표에 맞는지 계획을 검사 | 계획은 결정도 인용해야 하며, 스크립트가 인용을 실제 파일과 대조합니다 |
| **기존 코드** | 코드베이스 지도 | 어떤 전략이든 프로젝트를 먼저 설정하지 않고 단독으로 실행할 수 있습니다. 팀이 이미 작성한 결정을 읽고, 있던 자리에 그대로 둡니다. 재작성은 목록 정리부터 시작하므로 빠지는 기능이 없습니다 |
| **리뷰** | 버그, 보안, 품질 | 리뷰어가 결정도 확인합니다. 주석 처리된 접근 검사나 비어 있을 때 접근을 허용하는 목록이 있으면 변경을 차단합니다 |
| **검증** | 테스트와 사용자 인수 | 프로젝트에서 가능한 경우 에이전트가 사용자처럼 기능을 직접 사용해 보고 증거를 기록합니다 |
| **테스트와 CI** | – | 각 변경에 실제로 드는 비용과, 테스트가 끝나기 전에 변경이 병합되는지를 측정합니다. 테스트 스위트가 끝없이 커지지 않게 하는 규칙도 있습니다 |
| **지식** | 프로젝트 및 단계 파일 | 사실을 그 출처인 코드에 연결하고, 변경되었는지 다시 확인합니다. 저장하라고 차분히 알려 주는 알림, 오래된 노트를 찾는 검사, 선택 사항인 비공개 백업이 있습니다 |
| **학습** | – | `/gsd-learn`이 결정의 바탕이 되는 엔지니어링 개념을 설명합니다 |

**이 모든 것의 바탕이 되는 원칙은 엔지니어링이 지나치지도 모자라지도 않게 하는 것입니다.** 각 전략은 단순한 기본값에서 시작하고, 구체적인 이유가 있을 때만 단계를 높이며, 그 이유를 기록합니다.

## 전략

프로젝트에 필요한 전략만 실행하면 됩니다. 작은 도구라면 대부분을 건너뜁니다. 건너뛴 단계는 기록되므로 같은 질문을 다시 받지 않습니다.

| 명령어 | 결정하는 것 | 작성하는 것 |
|---|---|---|
| `/gsd-discover-product` | 무엇을, 누구를 위해, 왜 만드는지 | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | 공통 용어, 실제로 복잡한 부분이 어디인지 | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | 코드를 어떻게 구성할지, 서비스로 나눌지 | ADR |
| `/gsd-security-strategy` | 데이터 민감도, 권한, 필요한 통제 | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | 구조, 상태, 렌더링, 디자인 시스템 | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | 무엇을 어느 수준에서 테스트하고, 무엇을 테스트하지 않을지 | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | 어디에서 실행하고 비용은 얼마가 적당한지 | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | 충분한 수준의 가장 작은 파이프라인 | `CICD-STRATEGY.md` |

오래된 시스템을 교체할 때는 `/gsd-legacy-inventory`를 먼저 실행합니다. `/gsd-roadmap`은 결정을 단계로 바꿉니다. 각 마일스톤이 끝날 때마다 GSD는 결정이 여전히 유효한지 확인합니다.

**이미 문제가 생겼다면:**

| 상황 | 실행할 명령어 |
|---|---|
| 파이프라인이 느리거나, 실패하거나, 비용이 많이 듦 | `/gsd-cicd-strategy --diagnose`가 원인이 되는 결정을 찾습니다 |
| 열려 있을지 모르는 라우트가 있음 | `/gsd-security-strategy`가 접근 가능한 대상과 보호 방법을 나열합니다 |
| 에이전트가 잊어버리거나 같은 일을 반복함 | `/gsd-context check`가 새 세션이 에이전트의 노트만으로 작업을 이어 갈 수 있는지 테스트합니다 |
| 아무도 사용하지 않는 프로젝트가 있음 | `/gsd-infrastructure-strategy --retire`가 안전한 종료를 계획합니다. GSD는 어떤 것도 직접 삭제하지 않습니다 |

## 시작하기

Node.js 22 이상이 필요합니다.

```bash
npx -y @therocketcode/gsd-core@latest
```

설치 프로그램은 어떤 도구를 사용하는지, 한 프로젝트에 설치할지 모든 프로젝트에 설치할지 묻습니다.

**새 프로젝트**

```
/gsd-new-project
```

아이디어에 관해 질문하고, 실행할 만한 전략을 추천한 다음, 로드맵을 만듭니다.

**기존 프로젝트**

```
/gsd-onboard
```

코드를 파악해 지도로 정리하고 이미 있는 문서를 가져옵니다. 한 가지 결정만 필요하다면 `/gsd-testing-strategy`처럼 해당 전략을 바로 실행하세요. 나머지 없이도 작동합니다.

그런 다음 단계마다 `/gsd-discuss-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-ship`을 반복합니다. 다음에 무엇을 해야 할지 모르겠다면 `/gsd-next`를 실행하세요.

## GSD Core를 사용하고 있었다면

위의 설치 명령어를 한 번 실행하세요. GSD 파일이 이 포크의 버전으로 바뀌고, 그 뒤로 `/gsd-update`는 이 포크를 따릅니다. `.planning/` 폴더는 계속 그대로 사용할 수 있습니다.

## 알아 두면 좋은 점

- **지원 도구:** 설치 프로그램은 Claude Code, Codex, Copilot, Cursor, OpenCode, Windsurf를 포함해 19개 도구를 지원합니다. 저희가 가장 많이 사용하는 도구는 Claude Code이며, 컨텍스트 알림 같은 일부 기능은 각 도구가 허용하는 범위에 따라 달라집니다.
- **노트는 언제나 사용자의 것입니다.** 백업은 선택 사항이고, 비공개 저장소에만 저장되며, 파일에 비밀 정보가 들어 있을 가능성이 있으면 중단됩니다.
- **전략은 추천할 뿐, 결정은 사용자가 합니다.** 어떤 전략이든 바꾸거나 건너뛸 수 있습니다.

## 문서

- [첫 프로젝트](docs/tutorials/your-first-project.md)
- [기존 코드베이스에 도입하기](docs/tutorials/onboarding-an-existing-codebase.md)
- [기존 프로젝트에서 전략 사용하기](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [모든 명령어](docs/COMMANDS.md) · [설정](docs/CONFIGURATION.md) · [작동 방식](docs/explanation/the-phase-loop.md)
- [버전별 변경 사항](CHANGELOG.md)
- [이 포크가 변경한 내용, 파일별 정리](docs/FORK-DELTA.md)

## 크레딧과 라이선스

[GSD Core](https://github.com/open-gsd/gsd-core)의 메인테이너와 기여자들이 만든 결과물을 기반으로 합니다. 위의 추가 기능이 필요하지 않다면 원본을 사용하세요.

MIT License. [LICENSE](LICENSE)를 참고하세요.
