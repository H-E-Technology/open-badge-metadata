// ビルドの最後に、JSON のファイルを dist/ に書き出す。
//
// - dist/schemas/<id>.json: プロファイルごとの JSON Schema
// - dist/rule/microcredential/<版>/: 格納ルールが公開するファイル。
//   公開先の URL と同じ並びにしているので、このフォルダをそのまま配信できる
//     context.json       バッジの @context に入れる JSON-LD コンテキスト
//     schema.json        バッジの credentialSchema に入れる JSON Schema
//     test-vectors.json  構造化データと、そこから作られる文章の組（照合用）
//   今の版（RULE_VERSION）はソースから作る。ほかの公開した版は published/ の固定したファイルを写す
//   （docs/releasing.md）。今の版が公開した版なら、ソースから作ったものが固定したファイルと
//   バイト単位で同じであることを tests/build/published.test.ts が確かめる
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  RULE_VERSION,
  jsonLdContext,
  narrativeTestVectors,
  profiles,
  toCredentialJsonSchema,
  toJsonSchema,
} from "../src/index.ts";
import { PUBLISHED_ROOT, RULE_FILES, RULE_NAME, publishedVersions } from "./published.ts";

const dist = join(import.meta.dirname, "..", "dist");

function writeJson(dir: string, name: string, value: unknown): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  console.log(`wrote ${file}`);
}

for (const profile of profiles) {
  writeJson(join(dist, "schemas"), `${profile.id}.json`, toJsonSchema(profile));
}

const ruleDir = join(dist, "rule", RULE_NAME, RULE_VERSION);
const generated: Record<(typeof RULE_FILES)[number], unknown> = {
  "context.json": jsonLdContext,
  "schema.json": toCredentialJsonSchema(),
  "test-vectors.json": narrativeTestVectors,
};
for (const name of RULE_FILES) writeJson(ruleDir, name, generated[name]);

for (const version of publishedVersions().filter((v) => v !== RULE_VERSION)) {
  for (const name of RULE_FILES) {
    const file = join(dist, "rule", RULE_NAME, version, name);
    mkdirSync(join(dist, "rule", RULE_NAME, version), { recursive: true });
    cpSync(join(PUBLISHED_ROOT, RULE_NAME, version, name), file);
    console.log(`copied ${file}`);
  }
}
