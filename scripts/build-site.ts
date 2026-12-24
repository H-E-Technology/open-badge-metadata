// GitHub Pages で配信するフォルダ（site/）を作る。pnpm build の後に実行する。
//
// dist/rule/ の中身と、プロファイルの JSON Schema を、RULE_BASE_URL と同じ並びになるように置く。
// 公開した版（published/ にある版）のファイルと、公開したプロファイルの版の JSON Schema は、
// published/ の固定したファイルから置く（docs/releasing.md）。プロファイルの版を上げても、
// 公開した前の版の JSON Schema は、前の版の $id の URL で配信を続ける。
// 例: RULE_BASE_URL が https://<組織>.github.io/<リポジトリ>/draft なら、
//     site/draft/microcredential/v1/context.json と
//     site/draft/schemas/microcredential/<版>.json ができる。
//     RULE_BASE_URL が独自のドメイン（https://<ドメイン>）なら、
//     site/microcredential/v1/context.json ができる（scripts/published.ts の sitePathSegments()）
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { RULE_BASE_URL, RULE_VERSION, profileSchemaUrl, profiles } from "../src/index.ts";
import {
  PUBLISHED_ROOT,
  RULE_FILES,
  RULE_NAME,
  publishedProfileSchemas,
  publishedVersions,
  sitePathSegments,
} from "./published.ts";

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

// プロファイルの JSON Schema は、$id（profileSchemaUrl()）の URL で開けるところに置く。
// 今のプロファイルの版はソースから作ったもの（dist/）、公開したプロファイルの版は固定したファイル（published/）から置く
const siteFileOf = (url: string): string => join(site, ...sitePathSegments(url));
const copyTo = (from: string, url: string): void => {
  const file = siteFileOf(url);
  mkdirSync(dirname(file), { recursive: true });
  cpSync(from, file);
};
const publishedProfiles = publishedProfileSchemas();
const unpublishedProfiles = profiles.filter(
  (p) => !publishedProfiles.some((q) => q.id === p.id && q.version === p.version),
);
/** 公開したプロファイルの版の名前は、固定したファイルの title から取る（今の名前と違うことがある） */
const frozenTitle = (file: string, id: string): string => {
  const { title } = JSON.parse(readFileSync(file, "utf8")) as { title?: unknown };
  return typeof title === "string" ? title : id;
};
const profileSchemaEntries = [
  ...publishedProfiles.map(({ id, version, file }) => ({ id, version, title: frozenTitle(file, id), published: true })),
  ...unpublishedProfiles.map(({ id, version, title }) => ({ id, version, title, published: false })),
].map((entry) => ({ ...entry, url: profileSchemaUrl(entry) }));
for (const profile of profiles) {
  copyTo(join(root, "dist", "schemas", profile.id, `${profile.version}.json`), profileSchemaUrl(profile));
}
for (const { id, version, file } of publishedProfiles) copyTo(file, profileSchemaUrl({ id, version }));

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
<h2>プロファイルの JSON Schema</h2>
<p>構造化データだけに当てる JSON Schema です。公開したプロファイルの版は、ファイルの内容が変わりません。公開前のプロファイルの版は、URL とファイルの内容が変わることがあります。</p>
<ul>
${profileSchemaEntries
  .map(
    ({ id, title, version, url, published }) =>
      `<li><a href="${url}">${title}</a>（<code>${id}</code> の版 ${version}${published ? "" : "、公開前"}）</li>`,
  )
  .join("\n")}
</ul>
<p>仕様とコードは <a href="https://github.com/H-E-Technology/open-badge-metadata">GitHub のリポジトリ</a>にあります。</p>
</html>
`,
);

console.log(`wrote ${site}`);
for (const version of versions) {
  for (const url of Object.values(versionUrls(version))) console.log(`  ${url}`);
}
for (const { url } of profileSchemaEntries) console.log(`  ${url}`);
