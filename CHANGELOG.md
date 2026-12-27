# 変更履歴

パッケージの版（npm）ごとに、含むルールの版と、変わったことを書く。ルールの版、パッケージの版、Git のタグの関係は [docs/releasing.md](docs/releasing.md) にある。

## 未公開

パッケージは npm に公開していない。ルールの版も、公開した版は無い（`published/` に版が無い）。

### ルールの版 `v1`（公開前）

試すための置き場所（`https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/`）で配信している。公開するまでは、中身が変わることがある。

- 国内のマイクロクレデンシャルのフレームワーク 1.0 の、文章で入る 11 の記述子を、`credentialSubject.achievement.microCredentialDescriptors` に構造化して入れる（[docs/storage-rule.md](docs/storage-rule.md)）。
- 公開するファイル: JSON-LD コンテキスト（`context.json`）、バッジ全体に当てる JSON Schema（`schema.json`）、照合用のデータ（`test-vectors.json`）。
- 語彙と本文の言い回しの決まりは [docs/open-questions.md](docs/open-questions.md) にある。
- 配列の件数は 100 件（授業言語 `languages` は 10 件）、テキストの言語の数は 10、文字列の長さは、テキストの値とバッジ本体の発行機関の名前・名称・内容が 10,000 文字、URL・組織の識別子・言語タグが 2,048 文字まで（コードポイントで数える。[docs/storage-rule.md](docs/storage-rule.md) の 4 章）。配信している `schema.json` とプロファイルの JSON Schema には `maxItems`、`maxProperties`、`maxLength` が入っている。これを超える値は、試すための置き場所の前の中身では通っていたものでも通らない（10,000 文字を超える `achievement.description` など）。

### パッケージ

- 構造化データの型と検証（`validateMetadata()`）、`criteria.narrative` の文章の生成（`toCriteriaNarrative()`）、バッジ全体の検証（`validateBadge()`）、JSON Schema の生成。
- プロファイル: `microcredential`、`eu-microcredential`、`completion-certificate`。プロファイルの版は 3 つとも `0.1.0`（公開前。試すための置き場所の `<公開先>/schemas/<id>/0.1.0.json` で配信している）。
- プロファイルの JSON Schema: `dist/schemas/<id>.json` と、`$id` の URL と同じ並びの `dist/schemas/<id>/<版>.json`。
- ES モジュールで、CommonJS からも `require()` で読める（Node.js 22.18.0 以上）。
- 上限の値の定数（`ARRAY_MAX_ITEMS`、`LANGUAGES_MAX`、`TEXT_MAX_LENGTH`、`URL_MAX_LENGTH`、`LANGUAGE_TAG_MAX_LENGTH`）。`validateMetadata()` と `validateBadge()` は、上限より長い値を正規表現に掛ける前に断り、とても長い値でも例外を投げずに `success: false` を返す。
