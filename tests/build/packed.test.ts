import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import packageJson from "../../package.json" with { type: "json" };
import { CREDENTIAL_SCHEMA_URL, RULE_BASE_URL } from "../../src/index.ts";

/*
 * pnpm pack で作った包みを、新しいプロジェクトに入れて使う（pnpm build の後。pnpm test:build）。
 * 利用者と同じく、パッケージ名と package.json の exports を通して読む。
 * - README.md の TypeScript の例（すべて）と、docs/storage-rule.md の Ajv の例を、書かれたとおりに
 *   つないだコードを、ES モジュールの JavaScript として動かし、TypeScript（NodeNext と Bundler）で型を確かめて動かす
 * - CommonJS（JavaScript と、TypeScript の .cts）から require() で読んで動かす
 *
 * 包みは registry から入れずに展開して置く。zod・ajv・ajv-formats・@types/node は、このリポジトリに
 * 入っているものを使う（CI の「zod の下限」のジョブでは、zod は peerDependencies の範囲の下限になる）。
 */

const root = join(import.meta.dirname, "..", "..");
const require = createRequire(import.meta.url);
const tsc = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc");

/** パッケージの中の、このルールの JSON Schema（schema.json）の置き場所 */
const ruleSchemaSpecifier = `${packageJson.name}/rule/${CREDENTIAL_SCHEMA_URL.slice(`${RULE_BASE_URL}/`.length)}`;

/** 文書の中の、言語を ts と書いたコードブロック */
function tsBlocks(file: string): string[] {
  const text = readFileSync(join(root, file), "utf8");
  return [...text.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((m) => m[1] ?? "");
}

const readmeBlocks = tsBlocks("README.md");
const ajvBlock = tsBlocks("docs/storage-rule.md").find((block) => block.includes("ajv-formats"));

/**
 * 文書の例が使う、例の中で決めていない値（input、badge、badgeSchema、profileSchema）を先に決め、
 * 例の後で、結果が期待どおりかを確かめる。JavaScript としても TypeScript としても読める書き方にする
 */
const documentedExample = [
  'import exampleBadge from "./badge.json" with { type: "json" };',
  `import badgeSchema from ${JSON.stringify(ruleSchemaSpecifier)} with { type: "json" };`,
  `import profileSchema from "${packageJson.name}/schemas/microcredential.json" with { type: "json" };`,
  "const badge = exampleBadge;",
  "const input = exampleBadge.credentialSubject.achievement.microCredentialDescriptors;",
  "",
  ...readmeBlocks,
  ajvBlock ?? "",
  'if (!result.success) throw new Error("validateMetadata() が通りません");',
  'if (!checked.success) throw new Error("validateBadge() が通りません");',
  'if (!validateBadgeJson(badge)) throw new Error("schema.json の検証が通りません");',
  'if (!validateMetadataJson(input)) throw new Error("プロファイルの JSON Schema の検証が通りません");',
  'if (typeof schema.$id !== "string") throw new Error("プロファイルの JSON Schema を読めません");',
  'console.log("ok");',
  "",
].join("\n");

/** CommonJS から require() で読む例 */
const commonJsExample = `
const { microCredentialProfile, toCriteriaNarrative, validateBadge, validateMetadata } = require("${packageJson.name}");
const badge = require("./badge.json");
const schema = require("${packageJson.name}/schemas/microcredential.json");
const descriptors = badge.credentialSubject.achievement.microCredentialDescriptors;
const result = validateMetadata(microCredentialProfile, descriptors);
if (!result.success) throw new Error("validateMetadata() が通りません");
if (toCriteriaNarrative(result.data) !== badge.credentialSubject.achievement.criteria.narrative) {
  throw new Error("toCriteriaNarrative() が記載例と違います");
}
if (!validateBadge(badge).success) throw new Error("validateBadge() が通りません");
if (typeof schema.$id !== "string") throw new Error("プロファイルの JSON Schema を読めません");
console.log("ok");
`;

/** TypeScript の CommonJS（.cts）。import は require() に書き換わる */
const commonJsTypeScriptExample = `
import { microCredentialProfile, validateBadge, validateMetadata } from "${packageJson.name}";
import badge = require("./badge.json");

const result = validateMetadata(microCredentialProfile, badge.credentialSubject.achievement.microCredentialDescriptors);
if (!result.success) throw new Error("validateMetadata() が通りません");
const hours: number = result.data.learnerEffort.totalHours;
if (!validateBadge(badge).success) throw new Error("validateBadge() が通りません");
console.log(hours > 0 ? "ok" : "ng");
`;

const compilerOptions = {
  target: "ES2022",
  strict: true,
  resolveJsonModule: true,
  skipLibCheck: false,
  types: ["node"],
};

let project = "";
let work = "";

const node = (file: string): string =>
  execFileSync(process.execPath, [file], { cwd: project, encoding: "utf8", stdio: "pipe" }).trim();

/** tsc の出力（誤りの一覧）。誤りが無ければ空 */
function typeScript(config: string): string {
  try {
    execFileSync(process.execPath, [tsc, "-p", join(project, config)], { encoding: "utf8", stdio: "pipe" });
    return "";
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string };
    return `${stdout ?? ""}${stderr ?? ""}` || String(error);
  }
}

/** このリポジトリに入っているパッケージを、新しいプロジェクトの node_modules に置く */
function linkPackage(name: string): void {
  const target = join(project, "node_modules", name);
  mkdirSync(dirname(target), { recursive: true });
  symlinkSync(realpathSync(dirname(require.resolve(`${name}/package.json`))), target, "dir");
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), "obm-packed-"));
  project = join(work, "project");
  mkdirSync(project);

  const packed = JSON.parse(
    execFileSync("pnpm", ["pack", "--pack-destination", work, "--json"], { cwd: root, encoding: "utf8" }),
  ) as { filename: string };
  execFileSync("tar", ["-xzf", packed.filename, "-C", work]);
  const installed = join(project, "node_modules", packageJson.name);
  mkdirSync(dirname(installed), { recursive: true });
  renameSync(join(work, "package"), installed);
  for (const name of ["zod", "ajv", "ajv-formats", "@types/node"]) linkPackage(name);

  writeFileSync(join(project, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
  copyFileSync(join(root, "examples", "microcredential-badge.json"), join(project, "badge.json"));
  writeFileSync(join(project, "example.mjs"), documentedExample);
  writeFileSync(join(project, "typed.mts"), documentedExample);
  writeFileSync(join(project, "bundler.ts"), documentedExample);
  writeFileSync(join(project, "require.cjs"), commonJsExample);
  writeFileSync(join(project, "require-ts.cts"), commonJsTypeScriptExample);
  writeFileSync(
    join(project, "tsconfig.nodenext.json"),
    JSON.stringify({
      compilerOptions: { ...compilerOptions, module: "NodeNext", moduleResolution: "NodeNext" },
      files: ["typed.mts", "require-ts.cts"],
    }),
  );
  writeFileSync(
    join(project, "tsconfig.bundler.json"),
    JSON.stringify({
      compilerOptions: { ...compilerOptions, module: "ESNext", moduleResolution: "Bundler" },
      files: ["bundler.ts"],
    }),
  );
});

afterAll(() => {
  if (work !== "") rmSync(work, { recursive: true, force: true });
});

describe("文書の例", () => {
  it("README.md の TypeScript の例に、validateMetadata()、validateBadge()、JSON Schema の読み込みがあり、docs/storage-rule.md に Ajv の例がある", () => {
    const readme = readmeBlocks.join("\n");
    for (const used of ["validateMetadata(", "validateBadge(", "/schemas/microcredential.json"]) {
      expect(readme).toContain(used);
    }
    expect(ajvBlock).toBeDefined();
  });
});

describe("pnpm pack の包みを入れた新しいプロジェクト", () => {
  it("ES モジュールの JavaScript で、文書の例が動く", () => {
    expect(node("example.mjs")).toBe("ok");
  });

  it("CommonJS の JavaScript から require() で読める", () => {
    expect(node("require.cjs")).toBe("ok");
  });

  it("TypeScript（NodeNext）で、文書の例（ES モジュール）と CommonJS（.cts）が型検査を通り、動く", () => {
    expect(typeScript("tsconfig.nodenext.json")).toBe("");
    expect(node("typed.mjs")).toBe("ok");
    expect(node("require-ts.cjs")).toBe("ok");
  });

  it("TypeScript（Bundler）で、文書の例が型検査を通り、動く", () => {
    expect(typeScript("tsconfig.bundler.json")).toBe("");
    expect(node("bundler.js")).toBe("ok");
  });
});
