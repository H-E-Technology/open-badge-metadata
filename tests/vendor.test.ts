import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * tests/vendor/ の写しが、README.md に書いた SHA-256 のとおりかを確かめる。
 * 写しを置き換えたのに README.md を書き換え忘れると、ここで落ちる。
 * 配信中のものとの比較は scripts/check-upstream.ts（定期の CI）で行う。
 */
const dir = new URL("./vendor/", import.meta.url);
const readme = readFileSync(new URL("README.md", dir), "utf8");
const files = readdirSync(dir).filter((name) => name.endsWith(".json"));

/** README.md の「## ファイル名」の節に書いた SHA-256 */
function recordedSha256(name: string): string | undefined {
  const section = readme.split(/^## /m).find((part) => part.startsWith(`${name}\n`));
  return section?.match(/^- SHA-256: `([0-9a-f]{64})`/m)?.[1];
}

describe("tests/vendor の写し", () => {
  it.each(files.map((name) => [name]))("%s の SHA-256 が README.md の値と一致する", (name) => {
    const sha256 = createHash("sha256").update(readFileSync(new URL(name, dir))).digest("hex");
    expect(recordedSha256(name)).toBe(sha256);
  });
});
