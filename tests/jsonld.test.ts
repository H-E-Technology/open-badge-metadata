import { contexts as vcContexts } from "@digitalbazaar/credentials-context";
import { contexts as obContexts } from "@digitalcredentials/open-badges-context";
import jsonld from "jsonld";
import { describe, expect, it } from "vitest";
import exampleBadge from "../examples/microcredential-badge.json" with { type: "json" };
import {
  CONTEXT_URL,
  OB_CONTEXT_URL,
  OB_CONTEXT_URLS,
  VOCAB_URL,
  jsonLdContext,
  microCredentialProfile,
  narrativeTestVectors,
  validateBadge,
  validateMetadata,
} from "../src/index.ts";
import obContext from "./vendor/context-3.0.3.json" with { type: "json" };

/**
 * このルールのコンテキストを、本物の JSON-LD 処理系に通して確かめる。
 * 署名付きのバッジ（Data Integrity）は JSON-LD として処理されるので、
 * ここで通らないコンテキストは、発行時や検証時に失敗する。
 *
 * コンテキストはネットワークから取らず、手元の写しを使う。
 * @context の 2 番目に書ける OB 3.0 のコンテキスト（context-3.0.3.json）は、
 * 配信中のものを写した tests/vendor/ のものを使う（npm のパッケージの写しは古い）。
 * ほかの版と拡張用・VC 2.0 のコンテキストは、npm のパッケージの写しを使う。
 */
const documents = new Map<string, unknown>([
  ...vcContexts,
  ...obContexts,
  [OB_CONTEXT_URL, obContext],
  [CONTEXT_URL, jsonLdContext],
]);

const documentLoader = async (url: string) => {
  if (!documents.has(url)) throw new Error(`手元に無いコンテキスト: ${url}`);
  return { contextUrl: null, documentUrl: url, document: documents.get(url) };
};

/** safe: true にすると、コンテキストに定義の無い項目があったときに失敗する */
const options = { documentLoader, safe: true };

const OB = "https://purl.imsglobal.org/spec/vc/ob/vocab.html#";
const term = (name: string): string => `${VOCAB_URL}${name}`;

type Node = Record<string, any>;

async function expandDescriptors(badge: unknown): Promise<Node> {
  const [credential] = (await jsonld.expand(badge, options)) as Node[];
  const subject = credential?.["https://www.w3.org/2018/credentials#credentialSubject"]?.[0];
  const achievement = subject?.[`${OB}achievement`]?.[0];
  return achievement?.[term("microCredentialDescriptors")]?.[0];
}

/** RDF に正規化した N-Quads（署名の前処理と同じ） */
const toNQuads = (badge: unknown): Promise<string> =>
  jsonld.canonize(badge, { ...options, algorithm: "RDFC-1.0", format: "application/n-quads" });

const badgeWith = (descriptors: unknown): unknown => ({
  ...exampleBadge,
  credentialSubject: {
    ...exampleBadge.credentialSubject,
    achievement: {
      ...exampleBadge.credentialSubject.achievement,
      microCredentialDescriptors: descriptors,
    },
  },
});

describe("JSON-LD コンテキスト", () => {
  it("足す項目名は microCredentialDescriptors の 1 つだけ", () => {
    const names = Object.keys(jsonLdContext["@context"]).filter((key) => !key.startsWith("@"));
    expect(names).toEqual(["microCredentialDescriptors"]);
  });

  it("記載例のバッジを、定義の無い項目なしで展開できる", async () => {
    const descriptors = await expandDescriptors(exampleBadge);
    expect(descriptors["@type"]).toEqual([term("MicroCredentialDescriptors")]);

    const effort = descriptors[term("learnerEffort")][0];
    expect(effort[term("totalHours")]).toEqual([{ "@value": 90 }]);
    expect(effort[term("contactHours")]).toEqual([{ "@value": 30 }]);
  });

  it("テキストは言語タグ付きの値になる。配列は順序の無い集合になる（@list にしない）", async () => {
    const descriptors = await expandDescriptors(exampleBadge);
    const outcomes = descriptors[term("learningOutcomes")] as Node[];
    expect(outcomes.map((o) => o["https://schema.org/description"])).toEqual([
      [{ "@value": "データサイエンスの基本概念を理解する", "@language": "ja" }],
      [{ "@value": "統計手法を実世界の問題に適用する", "@language": "ja" }],
    ]);
    expect(outcomes.every((o) => !("@list" in o))).toBe(true);
  });

  it("コンテキストの項目に、@list のコンテナは無い", () => {
    // @list にすると、要素が 4 つ以上の配列で RDF の正規化が既定の上限に当たる（tests/signed-arrays.test.ts）
    const terms = jsonLdContext["@context"].microCredentialDescriptors["@context"];
    expect(JSON.stringify(terms)).not.toContain("@list");
  });

  it.each(narrativeTestVectors.map((v) => [v.name, v] as const))(
    "照合用データ「%s」の構造化データを展開できる",
    async (_, vector) => {
      const descriptors = await expandDescriptors(badgeWith(vector.descriptors));
      expect(descriptors["@type"]).toEqual([term("MicroCredentialDescriptors")]);
    },
  );

  it("学修成果の中の alignment は、OB 3.0 の Alignment として読める", async () => {
    const full = narrativeTestVectors.find((v) => v.descriptors.learningOutcomes[0]?.alignment);
    const descriptors = await expandDescriptors(badgeWith(full?.descriptors));
    const outcome = descriptors[term("learningOutcomes")][0];
    const alignment = outcome[`${OB}alignment`][0];
    expect(alignment["@type"]).toEqual(["https://schema.org/AlignmentObject"]);
    expect(alignment["https://schema.org/targetName"]).toEqual([
      { "@value": "サンプルスキル標準 データ分析 1" },
    ]);
  });

  it("OB 3.0 の Alignment の 7 項目は、学修成果の中でもバッジ本体でも展開できる", async () => {
    const alignment = {
      type: ["Alignment"],
      targetName: "サンプルスキル標準 データ分析 1",
      targetUrl: "https://example.org/skills/ds-1",
      targetCode: "DS-1",
      targetDescription: "データ分析の基礎",
      targetFramework: "サンプルスキル標準",
      targetType: "ceasn:Competency",
    };
    const base = exampleBadge.credentialSubject.achievement;
    const badge = {
      ...exampleBadge,
      credentialSubject: {
        ...exampleBadge.credentialSubject,
        achievement: {
          ...base,
          alignment: [...base.alignment, alignment],
          microCredentialDescriptors: {
            ...base.microCredentialDescriptors,
            learningOutcomes: [{ description: { ja: "統計手法を適用する" }, alignment }],
          },
        },
      },
    };
    const [credential] = (await jsonld.expand(badge, options)) as Node[];
    const achievement =
      credential?.["https://www.w3.org/2018/credentials#credentialSubject"]?.[0]?.[
        `${OB}achievement`
      ]?.[0];
    const descriptors = achievement[term("microCredentialDescriptors")][0];
    const inOutcome = descriptors[term("learningOutcomes")][0][`${OB}alignment`][0];
    const inAchievement = achievement[`${OB}alignment`][1];

    for (const expanded of [inOutcome, inAchievement]) {
      expect(expanded).toEqual({
        "@type": ["https://schema.org/AlignmentObject"],
        "https://schema.org/targetName": [{ "@value": "サンプルスキル標準 データ分析 1" }],
        "https://schema.org/targetUrl": [
          {
            "@value": "https://example.org/skills/ds-1",
            "@type": "https://www.w3.org/2001/XMLSchema#anyURI",
          },
        ],
        [`${OB}targetCode`]: [{ "@value": "DS-1" }],
        "https://schema.org/targetDescription": [{ "@value": "データ分析の基礎" }],
        "https://schema.org/targetFramework": [{ "@value": "サンプルスキル標準" }],
        [`${OB}targetType`]: [{ "@value": "ceasn:Competency" }],
      });
    }
  });

  it("Alignment に定義の無い項目は、展開の段階で失敗する", async () => {
    const badge = badgeWith({
      ...exampleBadge.credentialSubject.achievement.microCredentialDescriptors,
      learningOutcomes: [
        {
          description: { ja: "統計手法を適用する" },
          alignment: {
            type: ["Alignment"],
            targetName: "a",
            targetUrl: "https://e.org/a",
            foo: "x",
          },
        },
      ],
    });
    await expect(jsonld.expand(badge, options)).rejects.toThrow();
  });

  it("type に定義の無い値を並べると、展開の段階で失敗する", async () => {
    const descriptors = exampleBadge.credentialSubject.achievement.microCredentialDescriptors;
    const withOther = badgeWith({ ...descriptors, type: ["MicroCredentialDescriptors", "Other"] });
    await expect(jsonld.expand(withOther, options)).rejects.toThrow();

    const alignmentWithOther = badgeWith({
      ...descriptors,
      learningOutcomes: [
        {
          description: { ja: "統計手法を適用する" },
          alignment: {
            type: ["Alignment", "Other"],
            targetName: "a",
            targetUrl: "https://e.org/a",
          },
        },
      ],
    });
    await expect(jsonld.expand(alignmentWithOther, options)).rejects.toThrow();
  });

  it("配列に重ねた同じ文字列は RDF で 1 つに畳まれるので、検証で落とす", async () => {
    const descriptors = exampleBadge.credentialSubject.achievement.microCredentialDescriptors;
    const languagesTwice = { ...descriptors, languages: ["ja", "en", "ja"] };
    const withEn = { ...descriptors, languages: ["ja", "en"] };
    // ["ja", "en", "ja"] と ["ja", "en"] は同じ RDF になり、署名では区別できない
    expect(await toNQuads(badgeWith(languagesTwice))).toBe(await toNQuads(badgeWith(withEn)));
    expect(validateMetadata(microCredentialProfile, withEn).success).toBe(true);
    expect(validateMetadata(microCredentialProfile, languagesTwice).success).toBe(false);

    const typeTwice = {
      ...descriptors,
      type: ["MicroCredentialDescriptors", "MicroCredentialDescriptors"],
    };
    expect(await toNQuads(badgeWith(typeTwice))).toBe(await toNQuads(badgeWith(descriptors)));
    expect(validateMetadata(microCredentialProfile, typeTwice).success).toBe(false);
  });

  it("テキストの言語タグは RDF で小文字になるので、大文字小文字だけが違う要素も重なりとして検証で落とす", async () => {
    const descriptors = exampleBadge.credentialSubject.achievement.microCredentialDescriptors;
    const lower = { description: { ja: "統計" } };
    const upper = { description: { JA: "統計" } };
    expect(await toNQuads(badgeWith({ ...descriptors, learningOutcomes: [upper] }))).toBe(
      await toNQuads(badgeWith({ ...descriptors, learningOutcomes: [lower] })),
    );
    const withOutcomes = (learningOutcomes: unknown[]) =>
      validateMetadata(microCredentialProfile, { ...descriptors, learningOutcomes }).success;
    expect(withOutcomes([lower])).toBe(true);
    expect(withOutcomes([lower, upper])).toBe(false);
  });

  it("署名の前処理（RDF への正規化）ができる", async () => {
    const nquads = await jsonld.canonize(exampleBadge, {
      ...options,
      algorithm: "RDFC-1.0",
      format: "application/n-quads",
    });
    expect(nquads).toContain(term("totalHours"));
  });

  const withObContext = (url: string): unknown => ({
    ...exampleBadge,
    "@context": [exampleBadge["@context"][0], url, ...exampleBadge["@context"].slice(2)],
  });

  it.each(OB_CONTEXT_URLS.map((url) => [url]))(
    "@context の 2 番目に書ける %s で、記載例のバッジを展開・正規化できる",
    async (url) => {
      const badge = withObContext(url);
      expect(validateBadge(badge).success).toBe(true);
      const descriptors = await expandDescriptors(badge);
      expect(descriptors["@type"]).toEqual([term("MicroCredentialDescriptors")]);
      const nquads = await jsonld.canonize(badge, {
        ...options,
        algorithm: "RDFC-1.0",
        format: "application/n-quads",
      });
      expect(nquads).toContain(term("totalHours"));
    },
  );

  it("context-3.0.1.json は VC 2.0 のコンテキストと組むと展開できないので、validateBadge() でも落とす", async () => {
    const badge = withObContext("https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.1.json");
    await expect(jsonld.expand(badge, options)).rejects.toThrow(/protected term/);
    expect(validateBadge(badge).success).toBe(false);
  });

  it("定義の無い項目名は、展開の段階で失敗する", async () => {
    const typo = badgeWith({
      ...exampleBadge.credentialSubject.achievement.microCredentialDescriptors,
      learnerEffort: { totalHour: 90 },
    });
    await expect(jsonld.expand(typo, options)).rejects.toThrow();
  });
});
