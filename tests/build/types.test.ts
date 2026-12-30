import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

/**
 * 一つ前の大きな版の TypeScript。ルートの依存とは別の場所（tests/build/ts6/）に、ロックファイルで版とハッシュを固定して入れる
 * （pnpm test:build が最初に入れる）。ルートの依存に同じパッケージの別名で入れると、Dependabot が typescript を更新できない（issue #101）。
 */
const ts6 = join(import.meta.dirname, "ts6");
const ts6Version = (JSON.parse(readFileSync(join(ts6, "package.json"), "utf8")) as { devDependencies: { typescript: string } })
  .devDependencies.typescript;

/** 確かめる TypeScript。tsc の場所と、その tsc の版が満たすべきこと */
const compilers = [
  {
    // 型定義を作る版（ルートの devDependencies の typescript）。tests/build/ts6 の版より新しい大きな版
    name: "typescript",
    packageJson: require.resolve("typescript/package.json"),
    expected: `${Number(ts6Version.split(".")[0]) + 1} 以上の大きな版`,
    accepts: (version: string) => Number(version.split(".")[0]) > Number(ts6Version.split(".")[0]),
  },
  {
    // 一つ前の大きな版。node_modules が無いときに上の階層（ルートの typescript）へ探しにいかないよう、場所を直に指す
    name: "typescript（tests/build/ts6）",
    packageJson: join(ts6, "node_modules", "typescript", "package.json"),
    expected: ts6Version,
    accepts: (version: string) => version === ts6Version,
  },
];

const configs = ["tsconfig.nodenext.json", "tsconfig.bundler.json"];

/** tsc --version の版（"Version 6.0.3" の "6.0.3"）。動かせないとき（入っていないときなど）は undefined */
const versionOf = (tsc: string): string | undefined => {
  try {
    return execFileSync(process.execPath, [tsc, "--version"], { encoding: "utf8" }).trim().replace(/^Version /, "");
  } catch {
    return undefined;
  }
};

describe.each(compilers)("$name", ({ packageJson, expected, accepts }) => {
  // package.json の bin の tsc（exports に bin/tsc を出していない版もあるので、package.json の場所から引く）
  const tsc = join(dirname(packageJson), "bin", "tsc");
  const version = versionOf(tsc);

  // 入っていないときに、型検査を飛ばして通らないよう、ここで落とす
  it(`tsc があり、版が ${expected} である`, () => {
    expect(version, `${tsc} を動かせません。pnpm test:build で入れてください`).toBeDefined();
    expect(accepts(version ?? ""), `版が ${version} です`).toBe(true);
  });

  it.each(configs)(`TypeScript ${version ?? "（動かせない）"} で、%s の設定で型検査を通る`, (config) => {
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
