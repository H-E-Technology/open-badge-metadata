import {
  AssessmentMethod,
  narrativeTestVectors,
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
