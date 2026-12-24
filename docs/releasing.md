# 版の決まりと、新しい版を出す手順

署名したバッジには、コンテキストと JSON Schema の URL が入り、後から変えられない。同じ URL の中身が変わると、署名したバッジは検証で通らなくなる。そのため、公開した版のファイルは書き換えず、変えるときは次の版として別の URL に出す。

変更の履歴は [CHANGELOG.md](../CHANGELOG.md) にある。

## 3 つの版

| 版 | 書き方 | どこに出るか | 上げるとき |
| --- | --- | --- | --- |
| ルールの版 | `v1`、`v2`、… | 公開先の URL（`<公開先>/microcredential/<版>/`）。`src/rule.ts` の `RULE_VERSION` | 公開した版の 3 つのファイル（`context.json`、`schema.json`、`test-vectors.json`）の中身が変わるとき。項目や語彙を足す・変える、本文の言い回しを変える、検証の決まりを変える、照合用のデータを足す、がどれも当たる。公開する前の版は、上げずに自由に変える |
| パッケージの版 | semver（`1.0.0`） | `package.json` の `version`。npm | 下の「パッケージの版の上げ方」 |
| プロファイルの版 | semver（`0.1.0`） | `defineProfile()` の `version`。プロファイルの JSON Schema の `$id`（`<公開先>/schemas/<id>/<版>.json`） | プロファイルの JSON Schema の中身が変わるとき。項目を足す・意味を変える、検証の決まりを変える、説明を変える、がどれも当たる。公開する前のプロファイルの版は、上げずに自由に変える。プロファイルの JSON Schema はバッジには入らない（下の「プロファイルの版とルールの版」） |

### プロファイルの版とルールの版

プロファイルの版は、ルールの版と別に上げる。ルールの版を上げても、中身の変わらないプロファイルの版は上げない。対応は次のとおり。

- **`microcredential` プロファイル**: その構造化データの決まりは、ルールの `schema.json` に埋め込まれている。このプロファイルの項目や決まりを変えると `schema.json` も変わるので、ルールの版とプロファイルの版の両方を上げる。プロファイルの名前と説明（`defineProfile()` の `title` と `description`）は `schema.json` に入らないので、それだけを変えたときは、プロファイルの版だけを上げる。
- **ほかのプロファイル**（`eu-microcredential`、`completion-certificate`）: ルールのファイルには入らない。ルールの版と関係なく、プロファイルの版だけを上げる。
- **公開する時点**: ルールの版を公開するとき、そのときのすべてのプロファイルの版の JSON Schema も公開する（`published/schemas/` に固定する）。今のルールの版が公開した版である間に、プロファイルの版を上げたときは、その版の JSON Schema を同じ PR で `published/schemas/` に足して公開する。今のルールの版が公開した版なのに、今のプロファイルの版の JSON Schema が `published/schemas/` に無いと、`tests/published.test.ts` が落ちる。
- ルールの版を公開したときの、各プロファイルの版は、[CHANGELOG.md](../CHANGELOG.md) のその版の項に書く。

### パッケージの版の上げ方

- **メジャー**: ルールの版を上げたとき。`validateBadge()` は今の版（`RULE_VERSION`）のコンテキストと JSON Schema の URL を求めるので、ルールの版を上げると、前の版のバッジを通さなくなる。公開している関数や型を、互換の無い形に変えたときも上げる。
- **マイナー**: 互換のある追加（関数、プロファイル、型の追加）。
- **パッチ**: 公開した版のファイルを変えない直し（文書、型の注釈、内部の直し）。

パッケージの各版は、`dist/rule/microcredential/` に、今の版のファイル（ソースから作る）と、それより前の公開した版のファイル（`published/` から写す）をすべて含む。前の版のコンテキストを手元に同梱して処理する実装は、新しいパッケージからも前の版のファイルを読める。プロファイルの JSON Schema も同じで、`dist/schemas/<id>/<版>.json` に、今のプロファイルの版（ソースから作る）と、公開したプロファイルの版（`published/schemas/` から写す）をすべて含む（`dist/schemas/<id>.json` は今のプロファイルの版）。

### Git のタグ

- npm に公開したコミットに、`v<パッケージの版>`（例: `v1.0.0`）のタグを付ける。
- ルールの版にはタグを付けない。ルールの版を公開したことは、`published/microcredential/<版>/` を足したコミットと、[CHANGELOG.md](../CHANGELOG.md) の、その版を最初に含むパッケージの版の項に残る。
- ルールの版の `v1` と、パッケージの版のタグ `v1.0.0` は別のものである。文書では「ルールの版 `v1`」「パッケージの版 `1.0.0`」と書き分ける。

## 公開した版の固定

`published/<ルール>/<版>/` に、その版で公開したファイルを固定して置く。このディレクトリがある版が、公開した版である。公開する前の版は、`published/` に無いので、自由に変えられる。

プロファイルの JSON Schema は、`published/schemas/<プロファイルの id>/<プロファイルの版>.json` に固定して置く。並びは配信の URL（`<公開先>/schemas/<id>/<版>.json`）と同じ。このファイルがあるプロファイルの版が、公開したプロファイルの版である。プロファイルの版を上げても、公開した前のプロファイルの版の JSON Schema は、前の版の `$id` の URL で配信を続ける。

固定し始めるのは、ルールの版 `v1` を公開するときである。今は試すための置き場所（`draft/`）で配信していて、ルールのファイルと同じく、プロファイルの JSON Schema も自由に変えられる。プロファイルの JSON Schema の `$id` は `RULE_BASE_URL` を含むので、`v1` を公開するときに本番の公開先に変えると、`$id` も中身も変わる。そのため、`draft/` の `$id` のファイルは固定しない。

| 仕組み | 確かめること | どこで |
| --- | --- | --- |
| ビルドの結果との比較 | 公開した版のファイルが、`dist/rule/` と `site/` のファイルとバイト単位で同じ。今の版が公開した版なら、ソースから作ったファイルが固定したファイルと同じでなければならないので、ソースを変えて公開した版のファイルが変わると落ちる | `tests/build/published.test.ts`（`pnpm test:build`） |
| 固定したファイルの変更の禁止 | `published/<ルール>/<版>/` の下のファイルは、追加だけを許す。変更と削除（名前の変更を含む）は落とす | CI の「公開した版のファイル」（`scripts/check-published.ts`。PR の基のコミットと比べる） |
| 公開した版の形 | 版の書き方（`v` と番号）、3 つのファイルがそろっていること、今の版より新しくないこと、JSON Schema の `$id` が今の公開先の URL であること（公開した後に公開先を変えていないこと）、公開先が試すための置き場所（パスに `draft` を含む）でないこと | `tests/published.test.ts` |

公開したプロファイルの版の JSON Schema（`published/schemas/<id>/<版>.json`）も、同じ 3 つの仕組みで確かめる。

- ビルドの結果との比較: `dist/schemas/<id>/<版>.json` と、`site/` の `$id` の URL のファイルとバイト単位で同じ。今のプロファイルの版が公開した版なら、ソースから作ったプロファイルの JSON Schema が固定したファイルと同じでなければならないので、公開したプロファイルの版のまま（版を上げ忘れて）プロファイルを変えると落ちる。
- 固定したファイルの変更の禁止: `published/schemas/<id>/` の下のファイルも、追加だけを許す。
- 公開したプロファイルの版の形: `published/schemas/<id>/` に `<版>.json`（版は `x.y.z`）だけがあること、今のプロファイルの版より新しくないこと、`$id` が今の公開先の URL であること、公開先が試すための置き場所でないこと。今のルールの版が公開した版なら、すべてのプロファイルの今の版の JSON Schema があること。

ビルドは、公開した版のファイルを `published/` から写す。今の版でない公開した版は `dist/rule/` に、今のプロファイルの版でない公開したプロファイルの版は `dist/schemas/<id>/` に写し（`scripts/generate-json-schemas.ts`）、GitHub Pages で配信する `site/` には、公開したすべての版と、公開したすべてのプロファイルの版を `published/` から置く（`scripts/build-site.ts`）。

## 公開先の切り替え

公開先は `src/rule.ts` の `RULE_BASE_URL` の 1 か所で決まる。次はすべて、この値から作る。

- コンテキストと JSON Schema の URL（`CONTEXT_URL`、`CREDENTIAL_SCHEMA_URL`）
- 項目名の IRI の先頭（`VOCAB_URL`）
- プロファイルの JSON Schema の `$id`
- GitHub Pages で配信する `site/` の中の並び。GitHub Pages のプロジェクトのサイト（`https://<組織>.github.io/<リポジトリ>/`）では、パスの 1 つ目（リポジトリ名）を除いた残りが `site/` の中の置き場所になり、独自のドメインでは、パスがそのまま置き場所になる（`scripts/published.ts` の `sitePathSegments()`）

`RULE_BASE_URL` を変えると、次はテストが落ちるので、合わせて書き換える。

- 記載例（`examples/microcredential-badge.json` と、[storage-rule.md](storage-rule.md) の 7 章の JSON）。`validateBadge()` を通ることと、2 つが同じことを確かめている。

次は文章なので、テストでは確かめない。合わせて書き換える。

- [README.md](../README.md)、[storage-rule.md](storage-rule.md) の 5 章、[スライド](slides/storage-rule.md) に書いた URL

独自のドメインで配信するには、GitHub のリポジトリの設定で、GitHub Pages に独自のドメインを設定する（DNS の設定と HTTPS の強制を含む）。`pages.yml` は GitHub Actions で配信するので、`CNAME` のファイルは要らない。GitHub Pages は、独自のドメインを設定すると、`github.io` の URL を独自のドメインへ転送する。

## v1 を公開する手順

1. 本番のドメインを取り、GitHub Pages に設定する（上の「公開先の切り替え」）。
2. `src/rule.ts` の `RULE_BASE_URL` を本番の公開先にする（`draft` を含めない）。記載例と文書の URL をそろえる。
3. 各プロファイルの版を決める（`0.1.0` のままにするか、上げるか）。`v1` を公開した後は、プロファイルの JSON Schema の中身を変えるたびに版を上げる。そのうえで `pnpm build` の後、`dist/rule/microcredential/v1/` の 3 つのファイルを `published/microcredential/v1/` に写し、各プロファイルの今の版の `dist/schemas/<id>/<版>.json` を `published/schemas/<id>/<版>.json` に写す。`published/README.md` の「まだ公開した版は無い」を消す。

   ```bash
   mkdir -p published/microcredential/v1
   cp dist/rule/microcredential/v1/*.json published/microcredential/v1/
   for dir in dist/schemas/*/; do
     id="$(basename "$dir")"
     mkdir -p "published/schemas/$id"
     cp "$dir"*.json "published/schemas/$id/"
   done
   ```

4. [CHANGELOG.md](../CHANGELOG.md) の「未公開」を、パッケージの版 `1.0.0` とルールの版 `v1` の公開の項にし、公開した各プロファイルの版を書く。`package.json` の `version` を `1.0.0` にする。
5. PR を作り、CI（`pnpm test:build` と「公開した版のファイル」）が通ることを確かめてからマージする。GitHub Pages は、`published/` のファイルを配信する。
6. 配信を確かめる。3 つのファイルとプロファイルの JSON Schema の URL が、転送なしに `200` を返すこと、`Access-Control-Allow-Origin: *` が付くこと、中身が `published/` のファイルとバイト単位で同じことを見る。

   ```bash
   for f in published/microcredential/v1/*.json published/schemas/*/*.json; do
     url="<公開先>/${f#published/}"
     curl -sI "$url" | grep -iE '^(HTTP|location|access-control-allow-origin)'
     curl -s "$url" | cmp - "$f" && echo "$f: 同じ"
   done
   ```

7. マージしたコミットに `v1.0.0` のタグを付け、npm に公開する。

## v2 を足す手順

1. `src/rule.ts` の `RULE_VERSION` を `v2` にする。`v1` は `published/microcredential/v1/` に残り、ビルドは `v1` のファイルも `dist/` と `site/` に置く。
2. 項目、語彙、言い回し、検証の決まりを変える。照合用のデータも足す。`v2` は公開する前なので、何度でも変えられる。`microcredential` プロファイルの JSON Schema が変わるなら、プロファイルの版も上げる（上げないと、公開したプロファイルの版の JSON Schema と違うので `pnpm test:build` が落ちる）。上げたプロファイルの版は、`v2` を公開するまで公開前で、何度でも変えられる。`RULE_VERSION` を上げたまま main に入れると、公開先の `v2` の URL で、公開前の `v2` のファイルが配信される（配信のトップページに「公開前の版」と出る）。公開前の版の URL は、バッジに入れない。
3. 公開するときは、`dist/rule/microcredential/v2/` の 3 つのファイルを `published/microcredential/v2/` に写す。プロファイルの JSON Schema も、v1 の手順の 3 のコマンドの `for` の部分で `published/schemas/` に写す。`dist/schemas/<id>/` の、前に公開したプロファイルの版のファイルは `published/schemas/` から写したものなので、中身は変わらず、`published/schemas/` にまだ無い今のプロファイルの版だけが足される。CHANGELOG にパッケージのメジャーの版（`2.0.0`）とルールの版 `v2` の項と、公開した各プロファイルの版を書く。以降は v1 の手順の 5〜7 と同じ。

`v1` を残すこと:

- `published/microcredential/v1/` は消さない。消すと、CI の「公開した版のファイル」が落とす。`v1` のバッジは、`v2` を出した後も検証される。
- `published/schemas/` の、`v1` と一緒に公開したプロファイルの版の JSON Schema も消さない。プロファイルの版を上げた後も、前の版の `$id` の URL で配信を続ける。
- `validateBadge()` は今の版のバッジだけを確かめる。`v1` のバッジは、`v1` が今の版だったパッケージの版（`1.x`）で確かめる。新しいパッケージで前の版のバッジも確かめられるようにするには、版ごとに `validateBadge()` と文章の作り方を選ぶ形に変える必要がある（まだ無い）。
