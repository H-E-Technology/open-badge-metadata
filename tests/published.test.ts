import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  RULE_BASE_URL,
  RULE_VERSION,
  profileSchemaUrl,
  profiles,
} from "../src/index.ts";
import {
  PROFILE_SCHEMAS_DIR,
  PUBLISHED_ROOT,
  RULE_FILES,
  RULE_NAME,
  compareProfileVersions,
  forbiddenPublishedChanges,
  profileVersionParts,
  publishedProfileSchemas,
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

describe("プロファイルの版の書き方", () => {
  it.each([
    ["0.1.0", [0, 1, 0]],
    ["1.0.0", [1, 0, 0]],
    ["10.20.30", [10, 20, 30]],
  ] as const)("%s は %j", (version, parts) => {
    expect(profileVersionParts(version)).toEqual(parts);
  });

  it.each(["1.0", "01.0.0", "1.0.0-rc.0", "v1.0.0", "1.0.0.0", ""])("%j はプロファイルの版の書き方でない", (version) => {
    expect(profileVersionParts(version)).toBeUndefined();
  });

  it("番号ごとに数として比べる", () => {
    expect(["0.10.0", "1.0.0", "0.2.0", "0.1.0", "0.1.10", "0.1.2"].sort(compareProfileVersions)).toEqual([
      "0.1.0",
      "0.1.2",
      "0.1.10",
      "0.2.0",
      "0.10.0",
      "1.0.0",
    ]);
  });

  const dir = mkdtempSync(join(tmpdir(), "published-schemas-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("公開したプロファイルの JSON Schema の一覧は、<id>/<版>.json だけを id と版の順に並べる", () => {
    for (const id of ["microcredential", "completion-certificate"]) mkdirSync(join(dir, id));
    for (const name of ["0.10.0.json", "0.2.0.json", "notes.md", "1.0.0-rc.0.json", "0.2.0.txt"]) {
      writeFileSync(join(dir, "microcredential", name), "{}");
    }
    writeFileSync(join(dir, "completion-certificate", "0.1.0.json"), "{}");
    writeFileSync(join(dir, "README.md"), "");
    expect(publishedProfileSchemas(dir).map(({ id, version }) => `${id}/${version}`)).toEqual([
      "completion-certificate/0.1.0",
      "microcredential/0.2.0",
      "microcredential/0.10.0",
    ]);
  });

  it("ディレクトリが無ければ、公開したプロファイルの JSON Schema は無い", () => {
    expect(publishedProfileSchemas(join(dir, "none"))).toEqual([]);
  });
});

describe("公開した版のファイルの変更を見つける（scripts/check-published.ts）", () => {
  it.each(["A\tpublished/microcredential/v1/context.json", "A\tpublished/schemas/microcredential/0.2.0.json"])(
    "公開した版へのファイルの追加は許す: %s",
    (line) => {
      expect(forbiddenPublishedChanges(`${line}\n`)).toEqual([]);
    },
  );

  it.each([
    "M\tpublished/microcredential/v1/context.json",
    "D\tpublished/microcredential/v1/schema.json",
    "T\tpublished/microcredential/v2/test-vectors.json",
    "M\tpublished/schemas/microcredential/0.1.0.json",
    "D\tpublished/schemas/eu-microcredential/0.1.0.json",
  ])("%s を見つける", (line) => {
    expect(forbiddenPublishedChanges(`${line}\n`)).toEqual([line]);
  });

  it("公開した版の外（published/ の説明など）の変更は見ない", () => {
    const lines = [
      "M\tpublished/README.md",
      "M\tsrc/rule.ts",
      "M\tpublished/microcredential/notes.md",
      "M\tpublished/schemas/README.md",
    ];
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

describe("公開したプロファイルの版", () => {
  const published = publishedProfileSchemas();

  it("今のルールの版が公開した版なら、すべてのプロファイルの今の版の JSON Schema も published/ にある", () => {
    if (!publishedVersions().includes(RULE_VERSION)) return;
    const missing = profiles
      .filter((p) => !published.some(({ id, version }) => id === p.id && version === p.version))
      .map((p) => `${PROFILE_SCHEMAS_DIR}/${p.id}/${p.version}.json`);
    expect(missing).toEqual([]);
  });

  it.each(
    (existsSync(join(PUBLISHED_ROOT, PROFILE_SCHEMAS_DIR))
      ? readdirSync(join(PUBLISHED_ROOT, PROFILE_SCHEMAS_DIR), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => [entry.name] as const)
      : []) as [string][],
  )("published/schemas/%s/ には、プロファイルの版の書き方のファイル（<版>.json）だけがある", (id) => {
    const names = readdirSync(join(PUBLISHED_ROOT, PROFILE_SCHEMAS_DIR, id)).sort();
    const expected = published.filter((p) => p.id === id).map((p) => `${p.version}.json`).sort();
    expect(names).toEqual(expected);
  });

  describe.each(published.map((p) => [`${p.id}/${p.version}`, p] as const))("%s", (_, { id, version, file }) => {
    const schema = JSON.parse(readFileSync(file, "utf8")) as { $id?: unknown };

    it("JSON Schema の $id が、今の公開先の URL（公開した後に公開先を変えていない）", () => {
      expect(schema.$id).toBe(profileSchemaUrl({ id, version }));
    });

    it("公開先は試すための置き場所（draft）ではない", () => {
      expect(new URL(RULE_BASE_URL).pathname.split("/")).not.toContain("draft");
    });

    it("今のプロファイルの版より新しくない", () => {
      const current = profiles.find((p) => p.id === id);
      if (current === undefined) return;
      expect(compareProfileVersions(version, current.version)).toBeLessThanOrEqual(0);
    });
  });
});
