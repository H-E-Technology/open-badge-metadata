import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CONTEXT_URL, CREDENTIAL_SCHEMA_URL, RULE_BASE_URL, RULE_VERSION } from "../src/index.ts";
import {
  PUBLISHED_ROOT,
  RULE_FILES,
  RULE_NAME,
  forbiddenPublishedChanges,
  publishedVersions,
  sitePathSegments,
  versionNumber,
} from "../scripts/published.ts";

/*
 * 公開した版（published/）の決まり（docs/releasing.md）。
 * ビルドの結果と固定したファイルがバイト単位で同じかは、tests/build/published.test.ts が確かめる。
 */

describe("公開先の URL", () => {
  it("コンテキストと JSON Schema の URL は、RULE_BASE_URL・ルールの名前・版からできている", () => {
    expect(CONTEXT_URL).toBe(`${RULE_BASE_URL}/${RULE_NAME}/${RULE_VERSION}/context.json`);
    expect(CREDENTIAL_SCHEMA_URL).toBe(`${RULE_BASE_URL}/${RULE_NAME}/${RULE_VERSION}/schema.json`);
  });

  it("今の版は、版の書き方（v と番号）", () => {
    expect(versionNumber(RULE_VERSION)).toBeDefined();
  });

  it.each([
    ["https://example.github.io/repo/draft/microcredential/v1/context.json", ["draft", "microcredential", "v1", "context.json"]],
    ["https://example.github.io/repo/microcredential/v1/context.json", ["microcredential", "v1", "context.json"]],
    ["https://rules.example.com/microcredential/v1/context.json", ["microcredential", "v1", "context.json"]],
    ["https://example.com/badges/microcredential/v2/schema.json", ["badges", "microcredential", "v2", "schema.json"]],
  ])("%s は site/ の %j に置く", (url, segments) => {
    expect(sitePathSegments(url)).toEqual(segments);
  });
});

describe("版の書き方", () => {
  it.each([
    ["v1", 1],
    ["v2", 2],
    ["v10", 10],
  ])("%s は %i 番", (version, number) => {
    expect(versionNumber(version)).toBe(number);
  });

  it.each(["v0", "v01", "1", "v1.0", "V1", "v1-draft", ""])("%j は版の書き方でない", (version) => {
    expect(versionNumber(version)).toBeUndefined();
  });

  const dir = mkdtempSync(join(tmpdir(), "published-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("公開した版の一覧は、版の書き方のディレクトリだけを番号の順に並べる", () => {
    for (const name of ["v10", "v2", "v1", "draft", "v1.0"]) mkdirSync(join(dir, name));
    expect(publishedVersions(dir)).toEqual(["v1", "v2", "v10"]);
  });

  it("ディレクトリが無ければ、公開した版は無い", () => {
    expect(publishedVersions(join(dir, "none"))).toEqual([]);
  });
});

describe("公開した版のファイルの変更を見つける（scripts/check-published.ts）", () => {
  it("公開した版へのファイルの追加は許す", () => {
    expect(forbiddenPublishedChanges("A\tpublished/microcredential/v1/context.json\n")).toEqual([]);
  });

  it.each([
    "M\tpublished/microcredential/v1/context.json",
    "D\tpublished/microcredential/v1/schema.json",
    "T\tpublished/microcredential/v2/test-vectors.json",
  ])("%s を見つける", (line) => {
    expect(forbiddenPublishedChanges(`${line}\n`)).toEqual([line]);
  });

  it("公開した版の外（published/ の説明など）の変更は見ない", () => {
    const lines = ["M\tpublished/README.md", "M\tsrc/rule.ts", "M\tpublished/microcredential/notes.md"];
    expect(forbiddenPublishedChanges(lines.join("\n"))).toEqual([]);
  });

  it("空の出力では何も見つけない", () => {
    expect(forbiddenPublishedChanges("")).toEqual([]);
  });
});

describe.each(publishedVersions().map((v) => [v] as const))("公開した版 %s", (version) => {
  const dir = join(PUBLISHED_ROOT, RULE_NAME, version);

  it("今の版より新しくない", () => {
    expect(versionNumber(version)).toBeLessThanOrEqual(versionNumber(RULE_VERSION) ?? 0);
  });

  it("公開するファイルがそろっていて、ほかのファイルは無い", () => {
    expect(readdirSync(dir).sort()).toEqual([...RULE_FILES].sort());
  });

  it("JSON Schema の $id が、今の公開先の URL（公開した後に公開先を変えていない）", () => {
    const schema = JSON.parse(readFileSync(join(dir, "schema.json"), "utf8")) as { $id?: unknown };
    expect(schema.$id).toBe(`${RULE_BASE_URL}/${RULE_NAME}/${version}/schema.json`);
  });

  it("公開先は試すための置き場所（draft）ではない", () => {
    expect(new URL(RULE_BASE_URL).pathname.split("/")).not.toContain("draft");
  });
});
