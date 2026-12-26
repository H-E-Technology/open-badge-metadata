# 変更履歴

パッケージの版（npm）ごとに、含むルールの版と、変わったことを書く。ルールの版、パッケージの版、Git のタグの関係は [docs/releasing.md](docs/releasing.md) にある。

## 未公開

パッケージは npm に公開していない。ルールの版も、公開した版は無い（`published/` に版が無い）。

### ルールの版 `v1`（公開前）

試すための置き場所（`https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/`）で配信している。公開するまでは、中身が変わることがある。

- 国内のマイクロクレデンシャルのフレームワーク 1.0 の、文章で入る 11 の記述子を、`credentialSubject.achievement.microCredentialDescriptors` に構造化して入れる（[docs/storage-rule.md](docs/storage-rule.md)）。
- 公開するファイル: JSON-LD コンテキスト（`context.json`）、バッジ全体に当てる JSON Schema（`schema.json`）、照合用のデータ（`test-vectors.json`）。
- 語彙と本文の言い回しの決まりは [docs/open-questions.md](docs/open-questions.md) にある。

### パッケージ

- 構造化データの型と検証（`validateMetadata()`）、`criteria.narrative` の文章の生成（`toCriteriaNarrative()`）、バッジ全体の検証（`validateBadge()`）、JSON Schema の生成。
- プロファイル: `microcredential`、`eu-microcredential`、`completion-certificate`。プロファイルの版は 3 つとも `0.1.0`（公開前。試すための置き場所の `<公開先>/schemas/<id>/0.1.0.json` で配信している）。
- プロファイルの JSON Schema: `dist/schemas/<id>.json` と、`$id` の URL と同じ並びの `dist/schemas/<id>/<版>.json`。
- ES モジュールで、CommonJS からも `require()` で読める（Node.js 22.18.0 以上）。
