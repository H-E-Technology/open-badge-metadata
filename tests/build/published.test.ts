import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RULE_BASE_URL, RULE_VERSION, profileSchemaUrl, profiles } from "../../src/index.ts";
import {
  PUBLISHED_ROOT,
  RULE_FILES,
  RULE_NAME,
  publishedProfileSchemas,
  publishedVersions,
  sitePathSegments,
} from "../../scripts/published.ts";

/*
 * 公開した版のファイルが、ビルドの結果（dist/ と site/）とバイト単位で同じことを確かめる（pnpm build の後）。
 * 今の版（RULE_VERSION）が公開した版なら、ソースから作った dist/ のファイルが、固定したファイルと同じでなければならない。
 * ソースを変えて公開した版のファイルが変わると、ここで落ちる（docs/releasing.md）。
 * プロファイルの JSON Schema も同じ。今のプロファイルの版が公開した版なら、ソースから作った
 * dist/schemas/ のファイルが固定したファイルと同じでなければならないので、プロファイルを変えて
 * 版を上げ忘れると、ここで落ちる。
 */

const root = join(import.meta.dirname, "..", "..");
const versions = publishedVersions();

/** 違いが分かるよう文字列で比べてから、バイト列で比べる */
const expectSameBytes = (file: string, frozen: Buffer): void => {
  const actual = readFileSync(file);
  expect(actual.toString("utf8")).toBe(frozen.toString("utf8"));
  expect(actual.equals(frozen)).toBe(true);
};

describe("公開した版", () => {
  it("一覧を読める（無ければ、公開前で、自由に変えられる）", () => {
    expect(Array.isArray(versions)).toBe(true);
  });
});

describe.each(versions.flatMap((v) => RULE_FILES.map((name) => [v, name] as const)))(
  "公開した版 %s の %s",
  (version, name) => {
    const frozen = readFileSync(join(PUBLISHED_ROOT, RULE_NAME, version, name));

    it(version === RULE_VERSION ? "ソースから作った dist/ のファイルと、バイト単位で同じ" : "dist/ に写したファイルと、バイト単位で同じ", () => {
      expectSameBytes(join(root, "dist", "rule", RULE_NAME, version, name), frozen);
    });

    it("site/ で配信するファイルと、バイト単位で同じ", () => {
      const url = `${RULE_BASE_URL}/${RULE_NAME}/${version}/${name}`;
      expectSameBytes(join(root, "site", ...sitePathSegments(url)), frozen);
    });
  },
);

describe.each(publishedProfileSchemas().map((p) => [`${p.id}/${p.version}`, p] as const))(
  "公開したプロファイルの版 %s の JSON Schema",
  (_, { id, version, file }) => {
    const frozen = readFileSync(file);
    const isCurrent = profiles.some((p) => p.id === id && p.version === version);

    it(isCurrent ? "ソースから作った dist/ のファイルと、バイト単位で同じ（版を上げずにプロファイルを変えていない）" : "dist/ に写したファイルと、バイト単位で同じ", () => {
      expectSameBytes(join(root, "dist", "schemas", id, `${version}.json`), frozen);
      if (isCurrent) expectSameBytes(join(root, "dist", "schemas", `${id}.json`), frozen);
    });

    it("site/ で $id の URL に配信するファイルと、バイト単位で同じ", () => {
      expectSameBytes(join(root, "site", ...sitePathSegments(profileSchemaUrl({ id, version }))), frozen);
    });
  },
);
