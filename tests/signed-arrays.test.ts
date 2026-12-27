import { describe, expect, it } from "vitest";
import {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  LANGUAGES_MAX,
  narrativeTestVectors,
  toCriteriaNarrative,
  validateBadge,
  type MicroCredentialDescriptors,
} from "../src/index.ts";
import {
  ARRAY_ITEMS,
  ARRAY_NAMES,
  arrayIn,
  descriptorsWithItems,
  minimalDescriptors,
} from "./fixtures.ts";
import {
  generateTestKey,
  productionShapedBadge,
  signDocument,
  verifyDocument,
} from "./signing.ts";

/*
 * 配列の要素の数によらず、署名して確かめられること（docs/storage-rule.md の 4 章と 5 章）。
 *
 * JSON-LD の処理系（jsonld.js）は、既定の設定（rdf-canonize の maxWorkFactor: 1）のまま使う。
 * 検証する側の処理系の設定は発行する側が決められないので、既定の上限のまま確かめる。
 * このルールのコンテキストは配列を順序の無い集合として定義している（src/context.ts）。
 * @list（順序のある配列）にすると、要素が 4 つ以上の配列で正規化が上限に当たり、署名も検証もできなくなる。
 *
 * 集合なので、配列の順は署名の対象に入らない。表示の順は、署名される criteria.narrative の文章が固定し、
 * validateBadge() が文章と構造化データの一致を確かめる。
 */

type Json = Record<string, any>;

const key = generateTestKey();
const CREATED = "2026-04-01T00:00:00Z";

const badgeOf = (descriptors: MicroCredentialDescriptors): Json =>
  productionShapedBadge({ descriptors, issuerId: key.did, validFrom: CREATED });

const descriptorsOf = (badge: Json): Json =>
  badge.credentialSubject.achievement.microCredentialDescriptors;

const sign = (badge: Json): Promise<Json> => signDocument(badge, key, { created: CREATED });

const verify = (signed: Json): Promise<boolean> => verifyDocument(signed, key.publicKey);

const ASSESSMENT_METHODS = AssessmentMethod.options;

/** 必須の記述子に、name の配列を n 件で入れたもの（要素はどれも違う中身。tests/fixtures.ts） */
const withItems = (name: (typeof ARRAY_NAMES)[number], n: number): MicroCredentialDescriptors =>
  descriptorsWithItems([name], n);

/**
 * 要素の数。少ない件数と、上限の件数（docs/storage-rule.md の 4 章。languages は LANGUAGES_MAX、ほかは ARRAY_MAX_ITEMS）を確かめる。
 * 評価の方法は、語彙の 9 区分すべても確かめる
 */
const COUNTS = [1, 2, 3, 4, 8] as const;

/** name の配列の件数の上限 */
const maxItemsOf = (name: (typeof ARRAY_NAMES)[number]): number =>
  name === "languages" ? LANGUAGES_MAX : ARRAY_MAX_ITEMS;

describe("照合用データ（test-vectors.json）の構造化データで組んだバッジ", () => {
  it.each(narrativeTestVectors.map((v) => [v.name, v] as const))(
    "「%s」を署名して、署名を確かめられる",
    async (_, vector) => {
      const signed = await sign(badgeOf(vector.descriptors));
      expect(await verify(signed)).toBe(true);
      const result = validateBadge(signed);
      expect(result.success ? [] : result.issues).toEqual([]);
    },
  );
});

describe.each(ARRAY_NAMES)("%s の要素の数", (name) => {
  const counts = [...COUNTS, ...(name === "assessments" ? [ASSESSMENT_METHODS.length] : []), maxItemsOf(name)];
  it.each(counts)("%i 件でも署名して、署名を確かめられる", async (n) => {
    const badge = badgeOf(withItems(name, n));
    expect(arrayIn(descriptorsOf(badge), name)).toHaveLength(n);
    const signed = await sign(badge);
    expect(await verify(signed)).toBe(true);
    const result = validateBadge(signed);
    expect(result.success ? [] : result.issues).toEqual([]);
  });
});

describe("中身の近い要素が並ぶとき", () => {
  const alignment = (url: string) => ({ type: ["Alignment"], targetName: "スキル標準", targetUrl: url });
  const cases: [name: string, learningOutcomes: Json[]][] = [
    [
      "説明が同じで、alignment だけが違う学修成果 8 件",
      Array.from({ length: 8 }, (_, i) => ({
        description: { ja: "統計" },
        alignment: alignment(`https://example.org/skills/${i}`),
      })),
    ],
    [
      "説明が違い、alignment が同じ学修成果 8 件",
      Array.from({ length: 8 }, (_, i) => ({
        description: { ja: `統計 ${i}` },
        alignment: alignment("https://example.org/skills"),
      })),
    ],
  ];
  it.each(cases)("%s も署名して、署名を確かめられる", async (_, learningOutcomes) => {
    const signed = await sign(
      badgeOf({ ...minimalDescriptors, learningOutcomes } as MicroCredentialDescriptors),
    );
    expect(await verify(signed)).toBe(true);
    expect(validateBadge(signed).success).toBe(true);
  });

  it("すべての配列を上限の件数にしても、署名して、署名を確かめられる", async () => {
    const descriptors: Json = descriptorsWithItems(ARRAY_NAMES, ARRAY_MAX_ITEMS);
    descriptors.languages = descriptors.languages.slice(0, LANGUAGES_MAX);
    const signed = await sign(badgeOf(descriptors as MicroCredentialDescriptors));
    expect(await verify(signed)).toBe(true);
    expect(validateBadge(signed).success).toBe(true);
  });
});

describe.each(ARRAY_NAMES)("署名した後で %s を変える", (name) => {
  const N = 4;

  /** 署名したバッジを写し、構造化データの name の配列を change で変えたもの */
  async function tampered(change: (items: unknown[]) => void): Promise<Json> {
    const signed = structuredClone(await sign(badgeOf(withItems(name, N))));
    change(arrayIn(descriptorsOf(signed), name));
    return signed;
  }

  it("要素を 1 つ消すと、署名が通らない", async () => {
    expect(await verify(await tampered((items) => items.splice(1, 1)))).toBe(false);
  });

  it("要素を 1 つ足すと、署名が通らない", async () => {
    expect(await verify(await tampered((items) => items.push(ARRAY_ITEMS[name](N))))).toBe(false);
  });

  it("要素を 1 つ書き換えると、署名が通らない", async () => {
    expect(await verify(await tampered((items) => (items[2] = ARRAY_ITEMS[name](N))))).toBe(false);
  });

  it("並べ替えても署名は通るが、文章と合わなくなるので validateBadge() で落ちる", async () => {
    const signed = await tampered((items) => items.reverse());
    // 集合なので、並べ替えても RDF は変わらない
    expect(await verify(signed)).toBe(true);
    const result = validateBadge(signed);
    expect(result.success).toBe(false);
    expect(result.success ? [] : result.issues.map((i) => i.path.join("."))).toEqual([
      "credentialSubject.achievement.criteria.narrative",
    ]);
  });

  it("並べ替えた順に文章を作り直すと、署名が通らない（表示の順は、署名した文章が固定する）", async () => {
    const signed = await tampered((items) => items.reverse());
    const achievement = signed.credentialSubject.achievement;
    achievement.criteria.narrative = toCriteriaNarrative(achievement.microCredentialDescriptors);
    expect(validateBadge(signed).success).toBe(true);
    expect(await verify(signed)).toBe(false);
  });
});
