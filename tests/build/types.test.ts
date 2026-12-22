import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * dist/ の型定義（.d.ts）を、使う側の TypeScript で読めることを確かめる（pnpm build の後）。
 * 型定義はロックファイルの版の TypeScript で作るが、使う側は古い版のこともある。
 * tests/build/consumer/index.ts を、型定義の中まで確かめる設定（skipLibCheck: false）で型検査する。
 */

const require = createRequire(import.meta.url);
const consumer = join(import.meta.dirname, "consumer");

/** 確かめる TypeScript。package.json の devDependencies の名前 */
const compilers = [
  // 型定義を作る版
  "typescript",
  // 一つ前の大きな版
  "typescript6",
];

const configs = ["tsconfig.nodenext.json", "tsconfig.bundler.json"];

describe.each(compilers)("%s", (name) => {
  // package.json の bin の tsc（exports に bin/tsc を出していない版もあるので、package.json の場所から引く）
  const tsc = join(dirname(require.resolve(`${name}/package.json`)), "bin", "tsc");
  const version = execFileSync(process.execPath, [tsc, "--version"], { encoding: "utf8" }).trim();

  it.each(configs)(`${version} で、%s の設定で型検査を通る`, (config) => {
    // 型の誤りがあれば、tsc の出力（誤りの一覧）が残る
    let output = "";
    try {
      execFileSync(process.execPath, [tsc, "-p", join(consumer, config)], { encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      const { stdout, stderr } = error as { stdout?: string; stderr?: string };
      output = `${stdout ?? ""}${stderr ?? ""}` || String(error);
    }
    expect(output).toBe("");
  });
});
