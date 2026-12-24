# published

公開した版のファイルを固定して置くディレクトリ。`published/<ルール>/<版>/`（例: `published/microcredential/v1/`）があれば、その版は公開した版である。`published/schemas/<プロファイルの id>/<プロファイルの版>.json`（例: `published/schemas/microcredential/0.1.0.json`）があれば、そのプロファイルの版の JSON Schema は公開した版である。決まりと手順は [docs/releasing.md](../docs/releasing.md) にある。

- 公開した版のファイル（`context.json`、`schema.json`、`test-vectors.json`、プロファイルの JSON Schema）は書き換えない。CI の「公開した版のファイル」が、変更と削除を落とす。
- ビルドは、公開した版のファイルをここから `dist/` と `site/` に写す。今の版（`src/rule.ts` の `RULE_VERSION`）が公開した版なら、ソースから作ったファイルがここのファイルとバイト単位で同じでなければならない。今のプロファイルの版が公開した版なら、ソースから作ったプロファイルの JSON Schema も同じでなければならない（`tests/build/published.test.ts`）。
- まだ公開した版は無い。ルールの版 `v1` を公開するときに、ルールのファイルとプロファイルの JSON Schema を固定し始める。
