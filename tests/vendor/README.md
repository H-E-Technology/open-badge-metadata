# tests/vendor

テストで使う、外部のファイル（JSON Schema・JSON-LD のコンテキスト）の写し。テストはネットワークを使わず、ここにある写しを読む。

## ob_v3p0_achievementcredential_schema.json

Open Badges 3.0 本体の JSON Schema（AchievementCredential）。`src/rule.ts` の `OB_CREDENTIAL_SCHEMA_URL` が指すもの。`tests/ob3-schema.test.ts` が使う。

- 取得元: https://purl.imsglobal.org/spec/ob/v3p0/schema/json/ob_v3p0_achievementcredential_schema.json
- 取得日: 2026-11-26
- 取得時の HTTP ヘッダー: `Last-Modified: Thu, 23 Oct 2025 12:27:25 GMT`、`ETag: "1b896-641d28e3e0176"`
- SHA-256: `b7358e895f492e74055dc6bfc7ffc420d0e497f90c4579fb83d9519b86d393ea`
- 中身は取得したまま変えていない。

## context-3.0.3.json

Open Badges 3.0 の JSON-LD のコンテキスト。`src/rule.ts` の `OB_CONTEXT_URL` が指すもので、`@context` の 2 番目に書ける唯一の URL。`tests/jsonld.test.ts` が、この URL の中身としてこの写しを使う。

- 取得元: https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json
- 取得日: 2026-12-14
- 取得時の HTTP ヘッダー: `Last-Modified: Mon, 29 Jun 2026 10:20:21 GMT`、`ETag: "38e5-65561ce4c6513"`
- SHA-256: `3d34f4d4ef1bce691106e63798beb5e7b862ba841423f5ee1e53ab7ddf3bca84`
- 中身は取得したまま変えていない。

npm の `@digitalcredentials/open-badges-context`（3.0.0）にも同じ URL の写しがあるが、配信中のものより古い（配信中のものにある `endorsementJwt` と `jti` が無い）ので、この URL には使わない。

## ここに置かないもの

次のコンテキストは、npm のパッケージの写しを `tests/jsonld.test.ts` で使う。配信中のものと同じであることは、下の定期の確認で確かめている。

- `https://purl.imsglobal.org/spec/ob/v3p0/extensions.json`（`OB_EXTENSIONS_CONTEXT_URL`）: `@digitalcredentials/open-badges-context`
- `https://www.w3.org/ns/credentials/v2`（`VC_CONTEXT_URL`）: `@digitalbazaar/credentials-context`

`context-3.0.1.json` など、`@context` の 2 番目に書けないほかの版は、それが落ちることを確かめるテストでだけ使うので、npm のパッケージの写しのままにする。

## 著作権

1EdTech のファイル（この 2 つのファイルと、npm のパッケージの写しのうち 1EdTech のもの）の著作権は 1EdTech Consortium, Inc. にある（© 1EdTech® Consortium, Inc. All Rights Reserved.）。
これらのファイルには、リポジトリの MIT ライセンスは及ばない。
利用の条件は、1EdTech の仕様のライセンス（https://www.1edtech.org/standards/specification-license）と、
Open Badges 3.0 の仕様（https://www.imsglobal.org/spec/ob/v3p0/）の IPR and Distribution Notice に従う。
これらのファイルは npm のパッケージには入らない（`package.json` の `files` は `dist` と `src` だけで、`tests` は入らない）。

## 配信中のものとの比較と更新のしかた

1EdTech は同じ URL のまま中身を書き換えることがある。`pnpm check:upstream`（`scripts/check-upstream.ts`）が、ここにある写しと上の npm のパッケージの写しを配信中のものと比べ、違えば失敗する。取りに行く先が応答しないときは、1 つの URL につき 30 秒で「取得できない」として失敗する。GitHub Actions の `Upstream`（`.github/workflows/upstream.yml`）が、これを週に 1 回と手動で走らせる。

写しを更新するときは、取得元から取り直して置き換え、上の取得日、ヘッダー、SHA-256 を書き換える。`tests/vendor.test.ts` が、ここにあるファイルの SHA-256 とこの README の値が一致するかを確かめる。npm のパッケージの写しが配信中のものと違ってきたら、そのコンテキストもここに置き、`tests/jsonld.test.ts` でこの写しを使うようにする。
