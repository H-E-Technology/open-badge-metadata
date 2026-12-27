import exampleBadge from "../examples/microcredential-badge.json" with { type: "json" };
import {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  LANGUAGES_MAX,
  LANGUAGE_TAG_MAX_LENGTH,
  TEXT_MAX_LENGTH,
  URL_MAX_LENGTH,
  narrativeTestVectors,
  toCriteriaNarrative,
  type CompletionCertificateMetadata,
  type EuMicrocredentialMetadata,
  type MicroCredentialDescriptors,
  type NarrativeTestVector,
} from "../src/index.ts";

const vector = (name: string): NarrativeTestVector => {
  const found = narrativeTestVectors.find((v) => v.name === name);
  if (found === undefined) throw new Error(`照合用データ「${name}」がありません`);
  return found;
};

/** docs/storage-rule.md の記載例と同じ構造化データ */
export const validDescriptors: MicroCredentialDescriptors = vector("記載例").descriptors;

/** 上の構造化データから作られるはずの criteria.narrative */
export const validDescriptorsNarrative: string = vector("記載例").narrative;

/** 必須の記述子だけを持つ構造化データ */
export const minimalDescriptors: MicroCredentialDescriptors = vector("必須の記述子だけ").descriptors;

const ASSESSMENT_METHODS = AssessmentMethod.options;

/**
 * 構造化データの配列ごとに、i 番目の要素を作る。同じ配列の要素は、どれも違う中身になる。
 * 学修成果は、要素の中にも空白ノード（alignment）を持つ。評価の方法は、語彙の 9 区分を順に使い、10 件目からは説明を付ける
 */
export const ARRAY_ITEMS = {
  learningOutcomes: (i: number) => ({
    description: { ja: `学修成果 ${i}`, en: `Learning outcome ${i}` },
    alignment: {
      type: ["Alignment" as const],
      targetName: `スキル標準 ${i}`,
      targetUrl: `https://example.org/skills/${i}?a=1&b=2`,
      targetCode: `S-${i}`,
    },
  }),
  languages: (i: number) => `ja-x-r${i}`,
  assessments: (i: number) => ({
    method: ASSESSMENT_METHODS[i % ASSESSMENT_METHODS.length] ?? "other",
    ...(i < ASSESSMENT_METHODS.length ? {} : { description: { ja: `評価 ${i}` } }),
  }),
  external: (i: number) => ({ name: { ja: `認証機関 ${i}` }, url: `https://example.org/qa/${i}` }),
  levels: (i: number) => ({ framework: `枠組み ${i}`, value: `${i}` }),
  recognitions: (i: number) => ({ kind: "credit" as const, scheme: "UCTS", amount: i + 1 }),
  prerequisites: (i: number) => ({ description: { ja: `前提条件 ${i}` } }),
  stackableInto: (i: number) => ({
    name: { ja: `積み上げ先 ${i}` },
    url: `https://example.org/stack/${i}`,
  }),
} as const;

/** 構造化データの配列の名前。external は qualityAssurance.external */
export type ArrayName = keyof typeof ARRAY_ITEMS;
export const ARRAY_NAMES = Object.keys(ARRAY_ITEMS) as ArrayName[];

/** 構造化データの中の、name の配列 */
export const arrayIn = (descriptors: any, name: ArrayName): unknown[] =>
  name === "external" ? descriptors.qualityAssurance.external : descriptors[name];

/** 必須の記述子だけの構造化データに、names の配列をそれぞれ n 件で入れたもの */
export function descriptorsWithItems(
  names: readonly ArrayName[],
  n: number,
): MicroCredentialDescriptors {
  const descriptors: any = structuredClone(minimalDescriptors);
  for (const name of names) {
    const items = Array.from({ length: n }, (_, i) => ARRAY_ITEMS[name](i));
    if (name === "external") descriptors.qualityAssurance.external = items;
    else descriptors[name] = items;
  }
  return descriptors;
}

/**
 * http と https 以外のスキームの URL を入れた構造化データ。
 * どれも検証で落ちなければならない。
 */
export const unsafeUrlDescriptors: ReadonlyArray<readonly [name: string, descriptors: unknown]> = [
  [
    "学修成果の alignment に javascript: の URL",
    {
      ...minimalDescriptors,
      learningOutcomes: [
        {
          description: { ja: "表形式のデータを集計できる" },
          alignment: {
            type: ["Alignment"],
            targetName: "x](javascript:alert(1))",
            targetUrl: "javascript:alert(1)",
          },
        },
      ],
    },
  ],
  [
    "内部質保証に data: の URL",
    {
      ...minimalDescriptors,
      qualityAssurance: {
        internal: {
          name: { ja: "教務委員会による審査" },
          url: "data:text/html,<script>alert(1)</script>",
        },
      },
    },
  ],
];

export const validEuMicrocredential: EuMicrocredentialMetadata = {
  learner: { name: "山田 花子", identifier: "sha256$0f1e2d3c" },
  title: { ja: "データ分析入門", en: "Introduction to Data Analysis" },
  issuerCountry: "JP",
  awardingBody: [{ name: { ja: "サンプル大学" }, id: "https://example.ac.jp", country: "JP" }],
  issuedOn: "2026-11-25",
  learningOutcomes: [
    { ja: "表形式のデータを集計・可視化できる" },
    { ja: "基本的な統計量を説明できる" },
  ],
  notionalWorkload: { hours: 30 },
  level: null,
  assessment: { types: ["assignment", "exam"] },
  participationForm: "online",
  qualityAssurance: { description: { ja: "学内の教務委員会による審査" } },
};

export const validCompletionCertificate: CompletionCertificateMetadata = {
  certificateNumber: "CC-2026-0001",
  programName: { ja: "生成 AI 活用講座" },
  provider: { name: { ja: "サンプル大学" } },
  period: { startDate: "2026-10-01", endDate: "2026-11-20" },
  completedOn: "2026-11-20",
  totalHours: 15,
  completionRequirements: [{ ja: "全 8 回のうち 6 回以上出席" }, { ja: "最終課題の提出" }],
};

/*
 * 上限いっぱいの大きさの値（docs/storage-rule.md の 4 章「配列の件数と文字列の長さの上限」）。
 * 長さはコードポイントで数える。U+10000 以上の文字（UTF-16 で 2 単位）も混ぜる。
 */

/** 長さが n（コードポイント）のテキストの値。先頭に id を書くので、id ごとに違う値になる。絵文字（UTF-16 で 2 単位）を混ぜる */
export function textOfLength(id: string, n: number): string {
  const head = `${id} `;
  const need = n - [...head].length;
  const filler = "😀あa";
  return head + filler.repeat(Math.floor(need / 3)) + [...filler].slice(0, need % 3).join("");
}

/** 長さが n（コードポイント）の、改行を含む複数行のテキスト */
export const multilineTextOfLength = (id: string, n: number): string => {
  const text = textOfLength(id, n);
  const mid = text.indexOf(" ");
  return `${text.slice(0, mid)}\n${text.slice(mid + 1)}`;
};

/** 長さが n の http の URL。id ごとに違う値になる */
export const urlOfLength = (id: string, n: number): string => {
  const head = `https://example.org/${id}/`;
  return head + "a".repeat(n - head.length);
};

/** 長さが n の言語タグ。prefix（"ja-x-a" など）の後に、8 文字以下のサブタグを続ける */
export function languageTagOfLength(prefix: string, n: number): string {
  let tag = prefix;
  while (n - tag.length > 9) tag += "-abcdefgh";
  const rest = n - tag.length;
  // 残りが 1 文字のときは、1 文字のサブタグ（"-" と 0 文字）を作れないので、2 つに分ける
  return rest === 1 ? `${tag.slice(0, -9)}-abcd-abcd` : rest > 0 ? `${tag}-${"a".repeat(rest - 1)}` : tag;
}

/** 上限いっぱいの言語タグ（LANGUAGES_MAX 個）。言語の部分はどれも違う */
export const LARGEST_LANGUAGE_TAGS = ["ja", "en", "zh", "ko", "fr", "de", "es", "pt", "it", "ru", "ar", "hi"]
  .slice(0, LANGUAGES_MAX)
  .map((language) => languageTagOfLength(`${language}-x`, LANGUAGE_TAG_MAX_LENGTH));

/** 上限いっぱいのテキスト（LANGUAGES_MAX 言語、各値が TEXT_MAX_LENGTH 文字、キーが LANGUAGE_TAG_MAX_LENGTH 文字） */
const largestText = (id: string): Record<string, string> =>
  Object.fromEntries(LARGEST_LANGUAGE_TAGS.map((tag, i) => [tag, textOfLength(`${id}-${i}`, TEXT_MAX_LENGTH)]));

const largestValue = (id: string): string => textOfLength(id, TEXT_MAX_LENGTH);
const largestUrl = (id: string): string => urlOfLength(id, URL_MAX_LENGTH);

/** 上限いっぱいの alignment（OB 3.0 の Alignment の 7 項目すべて） */
const largestAlignment = (id: string) => ({
  type: ["Alignment" as const],
  targetName: largestValue(`${id}-name`),
  targetUrl: largestUrl(`${id}`),
  targetCode: largestValue(`${id}-code`),
  targetDescription: largestValue(`${id}-description`),
  targetFramework: largestValue(`${id}-framework`),
  targetType: "CFItem" as const,
});

const items = <T>(n: number, item: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => item(i));

/**
 * 上限いっぱいの構造化データ。すべての記述子と項目を書き、配列は ARRAY_MAX_ITEMS 件
 * （languages は LANGUAGES_MAX 件）、テキストは LANGUAGES_MAX 言語、文字列は上限の長さにする。
 * 配列の中の配列（学修成果の alignment の type）も書く。
 */
export function largestDescriptors(): MicroCredentialDescriptors {
  const n = ARRAY_MAX_ITEMS;
  return {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: items(n, (i) => ({
      description: largestText(`learningOutcome${i}`),
      alignment: largestAlignment(`learningOutcome${i}`),
    })),
    languages: LARGEST_LANGUAGE_TAGS,
    participation: { mode: "hybrid", timing: "mixed", description: largestText("participation") },
    learnerEffort: { totalHours: 100000, contactHours: 100000, description: largestText("learnerEffort") },
    assessments: items(n, (i) => ({
      method: ASSESSMENT_METHODS[i % ASSESSMENT_METHODS.length] ?? "other",
      description: largestText(`assessment${i}`),
    })),
    qualityAssurance: {
      internal: { name: largestText("internal"), url: largestUrl("internal") },
      external: items(n, (i) => ({ name: largestText(`external${i}`), url: largestUrl(`external${i}`) })),
    },
    levels: items(n, (i) => ({
      framework: largestValue(`framework${i}`),
      value: largestValue(`level${i}`),
      url: largestUrl(`level${i}`),
    })),
    certification: largestText("certification"),
    recognitions: items(n, (i) => ({
      kind: "credit" as const,
      scheme: largestValue(`scheme${i}`),
      amount: 100000,
      description: largestText(`recognition${i}`),
    })),
    prerequisites: items(n, (i) => ({ description: largestText(`prerequisite${i}`), url: largestUrl(`prerequisite${i}`) })),
    stackableInto: items(n, (i) => ({ name: largestText(`stackableInto${i}`), url: largestUrl(`stackableInto${i}`) })),
  };
}

/**
 * 上限いっぱいのバッジ。構造化データは largestDescriptors()。OB 3.0・VC から引き継いだ配列
 * （@context、type、credentialSchema、credentialSubject.identifier、achievement.alignment）も ARRAY_MAX_ITEMS 件にし、
 * 発行機関の名前、名称、内容は TEXT_MAX_LENGTH 文字にする。criteria.narrative は構造化データから作る。
 */
export function largestBadge(): Record<string, any> {
  const n = ARRAY_MAX_ITEMS;
  const badge: Record<string, any> = structuredClone(exampleBadge);
  const descriptors = largestDescriptors();
  const achievement = badge.credentialSubject.achievement;
  badge["@context"] = [
    ...badge["@context"],
    ...items(n - badge["@context"].length, (i) => `https://example.org/contexts/${i}`),
  ];
  badge.type = [...badge.type, ...items(n - badge.type.length, (i) => `ExampleType${i}`)];
  badge.issuer.name = multilineTextOfLength("issuer", TEXT_MAX_LENGTH);
  badge.credentialSchema = [
    ...badge.credentialSchema,
    ...items(n - badge.credentialSchema.length, (i) => ({
      id: `https://example.org/schemas/${i}`,
      type: "1EdTechJsonSchemaValidator2019",
    })),
  ];
  badge.credentialSubject.identifier = items(n, (i) => ({
    type: "IdentityObject",
    identityHash: `hash${i}`,
    identityType: "emailAddress",
    hashed: true,
  }));
  achievement.name = multilineTextOfLength("name", TEXT_MAX_LENGTH);
  achievement.description = multilineTextOfLength("description", TEXT_MAX_LENGTH);
  achievement.alignment = [
    ...achievement.alignment,
    ...items(n - achievement.alignment.length, (i) => largestAlignment(`achievement${i}`)),
  ];
  achievement.microCredentialDescriptors = descriptors;
  achievement.criteria.narrative = toCriteriaNarrative(descriptors);
  return badge;
}
