/**
 * 1EdTech の検証ツールなど、ほかの実装で確かめるための、署名付きのバッジを書き出す
 * （docs/production-readiness.md の「1EdTech の検証ツールで確かめる手順」）。
 *
 *   node scripts/sign-test-badge.ts <出力先のディレクトリ> [失効リストの URL]
 *
 * 書き出すもの（鍵はその場で作って捨てる。発行者は did:key、大学と受取人は架空）
 * - badge.json: 記述子入り、credentialSubject は identifier（ハッシュしたメール）だけ、有効期間あり
 * - badge-with-status.json: 上に credentialStatus（BitstringStatusListEntry）を足したもの（失効リストの URL を渡したときだけ）
 * - status-list.json: 失効リストの URL で配る、署名付きのビット列の資格情報（同上。どの番号も失効していない）
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validDescriptors } from "../tests/fixtures.ts";
import {
  generateTestKey,
  productionShapedBadge,
  signDocument,
  statusEntry,
  statusListCredential,
} from "../tests/signing.ts";

const [outDir, statusListUrl] = process.argv.slice(2);
if (outDir === undefined) {
  console.error("使い方: node scripts/sign-test-badge.ts <出力先のディレクトリ> [失効リストの URL]");
  process.exit(1);
}

const key = generateTestKey();
const created = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const validUntil = new Date(Date.now() + 5 * 365 * 24 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
const write = (name: string, value: unknown): void => {
  writeFileSync(join(outDir, name), `${JSON.stringify(value, null, 2)}\n`);
  console.log(`wrote ${join(outDir, name)}`);
};

mkdirSync(outDir, { recursive: true });
const base = { descriptors: validDescriptors, issuerId: key.did, validFrom: created, validUntil };
write("badge.json", await signDocument(productionShapedBadge(base), key, { created }));
if (statusListUrl !== undefined) {
  write(
    "badge-with-status.json",
    await signDocument(
      productionShapedBadge({ ...base, credentialStatus: statusEntry(statusListUrl, 94567) }),
      key,
      { created },
    ),
  );
  write(
    "status-list.json",
    await signDocument(statusListCredential({ id: statusListUrl, issuer: key.did, validFrom: created }), key, {
      created,
    }),
  );
}
