<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code e GSD Core" width="820">

# GSD Core, aprimorado pela Rocket Code

**Tudo o que o GSD Core oferece, mais as decisões de engenharia que vêm antes do código e as verificações que garantem que elas sejam cumpridas.**

[English](README.md) · [Español](README.es.md) · **Português** · [简体中文](README.zh-CN.md) · [日本語](README.ja-JP.md) · [한국어](README.ko-KR.md)

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## O que é este projeto

O [GSD Core](https://github.com/open-gsd/gsd-core) guia agentes de programação com IA por um ciclo fixo: discutir, planejar, executar, verificar, entregar. O trabalho pesado roda em sessões novas, para que a qualidade não caia à medida que a conversa cresce.

**Este é um fork aprimorado dele, mantido pela [Rocket Code](https://github.com/TheRocketCodeMX).** Incorporamos por completo as versões do projeto original e acrescentamos o que precisamos para criar e manter software em produção. Esta versão é baseada no GSD Core **v1.25.0**. É um projeto independente, sem afiliação com a equipe do GSD Core.

## O que acrescentamos

| | GSD Core | O que este fork acrescenta |
|---|---|---|
| **Antes do código** | Perguntas, pesquisa, requisitos, roadmap | Decisões de produto, domínio, arquitetura, segurança, frontend, testes, infraestrutura e CI/CD, cada uma na medida do seu projeto |
| **Roadmap** | Escrito no início do projeto | Escrito depois dessas decisões, para que as fases as sigam |
| **Planejamento** | Planos conferidos com o objetivo da fase | Os planos também precisam citar as suas decisões; um script confere as citações com os arquivos reais |
| **Código existente** | Um mapa da base de código | Qualquer estratégia roda sozinha, sem precisar configurar um projeto antes. Ela lê as decisões que sua equipe já escreveu e as deixa onde estão. Reescritas começam com um inventário, para que nenhuma funcionalidade se perca |
| **Revisão** | Bugs, segurança e qualidade | O revisor também confere as suas decisões. Uma verificação de acesso comentada no código, ou uma lista que libera o acesso quando está vazia, bloqueia a mudança |
| **Verificação** | Testes e aceitação do usuário | O agente também experimenta a funcionalidade como um usuário faria, quando o projeto permite, e registra as evidências |
| **Testes e CI** | – | Mede quanto cada mudança realmente custa e se há mudanças integradas antes de os testes terminarem. Regras que impedem a suíte de crescer sem limite |
| **Conhecimento** | Arquivos do projeto e das fases | Fatos ligados ao código de onde vieram e reconferidos para detectar mudanças. Lembretes discretos para salvá-los, uma verificação que encontra notas desatualizadas e um backup privado opcional |
| **Aprendizado** | – | `/gsd-learn` explica as ideias de engenharia por trás das decisões |

**O princípio por trás de tudo: nem engenharia demais, nem de menos.** Cada estratégia parte de um padrão simples e só avança por um motivo concreto, que ela deixa por escrito.

## As estratégias

Rode as que o seu projeto precisa. Uma ferramenta pequena pula a maioria delas, e as etapas puladas ficam registradas para que você não receba a mesma pergunta de novo.

| Comando | O que decide | O que escreve |
|---|---|---|
| `/gsd-discover-product` | O que construir, para quem e por quê | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | O vocabulário comum; onde está a complexidade real | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | Como organizar o código e se vale a pena dividi-lo em serviços | Um ADR |
| `/gsd-security-strategy` | Sensibilidade dos dados, permissões, controles exigidos | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | Estrutura, estado, renderização, design system | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | O que testar, em que nível, e o que não testar | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | Onde roda e quanto deve custar | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | O menor pipeline que seja suficiente | `CICD-STRATEGY.md` |

`/gsd-legacy-inventory` vem primeiro quando você está substituindo um sistema antigo. `/gsd-roadmap` transforma as decisões em fases. No fim de cada marco, o GSD verifica se as decisões continuam válidas.

**Quando algo já está errado:**

| Você tem | Rode |
|---|---|
| Um pipeline lento, quebrado ou caro | `/gsd-cicd-strategy --diagnose` encontra a decisão que causa o problema |
| Rotas que podem estar abertas | `/gsd-security-strategy` lista o que pode ser acessado e como proteger |
| Um agente que esquece ou se repete | `/gsd-context check` testa se uma nova sessão conseguiria continuar a partir das notas dele |
| Um projeto que ninguém usa | `/gsd-infrastructure-strategy --retire` planeja um encerramento seguro. O GSD nunca exclui nada por conta própria |

## Primeiros passos

Você precisa do Node.js 22 ou mais recente.

```bash
npx -y @therocketcode/gsd-core@latest
```

O instalador pergunta qual ferramenta você usa e se a instalação é para um projeto ou para todos.

**Projeto novo**

```
/gsd-new-project
```

Ele faz perguntas sobre a sua ideia, recomenda quais estratégias vale a pena rodar e depois monta o roadmap.

**Projeto existente**

```
/gsd-onboard
```

Ele mapeia o código e incorpora os documentos que você já tem. Se você só precisa de uma decisão, rode essa estratégia diretamente, por exemplo `/gsd-testing-strategy`: ela funciona sem o resto.

Depois, repita em cada fase: `/gsd-discuss-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-ship`. Se não souber qual é o próximo passo, rode `/gsd-next`.

## Se você já usa o GSD Core

Rode uma vez o comando de instalação acima. Ele substitui os arquivos do GSD pelas versões deste fork e, a partir daí, `/gsd-update` passa a seguir este fork. Sua pasta `.planning/` continua funcionando.

## Bom saber

- **Ferramentas compatíveis:** o instalador cobre 19, incluindo Claude Code, Codex, Copilot, Cursor, OpenCode e Windsurf. O Claude Code é onde mais o usamos, e alguns recursos, como os lembretes de contexto, dependem do que cada ferramenta permite.
- **Suas notas continuam sendo suas.** Os backups são opcionais, vão apenas para um repositório privado e são interrompidos se um arquivo puder conter um segredo.
- **Elas recomendam; você decide.** Você pode mudar ou pular qualquer estratégia.

## Documentação

- [Seu primeiro projeto](docs/tutorials/your-first-project.md)
- [Como adotar o GSD em uma base de código existente](docs/tutorials/onboarding-an-existing-codebase.md)
- [Como usar uma estratégia em um projeto existente](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [Todos os comandos](docs/COMMANDS.md) · [Configuração](docs/CONFIGURATION.md) · [Como funciona](docs/explanation/the-phase-loop.md)
- [O que mudou em cada versão](CHANGELOG.md)
- [Exatamente o que este fork muda, arquivo por arquivo](docs/FORK-DELTA.md)

## Créditos e licença

Construído sobre o [GSD Core](https://github.com/open-gsd/gsd-core), feito por seus mantenedores e colaboradores. Se você não precisa dos acréscimos acima, use o original.

MIT License. Veja [LICENSE](LICENSE).
