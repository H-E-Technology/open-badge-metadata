# open-badge-metadata

Open Badges 3.0 のバッジに入れるマイクロクレデンシャルの記述子を、**値として取り出せる形で格納するための型・検証・文章生成**をまとめたパッケージです。

国内の「マイクロクレデンシャルをデジタル発行するためのガイドライン 3.0」では、学修成果や学習量など 11 の記述子が `criteria.narrative` に 1 つの文章として入ります。人は読めますが、受け取った側のウォレットは学習時間やレベルを値として取り出せません。

このパッケージは、ガイドライン 3.0 の書き方を残したまま、同じ記述子を構造化して併記する格納ルール（[docs/storage-rule.md](docs/storage-rule.md)）を実装します。

| 使い道 | 提供するもの |
| --- | --- |
| TypeScript から使う | 型（`MicroCredentialDescriptors`） |
| 構造化データを確かめる | `validateMetadata()` |
| ガイドライン 3.0 どおりの文章を作る | `toCriteriaNarrative()` |
| バッジ全体を確かめる | `validateBadge()` |
| バッジの `@context` に入れる | JSON-LD コンテキスト（`dist/rule/microcredential/v1/context.json`） |
| バッジの `credentialSchema` に入れる | JSON Schema（`dist/rule/microcredential/v1/schema.json`） |
| TypeScript 以外（Flutter など）で実装する | 上の JSON Schema と、照合用のデータ（`test-vectors.json`） |

語彙と本文の言い回しは決まりました（評価の方法の 9 種は確定の予定。[docs/open-questions.md](docs/open-questions.md)）。コンテキストと JSON Schema は、試すための置き場所（`https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/`）で配信しています。ここのファイルは書き換えることがあります。本番の URL は会社が新しく取るドメインの下に置き、その名前は未定です。

## 使い方

npm で公開します。まだ公開していません。

```bash
pnpm add @h-e-technology/open-badge-metadata zod
```

zod は `peerDependencies`（`^4.5.0`）なので、利用する側で入れます。公開している zod のスキーマ（`LocalizedText`、`MicroCredentialDescriptors` など）と `ProfileDefinition` は、利用する側の zod のスキーマとそのまま組み合わせられます。検査は zod 4.5.0（範囲の下限）と、ロックファイルの版の両方で通しています。配信している JSON Schema はロックファイルの版の zod で作っており、下限の版で作っても同じになることを CI で確かめています。

パッケージは ES モジュールです。CommonJS からも `require("@h-e-technology/open-badge-metadata")` で読めます（Node.js が ES モジュールを `require()` で読む仕組みを使います。`engines` の下限の Node.js 22.18.0 から既定で使えます）。TypeScript は、`moduleResolution` が `NodeNext` と `Bundler` のどちらでも型を読めます。下の例は、`pnpm pack` の包みを新しいプロジェクトに入れて、ES モジュール、CommonJS、TypeScript（`NodeNext` と `Bundler`）で動かすテスト（`tests/build/packed.test.ts`）で確かめています。

```ts
import {
  microCredentialProfile,
  toCriteriaNarrative,
  validateMetadata,
} from "@h-e-technology/open-badge-metadata";

const result = validateMetadata(microCredentialProfile, input);
if (!result.success) {
  console.error(result.issues);
} else {
  // バッジの credentialSubject.achievement に、構造化データと文章の両方を入れる
  const achievement = {
    microCredentialDescriptors: result.data,
    criteria: { narrative: toCriteriaNarrative(result.data) },
  };
}
```

組み立てたバッジや受け取ったバッジは、`validateBadge()` で全体を確かめられます。文章と構造化データが食い違っていれば落とします。バッジ全体の例は [examples/microcredential-badge.json](examples/microcredential-badge.json) にあります。

```ts
import { validateBadge } from "@h-e-technology/open-badge-metadata";

const checked = validateBadge(badge);
if (!checked.success) console.error(checked.issues);
```

落ちたときの `issues` は、zod の指摘（`ZodIssue`）の配列です。1 件ごとに、`path` が直す項目の場所（例: `["credentialSubject", "achievement", "microCredentialDescriptors", "learnerEffort", "totalHours"]`）、`message` が直し方を示します。

```ts
if (!checked.success) {
  for (const issue of checked.issues) console.error(`${issue.path.join(".")}: ${issue.message}`);
}
```

このルールの決まり（言語タグ、テキストの値、URL、文章との一致など）の `message` は日本語です。型の違い、決まりに無い項目、語彙に無い値などの、zod が共通で出す `message` は、zod の既定では英語です（例: `Invalid input: expected number, received string`）。日本語にするには、利用する側で zod の設定を変えます。zod は `peerDependencies` なので、利用する側の zod の設定が、このパッケージのスキーマにもかかります。

```ts
import { z } from "zod";

z.config(z.locales.ja()); // 例: 「無効な入力: 数値が期待されましたが、stringが入力されました」
```

JSON Schema はパッケージ内のファイルとして読めます。

```ts
import schema from "@h-e-technology/open-badge-metadata/schemas/microcredential.json" with { type: "json" };
```

同じファイルは、`$id` の URL（`<公開先>/schemas/<id>/<版>.json`）でも配信しています。パッケージの中では `@h-e-technology/open-badge-metadata/schemas/<id>/<版>.json` でも読めます。置き場所の決め方は [docs/storage-rule.md](docs/storage-rule.md) の 5 章にあります。ルールの版 `v1` を公開した後は、公開したプロファイルの版の JSON Schema の中身は変わらず、プロファイルの版を上げても前の版の URL で配信を続けます（[docs/releasing.md](docs/releasing.md)）。

JSON Schema の検証ツールで読み込むときは、ドラフトの版に合わせます。`schema.json` は Draft 2019-09、プロファイルの JSON Schema は Draft 2020-12 です。Ajv なら、それぞれ `ajv/dist/2019` と `ajv/dist/2020` のクラスで読み込み、`format: "uri"` のために ajv-formats を足します。`schema.json` には strict モードの `strictTuples` の警告が出るので、`strictTuples: false` を足します（検証の結果は変わりません）。詳しくは [docs/storage-rule.md](docs/storage-rule.md) の 5 章の「JSON Schema の読み込み方」にあります。

## プロファイル

| id | 内容 | 状態 |
| --- | --- | --- |
| `microcredential` | 国内フレームワーク 1.0 の記述子のうち、文章で入る 11 個の構造化データ | 評価の方法の語彙は確定の予定 |
| `eu-microcredential` | EU 理事会勧告（2022）の必須 11 項目 | 格納ルールの形になっていない。扱いは未決 |
| `completion-certificate` | 修了証明書 | 項目は未確定。扱いは未決 |

## プロファイルを足すとき

1. `src/profiles/<id>.ts` に `defineProfile()` で書く（出典は `references` に入れる）。オブジェクトは `z.strictObject()` で書き、決まりに無い項目を通さない（配信する JSON Schema の `additionalProperties: false` と結果をそろえる）
2. `src/index.ts` の export と `profiles` に足す
3. `tests/` に通る例と落ちる例を足す

項目を足す・意味を変えるなど、プロファイルの JSON Schema の中身が変わるときは、プロファイルの `version` を上げます。ルールの版 `v1` を公開した後は、公開したプロファイルの版のまま中身を変えると、CI（`pnpm test:build`）が落ちます。版の上げ方と、ルールの版との対応は [docs/releasing.md](docs/releasing.md) にあります。

## 開発

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build        # dist/ に JS・型・JSON Schema を出す
pnpm test:build   # site/ を作り、dist/ と site/ の中身、package.json の exports、パッケージに入る .map の参照先、型定義を TypeScript 6 でも読めること（TypeScript 6 は、ルートの依存とは別に、`tests/build/ts6/` にそのロックファイルの版で入れる）、pnpm pack の包みを新しいプロジェクトに入れて README と docs の例が動くことを確かめる（pnpm build の後）
```

`main` は、PR を出し、CI を通してから変えます。

署名付きのバッジを 1EdTech の検証ツールのソースで確かめる手順（Docker を使う。CI では動かさない）は [docs/production-readiness.md](docs/production-readiness.md) にあります。

## 文書

- [docs/prior-art.md](docs/prior-art.md): 先行事例の調査
- [docs/releasing.md](docs/releasing.md): 版の決まりと、新しい版を出す手順（変更履歴は [CHANGELOG.md](CHANGELOG.md)）
- [docs/storage-rule.md](docs/storage-rule.md): マイクロクレデンシャル記述子の格納ルール（案）
- [docs/open-questions.md](docs/open-questions.md): まだ決めていないこと
- [docs/production-readiness.md](docs/production-readiness.md): 本番の発行で使う前の確認（署名したバッジの検証の結果と手順）
- [docs/slides/storage-rule.md](docs/slides/storage-rule.md): 説明用のスライド（Marp）
- [SECURITY.md](SECURITY.md): 脆弱性の知らせ方
