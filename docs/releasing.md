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

- npm に公開したコミットに、`v<パッケージの版>`（例: `v1.0.0`）のタグを付ける。タグを push すると、GitHub Actions の `Publish`（`.github/workflows/publish.yml`）が npm に公開する（下の「npm への公開」）。手元から出した最初の試用の版だけは、タグを push しない。
- ルールの版にはタグを付けない。ルールの版を公開したことは、`published/microcredential/<版>/` を足したコミットと、[CHANGELOG.md](../CHANGELOG.md) の、その版を最初に含むパッケージの版の項に残る。
- ルールの版の `v1` と、パッケージの版のタグ `v1.0.0` は別のものである。文書では「ルールの版 `v1`」「パッケージの版 `1.0.0`」と書き分ける。

## npm への公開

npm への公開は、GitHub Actions の `Publish`（`.github/workflows/publish.yml`）が、npm の trusted publishing（OIDC）で行う。シークレットは使わない。`Publish` は `v*` のタグの push でだけ動き、PR や main への push（マージ）では動かない。

`Publish` がすること:

1. タグがパッケージの版（`package.json` の `version` に `v` を付けたもの）と同じで、タグのコミットが main にあることを確かめる。違えば公開しない。
2. `pnpm publish --provenance --access public --no-git-checks` で公開する。`prepublishOnly` が `pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm test:build` を順に動かし、どれかが落ちれば公開しない。`--provenance` を付けているので、出所の証明（provenance）を作れないときも公開しない。`--no-git-checks` は、pnpm の git の確認（今のブランチが `main` か、手元の変更が無いか、リモートより古くないか）を切る。タグの push で動くジョブはタグを取り出すので、HEAD がブランチに付いておらず、この確認が `ERR_PNPM_GIT_UNKNOWN_BRANCH` で止まるためである。ブランチの確認は、1 の確認が代わりに行う。
3. dist-tag は、版に `-` を含む試用の版（`1.0.0-rc.1` など）は `next`、ほかは `latest` にする。

ジョブは GitHub の environment「`npm`」で動く。environment に承認者を付けておくと、承認するまで公開は始まらない。

CI（`.github/workflows/ci.yml` の「npm への公開の dry-run」）は、PR と main への push のたびに、HEAD をブランチから外した状態で、`Publish` と同じ引数の `pnpm publish` を `--dry-run` で動かす（npm にはログインせず、公開もしない。`--provenance` は GitHub Actions の OIDC のトークンが要るので外す）。2 つの引数がそろっていることは `tests/workflows.test.ts` が確かめる。

手元から `pnpm publish` したときも、`prepublishOnly` が同じ確認（`pnpm test:build` まで）を動かす。手元からの公開には出所の証明が付かないので、手元から出すのは、下の最初の試用の版だけにする。

### `Publish` が落ちたとき

`Publish` は、タグのコミットのワークフローとソースで動く。ワークフローやソースを直すコミットを main に入れても、もとのタグは直す前のコミットを指したままなので、GitHub Actions の「Re-run」では直らない。次の順で戻す。

1. その版が npm に出たかを確かめる。

   ```bash
   pnpm view @h-e-technology/open-badge-metadata@<版> version
   ```

2. **出ていない**（版が表示されない。パッケージそのものがまだ npm に無いときは `E404` になる）とき: 直す PR を作って main にマージし、リモートのタグを消して、直したコミットに同じタグを付け直す。`package.json` の版と CHANGELOG の項は変えない。

   ```bash
   git fetch origin
   git push origin :refs/tags/v<版>
   git tag -d v<版>
   git tag v<版> <直した後の main のコミット>
   git push origin v<版>
   ```

3. **出た**とき: npm は、一度出た版の番号を、取り消した後も使い直させない。同じ版の番号で出し直さず、パッチの版を上げた PR（`package.json` の `version` と CHANGELOG の項）をマージして、その版のタグを付ける。出た版に誤りがあるときは、`npm deprecate` で利用者に知らせる。
4. trusted publishing は、設定してから 2 日のうちに一度公開しないと無効になる（下の「最初の公開の前に用意すること」の 4）。直すのに 2 日を超えたときは、タグを付け直す前に、npmjs.com で設定し直す。

### 最初の公開の前に用意すること

npm の trusted publishing は、npm にあるパッケージにしか設定できない（npm の文書の [npm trust](https://docs.npmjs.com/cli/v11/commands/npm-trust) の「Package must exist」）。そのため、最初の 1 回だけ、オーナーが手元から試用の版を出し、その後で trusted publishing を設定して、`1.0.0` からは `Publish` で出す。

1. **npm の組織**: npmjs.com で `h-e-technology` の組織（スコープ）を作る。公開する人のアカウントで 2 要素認証を有効にする。
2. **試用の版を手元から出す**: `package.json` の `version` を試用の版（例: `1.0.0-rc.0`）にする PR を作ってマージする。手元で main の最新に切り替え、次を動かす。pnpm は、main 以外のブランチ、手元の変更がある、リモートより古いときは公開しない。

   ```bash
   git switch main && git pull
   pnpm install --frozen-lockfile
   pnpm login
   pnpm publish --tag next --access public
   ```

   `prepublishOnly` が `pnpm test:build` まで動かしてから公開する。2 要素認証の確認が出たら答える。`--tag next` を付け、`latest` にしない（pnpm は試用の版でも `--tag` が無いと止めない）。この版のタグ（`v1.0.0-rc.0`）は push しない。push すると `Publish` が同じ版をもう一度公開しようとして落ちる。

   公開の後、`pnpm view @h-e-technology/open-badge-metadata dist-tags` で dist-tag を見る。npm の文書は、`--tag` を付けて公開すると `latest` を付けないとするが、パッケージの最初の版を `latest` 以外で出したときに `latest` がどうなるかは書いておらず、確かめていない。`latest` が試用の版を指していても、`1.0.0` を `Publish` で出すと `latest` は `1.0.0` になる。
3. **GitHub の environment**: タグを push する前に、リポジトリの Settings → Environments → New environment で `npm` を作る。
   - Required reviewers に、公開を承認する人を入れる（6 人まで）。
   - Deployment branches and tags を Selected branches and tags にし、Add deployment branch or tag rule で Ref type を Tag、Name pattern を `v*` にする。
   - Save protection rules で保存する。

   environment を作る前に `Publish` が動くと、`npm` の environment が保護の規則なしで自動で作られ、承認なしで公開まで進む（GitHub の文書: [Managing environments for deployment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)）。
4. **trusted publishing の設定**: npmjs.com でパッケージの Settings → Trusted publishing を開き、GitHub Actions を選んで次を入れる（大文字小文字を含めて正確に）。npm の文書では、設定してから 2 日のうちに一度公開しないと設定が無効になるので、`1.0.0` を出す直前に設定する。
   - Organization or user: `H-E-Technology`
   - Repository: `open-badge-metadata`
   - Workflow filename: `publish.yml`
   - Environment name: `npm`
   - 直接の公開（`npm publish`）を許す

   npm の文書（[Trusted publishing for npm packages](https://docs.npmjs.com/trusted-publishers)）は、`package.json` の `repository.url` がこのリポジトリと一致することを求めている。
5. `1.0.0` を `Publish` で出せたら、パッケージの Settings → Publishing access で「Require two-factor authentication and disallow tokens」を選び、トークンでの公開を止める（npm の文書が勧める設定。trusted publishing は影響を受けない）。

## 公開した版の固定

`published/<ルール>/<版>/` に、その版で公開したファイルを固定して置く。このディレクトリがある版が、公開した版である。公開する前の版は、`published/` に無いので、自由に変えられる。

プロファイルの JSON Schema は、`published/schemas/<プロファイルの id>/<プロファイルの版>.json` に固定して置く。並びは配信の URL（`<公開先>/schemas/<id>/<版>.json`）と同じ。このファイルがあるプロファイルの版が、公開したプロファイルの版である。プロファイルの版を上げても、公開した前のプロファイルの版の JSON Schema は、前の版の `$id` の URL で配信を続ける。

固定し始めるのは、ルールの版 `v1` を公開するときである。今は試すための置き場所（`draft/`）で配信していて、ルールのファイルと同じく、プロファイルの JSON Schema も自由に変えられる。プロファイルの JSON Schema の `$id` は `RULE_BASE_URL` を含むので、`v1` を公開するときに本番の公開先に変えると、`$id` も中身も変わる。そのため、`draft/` の `$id` のファイルは固定しない。

| 仕組み | 確かめること | どこで |
| --- | --- | --- |
| ビルドの結果との比較 | 公開した版のファイルが、`dist/rule/` と `site/` のファイルとバイト単位で同じ。今の版が公開した版なら、ソースから作ったファイルが固定したファイルと同じでなければならないので、ソースを変えて公開した版のファイルが変わると落ちる | `tests/build/published.test.ts`（`pnpm test:build`） |
| 固定したファイルの変更の禁止 | `published/<ルール>/<版>/` の下のファイルは、追加だけを許す。変更と削除（名前の変更を含む）は落とす | CI の「公開した版のファイル」（`scripts/check-published.ts`。PR では PR の基のコミット、main への push では push の前のコミットと比べる。force push で push の前のコミットが今のコミットの祖先でないときは、比べずに落とす） |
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

7. 「最初の公開の前に用意すること」が済んでいることを確かめる（npm の組織、試用の版、environment、trusted publishing）。マージしたコミットに `v1.0.0` のタグを付けて push する。`Publish` が動き、environment の承認者が承認すると、`pnpm test:build` まで通った後、出所の証明を付けて npm に公開する。

   ```bash
   git fetch origin
   git tag v1.0.0 <マージしたコミット>
   git push origin v1.0.0
   ```

   公開の後、npmjs.com のパッケージのページで、`1.0.0` に出所の証明（Provenance）が付いていることを確かめる。

## v2 を足す手順

1. `src/rule.ts` の `RULE_VERSION` を `v2` にする。`v1` は `published/microcredential/v1/` に残り、ビルドは `v1` のファイルも `dist/` と `site/` に置く。
2. 項目、語彙、言い回し、検証の決まりを変える。照合用のデータも足す。`v2` は公開する前なので、何度でも変えられる。`microcredential` プロファイルの JSON Schema が変わるなら、プロファイルの版も上げる（上げないと、公開したプロファイルの版の JSON Schema と違うので `pnpm test:build` が落ちる）。上げたプロファイルの版は、`v2` を公開するまで公開前で、何度でも変えられる。`RULE_VERSION` を上げたまま main に入れると、公開先の `v2` の URL で、公開前の `v2` のファイルが配信される（配信のトップページに「公開前の版」と出る）。公開前の版の URL は、バッジに入れない。
3. 公開するときは、`dist/rule/microcredential/v2/` の 3 つのファイルを `published/microcredential/v2/` に写す。プロファイルの JSON Schema も、v1 の手順の 3 のコマンドの `for` の部分で `published/schemas/` に写す。`dist/schemas/<id>/` の、前に公開したプロファイルの版のファイルは `published/schemas/` から写したものなので、中身は変わらず、`published/schemas/` にまだ無い今のプロファイルの版だけが足される。CHANGELOG にパッケージのメジャーの版（`2.0.0`）とルールの版 `v2` の項と、公開した各プロファイルの版を書く。以降は v1 の手順の 5〜7 と同じ。

`v1` を残すこと:

- `published/microcredential/v1/` は消さない。消すと、CI の「公開した版のファイル」が落とす。`v1` のバッジは、`v2` を出した後も検証される。
- `published/schemas/` の、`v1` と一緒に公開したプロファイルの版の JSON Schema も消さない。プロファイルの版を上げた後も、前の版の `$id` の URL で配信を続ける。
- `validateBadge()` は今の版のバッジだけを確かめる。`v1` のバッジは、`v1` が今の版だったパッケージの版（`1.x`）で確かめる。新しいパッケージで前の版のバッジも確かめられるようにするには、版ごとに `validateBadge()` と文章の作り方を選ぶ形に変える必要がある（まだ無い）。
