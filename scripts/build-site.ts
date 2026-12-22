// GitHub Pages で配信するフォルダ（site/）を作る。pnpm build の後に実行する。
//
// dist/rule/ の中身と、プロファイルの JSON Schema を、RULE_BASE_URL と同じ並びになるように置く。
// 公開した版（published/ にある版）のファイルは、published/ の固定したファイルから置く（docs/releasing.md）。
// 例: RULE_BASE_URL が https://<組織>.github.io/<リポジトリ>/draft なら、
//     site/draft/microcredential/v1/context.json と
//     site/draft/schemas/microcredential/<版>.json ができる。
//     RULE_BASE_URL が独自のドメイン（https://<ドメイン>）なら、
//     site/microcredential/v1/context.json ができる（scripts/published.ts の sitePathSegments()）
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { RULE_BASE_URL, RULE_VERSION, profileSchemaUrl, profiles } from "../src/index.ts";
import { PUBLISHED_ROOT, RULE_FILES, RULE_NAME, publishedVersions, sitePathSegments } from "./published.ts";

const root = join(import.meta.dirname, "..");
const site = join(root, "site");
const target = join(site, ...sitePathSegments(RULE_BASE_URL));

rmSync(site, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(join(root, "dist", "rule"), target, { recursive: true });

// 公開した版は、固定したファイルから置く
const published = publishedVersions();
for (const version of published) {
  for (const name of RULE_FILES) {
    cpSync(join(PUBLISHED_ROOT, RULE_NAME, version, name), join(target, RULE_NAME, version, name));
  }
}

// プロファイルの JSON Schema は、$id（profileSchemaUrl()）の URL で開けるところに置く
const profileSchemaUrls = profiles.map((profile) => {
  const url = profileSchemaUrl(profile);
  const file = join(target, ...url.slice(RULE_BASE_URL.length + 1).split("/"));
  mkdirSync(dirname(file), { recursive: true });
  cpSync(join(root, "dist", "schemas", `${profile.id}.json`), file);
  return { title: profile.title, url };
});

/** 版ごとのファイルの URL */
const versionUrls = (version: string) => ({
  context: `${RULE_BASE_URL}/${RULE_NAME}/${version}/context.json`,
  schema: `${RULE_BASE_URL}/${RULE_NAME}/${version}/schema.json`,
  testVectors: `${RULE_BASE_URL}/${RULE_NAME}/${version}/test-vectors.json`,
});

const versions = [...new Set([...published, RULE_VERSION])];
const versionSections = versions.map((version) => {
  const urls = versionUrls(version);
  const status = published.includes(version)
    ? "公開した版です。ファイルの内容は変わりません。"
    : "<strong>公開前の版です。</strong>ここにある URL とファイルの内容は、変わることがあります。";
  return `<h2>${version}</h2>
<p>${status}</p>
<ul>
<li><a href="${urls.context}">JSON-LD コンテキスト</a>（バッジの <code>@context</code> に入れる）</li>
<li><a href="${urls.schema}">JSON Schema</a>（バッジの <code>credentialSchema</code> に入れる）</li>
<li><a href="${urls.testVectors}">照合用のデータ</a>（構造化データと、そこから作られる文章の組）</li>
</ul>`;
});

writeFileSync(
  join(site, "index.html"),
  `<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>マイクロクレデンシャル記述子の格納ルール</title>
<h1>マイクロクレデンシャル記述子の格納ルール</h1>
<p>Open Badges 3.0 のバッジに、マイクロクレデンシャルの記述子を値として取り出せる形で入れるためのルールが公開するファイルです。</p>
${versionSections.join("\n")}
<p>プロファイルの JSON Schema（構造化データだけに当てる）:</p>
<ul>
${profileSchemaUrls.map(({ title, url }) => `<li><a href="${url}">${title}</a></li>`).join("\n")}
</ul>
<p>仕様とコードは <a href="https://github.com/H-E-Technology/open-badge-metadata">GitHub のリポジトリ</a>にあります。</p>
</html>
`,
);

console.log(`wrote ${site}`);
for (const version of versions) {
  for (const url of Object.values(versionUrls(version))) console.log(`  ${url}`);
}
for (const { url } of profileSchemaUrls) console.log(`  ${url}`);
