<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code と GSD Core" width="820">

# GSD Core、Rocket Code による拡張版

**GSD Core のすべての機能に、コードを書く前のエンジニアリング上の決定と、その決定を確実に守るためのチェックを加えました。**

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.ko-KR.md)

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## これは何か

[GSD Core](https://github.com/open-gsd/gsd-core) は、AI コーディングエージェントを「議論、計画、実行、検証、リリース」という決まったループに沿って導きます。重い作業は新しいセッションで実行するため、会話が長くなっても品質が落ちません。

**これはその拡張版フォークで、[Rocket Code](https://github.com/TheRocketCodeMX) が保守しています。** 上流のリリースをすべてそのまま取り込み、本番ソフトウェアの構築と保守に必要なものを追加しています。このバージョンは GSD Core **v1.25.0** に基づいています。独立したプロジェクトであり、GSD Core チームとの提携関係はありません。

## 追加しているもの

| | GSD Core | このフォークで加わるもの |
|---|---|---|
| **コードを書く前** | 質問、調査、要件、ロードマップ | プロダクト、ドメイン、アーキテクチャ、セキュリティ、フロントエンド、テスト、インフラ、CI/CD に関する決定。いずれもプロジェクトの規模に合わせます |
| **ロードマップ** | プロジェクト開始時に作成 | これらの決定の後に作成するため、フェーズが決定に沿ったものになります |
| **計画** | フェーズの目標に照らして計画を確認 | 計画には決定の引用も必要です。引用はスクリプトが実際のファイルと照合します |
| **既存のコード** | コードベースのマップ | どの戦略も、先にプロジェクトを設定することなく単独で実行できます。チームがすでに書いた決定を読み取り、元の場所に残します。書き直しは棚卸しから始めるため、機能の漏れを防げます |
| **レビュー** | バグ、セキュリティ、品質 | レビュアーは決定が守られているかも確認します。コメントアウトされたアクセスチェックや、空のときに許可してしまうリストがあれば、その変更をブロックします |
| **検証** | テストとユーザー受け入れ | プロジェクトで可能な場合は、エージェントがユーザーと同じように機能を試し、証拠を記録します |
| **テストと CI** | – | 各変更に実際にかかるコストと、テストの完了前に変更がマージされていないかを測定します。テストスイートが際限なく増えるのを防ぐルールもあります |
| **ナレッジ** | プロジェクトとフェーズのファイル | 事実を元のコードに紐づけ、変更がないか再確認します。保存を促す控えめなリマインダー、古くなったメモを見つけるチェック、任意の非公開バックアップがあります |
| **学習** | – | `/gsd-learn` が、決定の背後にあるエンジニアリングの考え方を説明します |

**すべてに共通する原則は、エンジニアリングは多すぎず、少なすぎず、です。** どの戦略もシンプルな既定の選択肢から始まり、具体的な理由があるときだけ段階を上げ、その理由を書き残します。

## 戦略

プロジェクトに必要なものだけを実行してください。小さなツールならほとんどを省略できます。省略したステップは記録されるため、同じことを再び聞かれることはありません。

| コマンド | 決めること | 作成するもの |
|---|---|---|
| `/gsd-discover-product` | 何を、誰のために、なぜ作るのか | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | 共通の用語、本当に複雑な部分はどこか | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | コードをどう構成するか、サービスに分割するか | ADR |
| `/gsd-security-strategy` | データの機密性、権限、必要な対策 | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | 構造、状態、レンダリング、デザインシステム | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | 何をどのレベルでテストし、何をテストしないか | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | どこで動かし、どの程度のコストに収めるか | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | 必要十分な最小のパイプライン | `CICD-STRATEGY.md` |

古いシステムを置き換える場合は、最初に `/gsd-legacy-inventory` を実行します。`/gsd-roadmap` は決定をフェーズに落とし込みます。各マイルストーンの終わりに、GSD は決定が今も妥当かどうかを確認します。

**すでに問題が起きている場合:**

| 状況 | 実行するコマンド |
|---|---|
| パイプラインが遅い、失敗している、または高コスト | `/gsd-cicd-strategy --diagnose` が原因となっている決定を見つけます |
| 公開状態かもしれないルートがある | `/gsd-security-strategy` がアクセス可能なものと、その保護方法を一覧にします |
| エージェントが忘れたり、同じことを繰り返したりする | `/gsd-context check` が、新しいセッションがそのメモから作業を続けられるかをテストします |
| 誰も使っていないプロジェクトがある | `/gsd-infrastructure-strategy --retire` が安全な終了を計画します。GSD 自体が何かを削除することは決してありません |

## はじめに

Node.js 22 以降が必要です。

```bash
npx -y @therocketcode/gsd-core@latest
```

インストーラーは、使用するツールと、1 つのプロジェクトにインストールするか、すべてのプロジェクトにインストールするかを尋ねます。

**新規プロジェクト**

```
/gsd-new-project
```

アイデアについて質問し、実行する価値のある戦略を推奨してから、ロードマップを作成します。

**既存のプロジェクト**

```
/gsd-onboard
```

コードをマッピングし、すでにあるドキュメントを取り込みます。必要な決定が 1 つだけなら、`/gsd-testing-strategy` のように、その戦略を直接実行してください。ほかの部分がなくても動作します。

その後は、フェーズごとに `/gsd-discuss-phase`、`/gsd-plan-phase`、`/gsd-execute-phase`、`/gsd-verify-work`、`/gsd-ship` を繰り返します。次に何をすべきかわからないときは、`/gsd-next` を実行してください。

## GSD Core から移行する場合

上記のインストールコマンドを一度実行してください。GSD のファイルがこのフォークのものに置き換わり、以降は `/gsd-update` がこのフォークに追従します。`.planning/` フォルダーは引き続きそのまま使えます。

## 知っておきたいこと

- **対応ツール:** インストーラーは Claude Code、Codex、Copilot、Cursor、OpenCode、Windsurf を含む 19 のツールに対応しています。私たちが最もよく使っているのは Claude Code です。コンテキストのリマインダーなど一部の機能は、各ツールで何が許可されているかによって異なります。
- **メモはあなたのものです。** バックアップは任意で、保存先は非公開リポジトリのみです。ファイルに機密情報が含まれている可能性がある場合は、バックアップを停止します。
- **戦略は推奨するだけで、決めるのはあなたです。** どの戦略も変更したり省略したりできます。

## ドキュメント

- [はじめてのプロジェクト](docs/tutorials/your-first-project.md)
- [既存のコードベースに導入する](docs/tutorials/onboarding-an-existing-codebase.md)
- [既存のプロジェクトで戦略を使う](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [すべてのコマンド](docs/COMMANDS.md) · [設定](docs/CONFIGURATION.md) · [仕組み](docs/explanation/the-phase-loop.md)
- [各バージョンの変更点](CHANGELOG.md)
- [このフォークの変更内容(ファイル別)](docs/FORK-DELTA.md)

## クレジットとライセンス

メンテナーとコントリビューターの皆さんによる [GSD Core](https://github.com/open-gsd/gsd-core) を基に構築しています。上記の追加機能が不要な場合は、オリジナルをお使いください。

MIT License。詳しくは [LICENSE](LICENSE) をご覧ください。
