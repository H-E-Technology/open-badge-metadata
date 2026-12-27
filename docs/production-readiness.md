# 本番の発行で使う前の確認

構造化データ入りのバッジを本番で発行する前に、署名したバッジが OB 3.0 のバッジとして通るかを確かめた結果と、確かめる手順をまとめる。本番の発行の前に決めることは [open-questions.md](open-questions.md) の「本番の発行の前に決めること」にある。

確かめたバッジは、本番の発行と同じ形にしている（`tests/signing.ts` の `productionShapedBadge()`）。

- `@context` は VC 2.0、OB 3.0（3.0.3）、OB 3.0 の拡張用、このルールのコンテキストの 4 つ
- `credentialSubject` に `id` が無く、`identifier`（ソルト付きでハッシュしたメール。`IdentityObject`）だけを持つ
- `credentialStatus`（`BitstringStatusListEntry`、失効用）と有効期間（`validUntil`）を持つ
- `achievement.id` は `urn:uuid:`、画像は URL で持つ
- 署名は Data Integrity の `eddsa-rdfc-2022`。JSON-LD は safe mode（コンテキストに定義の無い項目があると失敗する）で処理する
- 鍵はその場で作って捨てる Ed25519 の鍵。大学と受取人は架空（`example.com`）

## 確かめたこと

| # | 確かめたこと | 結果 | どこで確かめるか |
| --- | --- | --- | --- |
| 1 | 1EdTech の検証ツールのソース（[digital-credentials-public-validator](https://github.com/1EdTech/digital-credentials-public-validator)）の `OB30Inspector` を通るか | 通る。警告が 1 つ出る（下記） | `scripts/1edtech-validator/run.sh`（CI では動かさない） |
| 2 | JSON-LD として展開でき、署名を確かめられるか | 通る。JavaScript（jsonld.js）と Java（検証ツール）の 2 つの実装で確かめた。どちらも既定の設定のままである | `tests/signed-badge.test.ts` と 1 |
| 3 | 構造化データの配列の要素が多くても、署名して確かめられるか | 通る。jsonld.js では、照合用データのすべてと、それぞれの配列を 1・2・3・4・8 件と上限の件数（100 件、`languages` は 10 件）にしたもの（評価の方法は語彙の 9 区分も）と、すべての配列を上限の件数にしたもので確かめた。検証ツールでは、照合用データのすべてと、すべての配列を 8 件にしたものを通した | `tests/signed-arrays.test.ts` と 1 |
| 4 | `credentialSubject` が `identifier` だけのバッジを、`validateBadge()`、このルールの JSON Schema、OB 3.0 本体の JSON Schema が通すか | 通る | `tests/signed-badge.test.ts` |
| 5 | `credentialStatus`（`BitstringStatusListEntry`）と有効期間を足しても通るか | 通る。`BitstringStatusListEntry` の項目は VC 2.0 のコンテキストで定義されているので、コンテキストを足す必要は無い | `tests/signed-badge.test.ts` と 1 |
| 6 | `dist/` の型定義を TypeScript 6 で読めるか | 読める。6.0.3 と、ロックファイルの版（型定義を作る版）の両方で、モジュール解決 `NodeNext` と `Bundler` の 2 通りを、型定義の中まで確かめる設定（`skipLibCheck: false`）で確かめた | `tests/build/types.test.ts`（`pnpm test:build`。CI の zod の下限のジョブでも動く） |

### 1EdTech の検証ツールの結果

`scripts/sign-test-badge.ts` が書き出したバッジ（記載例の構造化データのもの、それに `credentialStatus` を足したもの、すべての配列を 8 件にしたもの、照合用データの構造化データのもの 12 個）で、検証ツールの次の確かめがすべて通った。

- JSON-LD としての処理、`@context` と `type` の値
- OB 3.0 本体の JSON Schema と、このルールの JSON Schema（`credentialSchema` の 2 つ）
- `credentialSubject`、`issuer`
- 署名（`eddsa-rdfc-2022`。発行者の鍵は `did:key`）
- 失効（失効リストを localhost で配り、失効していないこと）、有効期限、発行日

警告は「`issuer.url`（`https://university.example.com`）に接続できない」の 1 つで、架空の URL をネットワークを切って確かめたためである。

検証ツールが本当に確かめていることは、わざと誤らせたバッジでも確かめた。

| わざと誤らせたところ | 検証ツールの結果 |
| --- | --- |
| 署名の後で、構造化データの学習時間を変えた | 署名の確認で落ちる（ERROR） |
| 必須の記述子（学修成果）を抜いて署名した | このルールの JSON Schema で落ちる（ERROR） |
| 失効リストの、そのバッジの番号のビットを立てた | 失効として落ちる（FATAL） |
| コンテキストに定義の無い項目を構造化データに入れた | 署名の時点で、safe mode の JSON-LD 処理が失敗する（署名できない） |

### 署名と構造化データ

- 構造化データは署名の対象に入る。署名の後で値を変えると、署名が通らない。配列の要素を 1 つ消す、足す、書き換えても、署名が通らない。
- 配列の順は署名の対象に入らない（コンテキストで順序の無い集合にしている。[storage-rule.md](storage-rule.md) の 5 章）。署名の後で配列だけを並べ替えると、署名は通るが、署名した `criteria.narrative` と一致しなくなり、`validateBadge()` で落ちる。表示の順は、署名した文章が固定する。
- 同じ URL のコンテキストの中身が変わると、署名したバッジは検証で通らなくなる（項目名の IRI を 1 つ変えたコンテキストで確かめた）。公開したコンテキストを書き換えてはいけない理由である。

## まだ確かめていないこと

| 確かめていないこと | 理由 | 確かめる手順 |
| --- | --- | --- |
| 配信中の 1EdTech の検証ツール（Web の画面と API） | バッジを外部のサービスに送ることになる。手元では、コンテキストと JSON Schema を写しで読ませており、URL から取れるかは確かめていない | 本番の公開先でコンテキストと JSON Schema を配った後、架空のデータで作ったバッジ（`node scripts/sign-test-badge.ts <出力先>` で作れる。URL は `src/rule.ts` の値が入る）を検証ツールに渡し、結果が上と同じになるかを見る |
| 発行者の鍵を、`did:key` でなく発行者のプロファイルの URL で示したバッジ | 検証ツールは、その URL から発行者のプロファイルを取りに行く。手元ではネットワークを切っている。このルールの項目とは関わらない部分である | 本番の発行のしくみで作ったバッジ（架空の受取人）を、上と同じく配信中の検証ツールに渡す |
| 本番の発行のしくみでの署名 | このリポジトリの外のしくみである | 本番の鍵と同じ方式で、記述子入りのバッジ（配列の要素が 4 つ以上のものを含む。`node scripts/sign-test-badge.ts` の `badge-many-items.json` と同じ構造化データ）に署名し、上の 1 と同じ結果になるかを見る。JSON-LD のコンテキストを手元に同梱して処理する実装では、OB 3.0 の拡張用（`https://purl.imsglobal.org/spec/ob/v3p0/extensions.json`）とこのルールのコンテキストも同梱する（同梱が無いと、署名でも検証でも JSON-LD の処理が失敗する） |
| このルールを知らないウォレットでの扱い | 外部のサービスである | 公開先でコンテキストと JSON Schema を配った後、架空のデータで作ったバッジを、それぞれのウォレットに取り込み、取り込めること、検証が通ること、`criteria.narrative` の文章が表示されることを見る。構造化データを読まないウォレットでも、この 3 つができればよい |
| このルールの JSON Schema の `pattern` が、Java の正規表現でも ECMAScript と同じ判定になるか | 1 では、例の値が通ることと、必須の項目が無いと落ちることだけを見た | [storage-rule.md](storage-rule.md) の 5 章のとおり、`pattern` の判定は ECMAScript と Python で突き合わせている。Java で使うときは、同じやり方で突き合わせる |

## 1EdTech の検証ツールで確かめる手順

Docker が要る。`pnpm build` の後に動かす。

```bash
pnpm build
scripts/1edtech-validator/run.sh <作業用のディレクトリ>
```

`run.sh` は次を行う。

1. 検証ツールのソースを、決まったコミット（`run.sh` の `VALIDATOR_COMMIT`）で取る。
2. 検証ツールの、コンテキストの同梱表（`CachingDocumentLoader`）に、このルールのコンテキストを 1 行足す。JSON Schema も手元の写し（`dist/rule/microcredential/v1/schema.json`）を読ませる（`scripts/1edtech-validator/ObmBadgeTest.java`）。
3. `scripts/sign-test-badge.ts` で、署名付きのバッジ（`credentialStatus` の無いものと、あるもの、すべての配列を 8 件にしたもの、照合用データの構造化データのもの）と、失効リストを書き出す。
4. Docker の Maven で検証ツールをビルドする。ここでは依存の取得にネットワークを使う。
5. ネットワークを切ったコンテナで、バッジを検証ツールの `OB30Inspector` に通す。失効リストは、コンテナの中で `http://localhost:8000/status/1` で配る。

VALID でない項目と、バッジごとの結果（`VALID`、`WARNING`、`ERROR`、`FATAL`）を出す。どれかのバッジが `VALID` か `WARNING` でなければ失敗する。報告の全体は `<作業用のディレクトリ>/report.txt` にある。

検証ツールの版を上げるときは、`VALIDATOR_COMMIT` を変えて動かし直す。
