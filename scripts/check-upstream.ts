/**
 * テストで使う外部のファイルの写しが、配信中のものと同じかを確かめる。
 * 1EdTech は同じ URL のまま中身を書き換えることがあるので、定期の CI（.github/workflows/upstream.yml）で走らせる。
 *
 * - tests/vendor/ の写しは、バイト列の SHA-256 で比べる。
 * - npm のパッケージの写し（拡張用のコンテキスト、VC 2.0 のコンテキスト）は、JSON として比べる。
 *
 * 違いがあれば、その URL を出して終了コード 1 で終わる。
 * 取りに行く先が応答しないときは、1 つの URL につき FETCH_TIMEOUT_MS（30 秒）で「取得できない」として失敗にする。
 * 使い方: node scripts/check-upstream.ts
 */
import { contexts as vcContexts } from "@digitalbazaar/credentials-context";
import { contexts as obContexts } from "@digitalcredentials/open-badges-context";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  OB_CONTEXT_URL,
  OB_CREDENTIAL_SCHEMA_URL,
  OB_EXTENSIONS_CONTEXT_URL,
  VC_CONTEXT_URL,
} from "../src/rule.ts";
import { fetchUpstream } from "./fetch-upstream.ts";

const vendor = (name: string): Buffer => readFileSync(new URL(`../tests/vendor/${name}`, import.meta.url));
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

type Check = { url: string; local: (bytes: Uint8Array) => boolean };

const sameBytes = (name: string) => (bytes: Uint8Array) => sha256(bytes) === sha256(vendor(name));
const sameJson = (copy: unknown) => (bytes: Uint8Array) =>
  isDeepStrictEqual(JSON.parse(new TextDecoder().decode(bytes)), copy);

const checks: Check[] = [
  { url: OB_CONTEXT_URL, local: sameBytes("context-3.0.3.json") },
  { url: OB_CREDENTIAL_SCHEMA_URL, local: sameBytes("ob_v3p0_achievementcredential_schema.json") },
  { url: OB_EXTENSIONS_CONTEXT_URL, local: sameJson(obContexts.get(OB_EXTENSIONS_CONTEXT_URL)) },
  { url: VC_CONTEXT_URL, local: sameJson(vcContexts.get(VC_CONTEXT_URL)) },
];

let failed = false;
for (const { url, local } of checks) {
  const fetched = await fetchUpstream(url);
  if (!fetched.ok) {
    console.error(`取得できない: ${url}（${fetched.reason}）`);
    failed = true;
    continue;
  }
  const { bytes } = fetched;
  const headers = ["last-modified", "etag"]
    .map((name) => `${name}: ${fetched.headers.get(name) ?? "なし"}`)
    .join("、");
  if (local(bytes)) {
    console.log(`同じ: ${url}`);
  } else {
    console.error(`違う: ${url}（SHA-256 ${sha256(bytes)}、${headers}）`);
    failed = true;
  }
}

if (failed) {
  console.error("配信中のものと写しが違う。tests/vendor/README.md の更新のしかたに従って写しを取り直す。");
  process.exit(1);
}
