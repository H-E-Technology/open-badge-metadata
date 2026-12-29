import { Ajv2019 } from "ajv/dist/2019.js";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { afterAll, describe, expect, it } from "vitest";
import exampleBadge from "../examples/microcredential-badge.json" with { type: "json" };
import {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  LANGUAGES_MAX,
  LANGUAGE_TAG_MAX_LENGTH,
  MicroCredentialDescriptors,
  TEXT_MAX_LENGTH,
  TextValue,
  URL_MAX_LENGTH,
  completionCertificateProfile,
  euMicrocredentialProfile,
  microCredentialProfile,
  toCredentialJsonSchema,
  toCriteriaNarrative,
  toJsonSchema,
  validateBadge,
  validateMetadata,
  type ProfileDefinition,
} from "../src/index.ts";
import {
  ARRAY_ITEMS,
  languageTagOfLength,
  largestBadge,
  textOfLength,
  urlOfLength,
  validCompletionCertificate,
  validEuMicrocredential,
} from "./fixtures.ts";

/*
 * 配列の件数と文字列の長さの上限（docs/storage-rule.md の 4 章）。
 *
 * - 配信する JSON Schema（schema.json とプロファイルの JSON Schema）の、すべての配列・文字列・テキストを洗い出し、
 *   上限が付いていることを確かめる。上限を付けない文字列は、下の UNLIMITED_STRINGS に理由と一緒に挙げたものだけ。
 * - 上限が付いたすべての場所で、上限ちょうど・1 つ超え・U+10000 以上の文字（UTF-16 で 2 単位）で、
 *   validateBadge() / validateMetadata() と JSON Schema（Ajv）が同じ結果になることを確かめる。
 * - どの文字列を数百万文字にしても、validateBadge() / validateMetadata() と Ajv が例外を投げないことを確かめる。
 * - 上限いっぱいのバッジで、validateBadge() と Ajv が時間内に終わることを確かめる。
 */

// テストでは JSON を自由に書き換えるので、型を付けない
type Json = any;

const DESCRIPTORS_PATH = "credentialSubject/achievement/microCredentialDescriptors/";

// ---- JSON Schema の中の場所 ----

/**
 * JSON Schema の場所を、値の中の位置で表したもの。区切りは "/"。
 * "*" は配列の要素（値では最後の要素を使う）、"{}" はテキストの値（値では最初のキーの値を使う）、
 * "{key}" はテキストのキー（言語タグ）。
 */
interface Location {
  path: string;
  schema: Json;
}

function locationsOf(schema: Json, path: string[] = [], out: Location[] = []): Location[] {
  if (typeof schema !== "object" || schema === null) return out;
  out.push({ path: path.join("/"), schema });
  for (const [key, sub] of Object.entries(schema.properties ?? {})) locationsOf(sub, [...path, key], out);
  if (Array.isArray(schema.items)) for (const sub of schema.items) locationsOf(sub, [...path, "*"], out);
  else if (schema.items !== undefined) locationsOf(schema.items, [...path, "*"], out);
  if (typeof schema.additionalProperties === "object") locationsOf(schema.additionalProperties, [...path, "{}"], out);
  if (schema.propertyNames !== undefined) locationsOf(schema.propertyNames, [...path, "{key}"], out);
  for (const key of ["anyOf", "allOf", "oneOf"]) for (const sub of schema[key] ?? []) locationsOf(sub, path, out);
  return out;
}

const isArray = (s: Json): boolean => s.type === "array";
/** 決まった値（const、enum）でない文字列 */
const isFreeString = (s: Json): boolean => s.type === "string" && s.const === undefined && s.enum === undefined;
/** テキスト（言語タグをキーにしたオブジェクト） */
const isText = (s: Json): boolean => s.type === "object" && s.propertyNames !== undefined;
/** 要素が決まった値 1 つで、重ねられない配列（type）。上限より前に、要素が 1 つに決まる */
const isSingleValueArray = (s: Json): boolean => s.items?.const !== undefined && s.uniqueItems === true;

/** とても長い値の長さ。V8 では、テキストの値の正規表現は約 800 万文字、言語タグの正規表現は約 550 万文字を超えると例外を投げる */
const HUGE = 9_000_000;

/** 同じとても長い値を、何度も作らない */
const cache = new Map<string, string>();
const once = (key: string, make: () => string) => () => {
  let value = cache.get(key);
  if (value === undefined) {
    value = make();
    cache.set(key, value);
  }
  return value;
};

/**
 * 上限を付けない文字列（docs/storage-rule.md の 4 章「上限を付けない項目」）。
 * どれも、validateBadge() / validateMetadata() と JSON Schema は、長さに比例する時間で確かめ、例外を投げない
 * （下の「とても長い値」で、huge の値を入れて確かめる）。
 */
const UNLIMITED_STRINGS: { match: RegExp; reason: string; huge: () => string }[] = [
  {
    match: /^(issuer\/id|credentialSubject\/id|credentialSchema(\/\*)?\/(id|type)|type\/\*)$/,
    reason: "OB 3.0・VC から引き継いだ識別子と型。空でないことだけを確かめ、DID などは長くなりうる",
    huge: once("did", () => `did:example:${"a".repeat(HUGE)}`),
  },
  {
    match: /^credentialSubject\/achievement\/criteria\/narrative$/,
    reason: "構造化データから作る文章。長さは構造化データの上限で決まる",
    huge: once("text", () => "あ".repeat(HUGE)),
  },
  {
    match: /^validFrom$/,
    reason: "OB 3.0 の日時。形（pattern）で確かめ、秒の小数の桁だけが長くなりうる",
    huge: once("dateTime", () => `2025-04-01T00:00:00.${"0".repeat(HUGE)}Z`),
  },
  {
    match: /(^|\/)alignment(\/\*)?\/targetType$/,
    reason: "OB 3.0 の AlignmentTargetType。決まった値か、ext: の後に英数字と . - _ を続けた値",
    huge: once("ext", () => `ext:${"a".repeat(HUGE)}`),
  },
  {
    match: /^(issuedOn|completedOn|period\/(startDate|endDate))$/,
    reason: "日付（YYYY-MM-DD）。形で長さが決まる",
    huge: once("date", () => `2025-04-01${"0".repeat(HUGE)}`),
  },
  {
    match: /(^|\/)(issuerCountry|country)$/,
    reason: "国コード（大文字 2 文字）。形で長さが決まる",
    huge: once("country", () => "J".repeat(HUGE)),
  },
];

const unlimitedOf = (path: string) => UNLIMITED_STRINGS.find((u) => u.match.test(path));

// ---- 確かめる JSON Schema と、すべての項目を書いた値 ----

const fullAlignment = (id: string) => ({
  type: ["Alignment"],
  targetName: `スキル標準 ${id}`,
  targetUrl: `https://example.org/skills/${id}`,
  targetCode: `S-${id}`,
  targetDescription: `説明 ${id}`,
  targetFramework: `枠組み ${id}`,
  targetType: "CFItem",
});

/** すべての記述子と項目を書いた構造化データ（配列は 1 件） */
const fullDescriptors: Json = {
  type: ["MicroCredentialDescriptors"],
  learningOutcomes: [{ description: { ja: "学修成果", en: "Learning outcome" }, alignment: fullAlignment("lo") }],
  languages: ["ja", "en"],
  participation: { mode: "online", timing: "synchronous", description: { ja: "授業の方法" } },
  learnerEffort: { totalHours: 90, contactHours: 30, description: { ja: "学習量" } },
  assessments: [{ method: "project", description: { ja: "評価" } }],
  qualityAssurance: {
    internal: { name: { ja: "内部質保証" }, url: "https://example.org/qa" },
    external: [{ name: { ja: "外部質保証" }, url: "https://example.org/qa/external" }],
  },
  levels: [{ framework: "大学の課程", value: "学士", url: "https://example.org/levels" }],
  certification: { ja: "証明書" },
  recognitions: [{ kind: "credit", scheme: "UCTS", amount: 2, description: { ja: "単位" } }],
  prerequisites: [{ description: { ja: "前提条件" }, url: "https://example.org/prerequisites" }],
  stackableInto: [{ name: { ja: "積み上げ先" }, url: "https://example.org/stack" }],
};

/** すべての項目を書いたバッジ。achievement.alignment は、フレームワーク 1.0 の後にもう 1 件置く */
const fullBadge: Json = (() => {
  const badge: Json = structuredClone(exampleBadge);
  badge.credentialSubject.identifier = [{ type: "IdentityObject", identityHash: "hash", hashed: true }];
  badge.credentialSubject.achievement.alignment.push(fullAlignment("achievement"));
  badge.credentialSubject.achievement.microCredentialDescriptors = structuredClone(fullDescriptors);
  return withNarrative(badge);
})();

/** 構造化データが形に合っていれば、criteria.narrative を構造化データから作り直す（文章との一致は JSON Schema では確かめない） */
function withNarrative(badge: Json): Json {
  const achievement = badge?.credentialSubject?.achievement;
  const descriptors = MicroCredentialDescriptors.safeParse(achievement?.microCredentialDescriptors);
  if (descriptors.success) achievement.criteria.narrative = toCriteriaNarrative(descriptors.data);
  return badge;
}

const fullEuMicrocredential: Json = {
  ...structuredClone(validEuMicrocredential),
  notionalWorkload: { hours: 30, ectsCredits: 1 },
  level: { framework: "EQF", value: "6" },
  assessment: { types: ["assignment"], description: { ja: "評価" } },
  qualityAssurance: {
    description: { ja: "質保証" },
    body: { name: { ja: "認証機関" }, id: "https://example.org/qa", country: "JP" },
  },
};

const fullCompletionCertificate: Json = {
  ...structuredClone(validCompletionCertificate),
  provider: { name: { ja: "サンプル大学" }, id: "https://example.ac.jp", country: "JP" },
  grade: "A",
};

/** 配列の場所ごとに、n 件の、どれも違う中身の要素を作る（値の中の位置で引く） */
type ArrayOf = (n: number) => unknown[];
const range = <T>(n: number, item: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => item(i));
const descriptorArrays: Record<string, ArrayOf> = {
  learningOutcomes: (n) => range(n, ARRAY_ITEMS.learningOutcomes),
  languages: (n) => range(n, ARRAY_ITEMS.languages),
  assessments: (n) => range(n, ARRAY_ITEMS.assessments),
  "qualityAssurance/external": (n) => range(n, ARRAY_ITEMS.external),
  levels: (n) => range(n, ARRAY_ITEMS.levels),
  recognitions: (n) => range(n, ARRAY_ITEMS.recognitions),
  prerequisites: (n) => range(n, ARRAY_ITEMS.prerequisites),
  stackableInto: (n) => range(n, ARRAY_ITEMS.stackableInto),
};

/** 先頭の要素を残し、残りを item で埋めた n 件 */
const after = (head: readonly unknown[], item: (i: number) => unknown): ArrayOf => (n) => [
  ...head,
  ...range(n - head.length, item),
];

interface Target {
  name: string;
  schema: Json;
  Ajv: typeof Ajv2019 | typeof Ajv2020;
  base: Json;
  /** base に無い場所（schema.json の、オブジェクト 1 つで書く credentialSchema）を持つ値 */
  alternatives?: Json[];
  /** 書き換えた後に整える（バッジの criteria.narrative を作り直す） */
  prepare: (input: Json) => Json;
  validate: (input: Json) => { success: boolean; issues?: unknown[] };
  arrays: Record<string, ArrayOf>;
}

const profileTarget = (
  profile: ProfileDefinition,
  base: Json,
  arrays: Record<string, ArrayOf>,
): Target => ({
  name: `dist/schemas/${profile.id}.json`,
  schema: toJsonSchema(profile),
  Ajv: Ajv2020,
  base,
  prepare: (input) => input,
  validate: (input) => validateMetadata(profile, input),
  arrays,
});

const targets: Target[] = [
  {
    name: "schema.json",
    schema: toCredentialJsonSchema(),
    Ajv: Ajv2019,
    base: fullBadge,
    alternatives: [{ ...fullBadge, credentialSchema: exampleBadge.credentialSchema[1] }],
    prepare: withNarrative,
    validate: validateBadge,
    arrays: {
      "@context": after(exampleBadge["@context"], (i) => `https://example.org/contexts/${i}`),
      type: after(exampleBadge.type, (i) => `ExampleType${i}`),
      credentialSchema: after(exampleBadge.credentialSchema, (i) => ({
        id: `https://example.org/schemas/${i}`,
        type: "1EdTechJsonSchemaValidator2019",
      })),
      "credentialSubject/identifier": (n) => range(n, (i) => ({ type: "IdentityObject", identityHash: `hash${i}` })),
      "credentialSubject/achievement/alignment": after(
        exampleBadge.credentialSubject.achievement.alignment,
        (i) => fullAlignment(`achievement${i}`),
      ),
      ...Object.fromEntries(Object.entries(descriptorArrays).map(([path, f]) => [DESCRIPTORS_PATH + path, f])),
    },
  },
  profileTarget(microCredentialProfile, fullDescriptors, descriptorArrays),
  profileTarget(euMicrocredentialProfile, fullEuMicrocredential, {
    awardingBody: (n) => range(n, (i) => ({ name: { ja: `授与機関 ${i}` } })),
    learningOutcomes: (n) => range(n, (i) => ({ ja: `学習成果 ${i}` })),
    // 評価の種類は重ねて書ける（語彙の 9 種を繰り返す）
    "assessment/types": (n) => range(n, (i) => AssessmentMethod.options[i % AssessmentMethod.options.length]),
  }),
  profileTarget(completionCertificateProfile, fullCompletionCertificate, {
    completionRequirements: (n) => range(n, (i) => ({ ja: `修了要件 ${i}` })),
  }),
];

/** validate() と、format を確かめない Ajv と、ajv-formats で format も確かめる Ajv の結果 */
function resultsOf(target: Target, input: Json) {
  return {
    rule: target.validate(input).success,
    jsonSchema: jsonSchemaOf(target)(input),
    jsonSchemaWithFormats: jsonSchemaWithFormatsOf(target)(input),
  };
}

const compiled = new Map<string, (input: unknown) => boolean>();
function compile(target: Target, withFormats: boolean): (input: unknown) => boolean {
  const key = `${target.name} ${withFormats}`;
  let validate = compiled.get(key);
  if (validate === undefined) {
    const ajv = new target.Ajv(withFormats ? { strict: false } : { strict: false, validateFormats: false });
    if (withFormats) addFormats.default(ajv);
    const fn = ajv.compile(target.schema);
    validate = (input) => fn(input) as boolean;
    compiled.set(key, validate);
  }
  return validate;
}
const jsonSchemaOf = (target: Target) => compile(target, false);
const jsonSchemaWithFormatsOf = (target: Target) => compile(target, true);

// ---- 値の中の位置 ----

/** path の親と、最後の区切り。"*" は最後の要素、"{}" は最初のキーにする */
function resolve(root: Json, path: string): { parent: Json; key: string | number } {
  const segments = path.split("/");
  let parent: Json = { "": root };
  let key: string | number = "";
  for (const segment of segments) {
    const node: Json = parent[key];
    if (typeof node !== "object" || node === null) throw new Error(`${path} の ${segment} がありません`);
    parent = node;
    if (segment === "*") key = node.length - 1;
    else if (segment === "{}") key = Object.keys(node)[0] ?? "";
    else key = segment;
    if (!(key in parent)) throw new Error(`${path} の ${segment} がありません`);
  }
  return { parent, key };
}

/** 値の中の path に value を入れたもの。"{key}" で終わる path は、そのテキストの最初のキーを value に替える */
function replaced(target: Target, path: string, value: unknown): Json {
  const bases = [target.base, ...(target.alternatives ?? [])];
  const base = bases.find((b) => {
    try {
      resolve(b, path.replace(/\/\{key\}$/, ""));
      return true;
    } catch {
      return false;
    }
  });
  if (base === undefined) throw new Error(`${path} を持つ値がありません`);
  const input = structuredClone(base);
  if (path.endsWith("/{key}")) {
    const { parent, key } = resolve(input, path.slice(0, -"/{key}".length));
    const text = parent[key];
    const [first, ...rest] = Object.keys(text);
    parent[key] = Object.fromEntries([[value, text[first ?? ""]], ...rest.map((k) => [k, text[k]])]);
  } else {
    const { parent, key } = resolve(input, path);
    parent[key] = value;
  }
  return target.prepare(input);
}

/** 文字列の場所の上限と、上限ちょうどの長さの値を作る関数 */
function stringKindOf(schema: Json): { max: number; ofLength: (n: number) => string; supplementary: boolean } {
  if (schema.format === "uri") {
    return { max: URL_MAX_LENGTH, ofLength: (n) => urlOfLength("limit", n), supplementary: false };
  }
  if (schema.maxLength === LANGUAGE_TAG_MAX_LENGTH && schema.pattern?.startsWith("^[A-Za-z]{2,3}")) {
    return { max: LANGUAGE_TAG_MAX_LENGTH, ofLength: (n) => languageTagOfLength("ja-x", n), supplementary: false };
  }
  return { max: TEXT_MAX_LENGTH, ofLength: (n) => textOfLength("limit", n), supplementary: true };
}

/** U+10000 以上の文字（UTF-16 で 2 単位）だけで、長さ n（コードポイント）のテキストの値 */
const supplementaryOfLength = (n: number): string => "😀".repeat(n);

// ---- テスト ----

/**
 * 上限いっぱいのバッジの検証の時間（docs/storage-rule.md の 4 章）。
 * 手元（Apple Silicon、Node 26）では validateBadge() が約 0.6 秒、Ajv が約 0.55 秒、
 * GitHub Actions の CI（ubuntu-latest）では validateBadge() が約 1.1〜1.6 秒、Ajv が約 0.5〜0.9 秒で終わる。
 * CI の機械は速さが揺れるので、落ちないよう、しきい値は CI の実測に 2 倍ほどの余裕をとった 3 秒にしている。実測は標準エラー出力に出す。
 * 3 回測り、中央値で比べる。ほかのテストの大きな値がメモリに残っていない、このファイルの最初に測る。
 */
const TIME_LIMIT_MS = 3000;

describe("上限いっぱいのバッジ", () => {
  it(
    "validateBadge() と Ajv が通し、時間内に終わる",
    () => {
      const badge = largestBadge();
      const validateJson = compile(targets[0] as Target, true);
      const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
      const time = (f: () => boolean) =>
        range(3, () => {
          const start = performance.now();
          expect(f()).toBe(true);
          return performance.now() - start;
        });
      const rule = time(() => validateBadge(badge).success);
      const ajv = time(() => validateJson(badge));
      // 既定のレポーターは通ったテストの console の出力を出さないので、標準エラー出力に直接書く（CI のログで実測を見る）
      process.stderr.write(
        `上限いっぱいのバッジ（criteria.narrative ${badge.credentialSubject.achievement.criteria.narrative.length} 文字）: ` +
          `validateBadge() ${rule.map((t) => t.toFixed(0)).join("、")} ミリ秒、Ajv ${ajv.map((t) => t.toFixed(0)).join("、")} ミリ秒\n`,
      );
      expect(median(rule)).toBeLessThan(TIME_LIMIT_MS);
      expect(median(ajv)).toBeLessThan(TIME_LIMIT_MS);
    },
    120_000,
  );

  it("上限を超える大きな配列（2 万件）も、すぐに落とす", () => {
    const badge: Json = structuredClone(fullBadge);
    badge.credentialSubject.achievement.microCredentialDescriptors.learningOutcomes = range(20000, (i) => ({
      description: { ja: `学修成果 ${i}` },
    }));
    const start = performance.now();
    expect(validateBadge(badge).success).toBe(false);
    // JSON Schema の検証（Ajv の既定の設定）は、maxItems で落ちた後、uniqueItems の総当たりをしない
    expect(compile(targets[0] as Target, true)(badge)).toBe(false);
    expect(performance.now() - start).toBeLessThan(TIME_LIMIT_MS);
  });
});


describe.each(targets)("$name の配列・文字列・テキストの上限", (target) => {
  const locations = locationsOf(target.schema);
  const arrays = locations.filter((l) => isArray(l.schema));
  const strings = locations.filter((l) => isFreeString(l.schema));
  const texts = locations.filter((l) => isText(l.schema));

  it("すべての配列に maxItems がある", () => {
    expect(arrays.length).toBeGreaterThan(0);
    expect(arrays.filter((l) => l.schema.maxItems === undefined).map((l) => l.path)).toEqual([]);
  });

  it("すべてのテキストに maxProperties（言語の数）がある", () => {
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.filter((l) => l.schema.maxProperties !== LANGUAGES_MAX).map((l) => l.path)).toEqual([]);
  });

  it("文字列には、上限を付けない理由を挙げたもののほか、すべて maxLength がある", () => {
    const missing = strings.filter((l) => l.schema.maxLength === undefined && unlimitedOf(l.path) === undefined);
    expect(missing.map((l) => l.path)).toEqual([]);
    // 上限を付けないものに、上限が付いていない（一覧が古くなっていない）
    const limitedButListed = strings.filter((l) => l.schema.maxLength !== undefined && unlimitedOf(l.path) !== undefined);
    expect(limitedButListed.map((l) => l.path)).toEqual([]);
  });

  it("すべての項目を書いた値は通る", () => {
    expect(resultsOf(target, structuredClone(target.base))).toEqual({
      rule: true,
      jsonSchema: true,
      jsonSchemaWithFormats: true,
    });
  });

  describe("配列の件数", () => {
    const counted = arrays.filter((l) => !isSingleValueArray(l.schema));

    it("要素の決まった type の配列のほかは、件数を変える例がある", () => {
      expect(counted.filter((l) => target.arrays[l.path] === undefined).map((l) => l.path)).toEqual([]);
    });

    it.each(counted.map((l) => [l.path, l] as const))("%s", (path, location) => {
      const max = location.schema.maxItems;
      expect(max).toBe(path.endsWith("languages") ? LANGUAGES_MAX : ARRAY_MAX_ITEMS);
      const make = target.arrays[path] as ArrayOf;
      const both = (value: boolean) => ({ rule: value, jsonSchema: value, jsonSchemaWithFormats: value });
      expect(resultsOf(target, replaced(target, path, make(max))), "上限ちょうど").toEqual(both(true));
      expect(resultsOf(target, replaced(target, path, make(max + 1))), "上限を 1 つ超える").toEqual(both(false));
    });
  });

  describe("テキストの言語の数", () => {
    it.each(texts.map((l) => [l.path] as const))("%s", (path) => {
      const textOf = (n: number) => Object.fromEntries(range(n, (i) => [`ja-x-k${i}`, `値 ${i}`]));
      const both = (value: boolean) => ({ rule: value, jsonSchema: value, jsonSchemaWithFormats: value });
      expect(resultsOf(target, replaced(target, path, textOf(LANGUAGES_MAX))), "上限ちょうど").toEqual(both(true));
      expect(resultsOf(target, replaced(target, path, textOf(LANGUAGES_MAX + 1))), "上限を 1 つ超える").toEqual(
        both(false),
      );
    });
  });

  describe("文字列の長さ（コードポイントで数える）", () => {
    const limited = strings.filter((l) => l.schema.maxLength !== undefined);
    it.each(limited.map((l) => [l.path, l] as const))("%s", (path, location) => {
      const { max, ofLength, supplementary } = stringKindOf(location.schema);
      expect(location.schema.maxLength).toBe(max);
      const both = (value: boolean) => ({ rule: value, jsonSchema: value, jsonSchemaWithFormats: value });
      const check = (value: string, expected: boolean, label: string) =>
        expect(resultsOf(target, replaced(target, path, value)), label).toEqual(both(expected));
      check(ofLength(max), true, "上限ちょうど");
      check(ofLength(max + 1), false, "上限を 1 つ超える");
      if (supplementary) {
        // UTF-16 の単位では上限を超えるが、コードポイントでは上限ちょうど
        check(supplementaryOfLength(max), true, "U+10000 以上の文字で上限ちょうど");
        check(supplementaryOfLength(max + 1), false, "U+10000 以上の文字で上限を 1 つ超える");
        check(`${"あ".repeat(max - 1)}😀`, true, "最後の 1 文字だけ U+10000 以上の文字で上限ちょうど");
      }
    });
  });

  describe("とても長い値（数百万文字）でも例外を投げない", () => {
    afterAll(() => cache.clear());
    const hugeOf = (schema: Json, path: string): string => {
      const unlimited = unlimitedOf(path);
      if (unlimited !== undefined) return unlimited.huge();
      const { max } = stringKindOf(schema);
      // 上限のある値は、正規表現に掛けると例外を投げる長さにする。長さで先に断らないと、例外になる
      if (max === TEXT_MAX_LENGTH) return once("text", () => "あ".repeat(HUGE))();
      if (schema.format === "uri") return once("url", () => `https://example.org/${"a/".repeat(HUGE / 2)}`)();
      return once("tag", () => `ja${"-a".repeat(HUGE / 2)}`)();
    };
    it.each(strings.map((l) => [l.path, l] as const))("%s", (path, location) => {
      const input = replaced(target, path, hugeOf(location.schema, path));
      const result = target.validate(input);
      // format（uri、date-time）も確かめる Ajv で当てる。Ajv の既定の設定では、maxLength で落ちた値に pattern と format を当てない
      const ajv = jsonSchemaWithFormatsOf(target)(input);
      if (location.schema.maxLength !== undefined) {
        expect({ result: result.success, ajv }).toEqual({ result: false, ajv: false });
        // エラーの文と位置に、長い値をそのまま入れない
        expect(JSON.stringify(result.issues).length).toBeLessThan(5000);
      }
    });
  });
});

describe("長すぎる値は、正規表現に掛けずに断る", () => {
  it("テキストの値は、長さの誤りだけを返す（正規表現の誤りは出さない）", () => {
    const result = TextValue.safeParse(`\u0000${"a".repeat(TEXT_MAX_LENGTH)}`);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "テキストの値は 10,000 文字以下にしてください（文字はコードポイントで数えます）",
    ]);
  });

  it("バッジの発行機関の名前（複数行のテキスト）、URL、言語タグも、長さの誤りだけを返す", () => {
    const badge: Json = structuredClone(fullBadge);
    const d = badge.credentialSubject.achievement.microCredentialDescriptors;
    badge.issuer.name = `\u0000${"a".repeat(TEXT_MAX_LENGTH)}`;
    d.qualityAssurance.internal.url = `javascript:${"a".repeat(URL_MAX_LENGTH)}`;
    d.languages = [`!${"a".repeat(LANGUAGE_TAG_MAX_LENGTH)}`];
    const result = validateBadge(badge);
    expect(result.success ? [] : result.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["issuer.name", "テキストは 10,000 文字以下にしてください（文字はコードポイントで数えます）"],
      [
        "credentialSubject.achievement.microCredentialDescriptors.languages.0",
        "言語タグは 2,048 文字以下にしてください（文字はコードポイントで数えます）",
      ],
      [
        "credentialSubject.achievement.microCredentialDescriptors.qualityAssurance.internal.url",
        "URL は 2,048 文字以下にしてください（文字はコードポイントで数えます）",
      ],
    ]);
  });

  it("テキストの言語の数とキーの長さは、言語ごとの値を確かめる前に断る", () => {
    const badge: Json = structuredClone(fullBadge);
    const d = badge.credentialSubject.achievement.microCredentialDescriptors;
    d.certification = Object.fromEntries(range(LANGUAGES_MAX + 1, (i) => [`ja-x-k${i}`, "\u0000"]));
    d.participation.description = { [languageTagOfLength("ja-x", LANGUAGE_TAG_MAX_LENGTH + 1)]: "\u0000" };
    const result = validateBadge(badge);
    expect(result.success ? [] : result.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      [
        "credentialSubject.achievement.microCredentialDescriptors.participation.description",
        "テキストのキー（言語タグ）は 2,048 文字以下にしてください（文字はコードポイントで数えます）",
      ],
      ["credentialSubject.achievement.microCredentialDescriptors.certification", "テキストの言語は 10 までにしてください"],
    ]);
  });
});

describe("長い値を持つ要素の重なり", () => {
  // 重なりは、まず長い文字列を長さと前後の数文字にした形で比べ、その形が同じ要素だけを値のまま比べる（src/common.ts）
  const long = (middle: string) => `${"あ".repeat(100)}${middle}${"い".repeat(100)}`;
  const withOutcomes = (descriptions: string[]) => {
    const badge: Json = structuredClone(fullBadge);
    badge.credentialSubject.achievement.microCredentialDescriptors.learningOutcomes = descriptions.map((ja) => ({
      description: { ja },
    }));
    return withNarrative(badge);
  };

  it("長さと前後が同じで、中ほどだけが違う値の要素は、重ならない", () => {
    const badge = withOutcomes([long("う"), long("え")]);
    expect(validateBadge(badge).success).toBe(true);
    expect(compile(targets[0] as Target, true)(badge)).toBe(true);
  });

  it("同じ長い値の要素は、重なる", () => {
    const badge = withOutcomes([long("う"), long("う")]);
    expect(validateBadge(badge).success).toBe(false);
    expect(compile(targets[0] as Target, true)(badge)).toBe(false);
  });
});
