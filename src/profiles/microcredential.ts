import { z } from "zod";
import {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  hasCaseInsensitiveDuplicate,
  HttpUrl,
  LanguageTag,
  LANGUAGES_MAX,
  LocalizedText,
  maxItemsError,
  ParticipationMode,
  Quantity,
  TextValue,
  withoutDuplicateItems,
} from "../common.ts";
import { PATTERN_END } from "../pattern.ts";
import { defineProfile, type ProfileMetadata } from "../profile.ts";

/**
 * マイクロクレデンシャル記述子（構造化データ）。
 *
 * 国内の「マイクロクレデンシャルのフレームワーク 1.0」の記述子のうち、
 * 「デジタル発行するためのガイドライン 3.0」が criteria.narrative に文章で入れる 11 個を、
 * 値として取り出せる形にしたもの。バッジの中では
 * credentialSubject.achievement.microCredentialDescriptors に入れる。
 *
 * 決まりは docs/storage-rule.md の 4 章に対応する。
 * 発行機関、発行日、学習者、名称、内容、発行国は OB 3.0 本体の項目に入るので、ここには持たない。
 */

/** 型を示す値。JSON-LD のコンテキストで、この中の項目名を定義する手がかりになる */
export const DESCRIPTORS_TYPE = "MicroCredentialDescriptors";

/**
 * type の配列。決まった値 1 つだけを書く（["Alignment"] など）。
 * ほかの値（"Other" など）は、JSON-LD のコンテキストに定義が無いと、署名の前処理
 * （JSON-LD としての処理）で失敗するか、処理系によっては相対 IRI として扱われ、
 * 発行した側の意図と違う型になる。そのため、ほかの値は並べられない。
 * ほかの配列と同じく、同じ値を重ねて書くこともできない（withoutDuplicateItems()）。
 * JSON Schema では items の const、minItems、uniqueItems で同じ決まりを確かめる。
 */
function typeOf<const T extends string>(value: T) {
  return withoutDuplicateItems(
    z
      .array(z.literal(value, { error: `type には ${value} だけを書いてください` }))
      .min(1, { error: `type に ${value} を書いてください` })
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  );
}

/*
 * refine で書いた決まりは z.toJSONSchema() の出力に入らない。
 * 配信する JSON Schema が validateMetadata() / validateBadge() と同じ結果になるよう、
 * refine のすぐ後に、同じ決まりを JSON Schema の書き方で .meta() に添える。
 */

/** OB 3.0 の AlignmentTargetType が定める値 */
export const ALIGNMENT_TARGET_TYPES = [
  "ceasn:Competency",
  "ceterms:Credential",
  "CFItem",
  "CFRubric",
  "CFRubricCriterion",
  "CFRubricCriterionLevel",
  "CTDL",
] as const;

/**
 * OB 3.0 の AlignmentTargetType の拡張の値（`ext:` で始まる値）。
 * OB 3.0 本体の JSON Schema の pattern（`(ext:)[a-z|A-Z|0-9|.|-|_]+`）は先頭に `^` が無く、
 * `ext:` を含む値なら何でも通す。このルールでは値全体を確かめ、`ext:` の後には
 * 英数字、`.`、`-`、`_` だけを書ける（本体の pattern の文字クラスの `|` は書き損じと読み、許さない）。
 * この形の値は、どれも OB 3.0 本体の pattern にも合う。
 */
export const ALIGNMENT_TARGET_TYPE_EXTENSION_PATTERN = new RegExp(
  `^ext:[A-Za-z0-9._-]+${PATTERN_END}`,
);

/**
 * OB 3.0 の AlignmentTargetType。決まった 7 つの値か、`ext:` で始まる拡張の値。
 * JSON Schema では anyOf（enum と pattern）で同じ決まりを確かめる。
 */
export const AlignmentTargetType = z
  .union(
    [
      z.enum(ALIGNMENT_TARGET_TYPES),
      z.string().regex(ALIGNMENT_TARGET_TYPE_EXTENSION_PATTERN),
    ],
    {
      error: `targetType には ${ALIGNMENT_TARGET_TYPES.join("、")} か、ext: で始まる値（ext: の後は英数字と . - _）を書いてください`,
    },
  )
  .describe(
    "OB 3.0 の AlignmentTargetType。決まった値か、ext: の後に英数字と . - _ を続けた拡張の値",
  );

/**
 * OB 3.0 の Alignment。OB 3.0 が定める 7 項目だけを通す（strictObject）。
 * OB 3.0 の JSON-LD コンテキストに定義の無い項目があると、署名の前処理（JSON-LD としての処理）で
 * 失敗するか、黙って捨てられて署名の対象から外れるため。
 * 学修成果の alignment と、バッジ本体の achievement.alignment の両方に使う。
 */
export const Alignment = z.strictObject({
  type: typeOf("Alignment"),
  targetName: TextValue,
  targetUrl: HttpUrl,
  targetCode: TextValue.optional(),
  targetDescription: TextValue.optional(),
  targetFramework: TextValue.optional(),
  targetType: AlignmentTargetType.optional(),
});

/** 同期型か非同期型か */
export const ParticipationTiming = z.enum(["synchronous", "asynchronous", "mixed"]);
export type ParticipationTiming = z.infer<typeof ParticipationTiming>;

/** 認定の種類。none は「単位もポイントも出ない」を表す */
export const RecognitionKind = z.enum(["credit", "continuingEducation", "other", "none"]);
export type RecognitionKind = z.infer<typeof RecognitionKind>;

/** 名前と、任意の URL */
const NamedReference = z.strictObject({
  name: LocalizedText,
  url: HttpUrl.optional(),
});

/** JSON Schema で「kind が none の認定」を表す */
const NONE_RECOGNITION = {
  type: "object",
  required: ["kind"],
  properties: { kind: { const: "none" } },
};

/**
 * 項目名の打ち間違いを見逃さないよう、決まりに無い項目は通さない（strictObject）。
 * 選択の配列は、値が無ければ項目ごと省く。空の配列は通さない。
 * どの配列も ARRAY_MAX_ITEMS 件まで（languages は LANGUAGES_MAX 件まで）。
 * どの配列も、同じ内容の要素を重ねて書けない（withoutDuplicateItems()。languages は大文字小文字も無視する）。
 * 配列の順は、JSON-LD では意味を持たない（コンテキストで順序の無い集合にしている。src/context.ts）。
 * 表示の順は、署名される criteria.narrative の文章が固定する。
 */
export const MicroCredentialDescriptors = z.strictObject({
  type: typeOf(DESCRIPTORS_TYPE),

  /** 学修成果（必須） */
  learningOutcomes: withoutDuplicateItems(
    z
      .array(
        z.strictObject({
          description: LocalizedText,
          /** スキル標準などへの対応 */
          alignment: Alignment.optional(),
        }),
      )
      .min(1)
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  ),

  /** 授業言語（選択）。同じ言語（大文字小文字を無視して比べる）を重ねない */
  languages: z
    .array(LanguageTag)
    .min(1)
    // 言語を並べる配列なので、テキストの言語の数と同じ上限にする
    .max(LANGUAGES_MAX, maxItemsError(LANGUAGES_MAX))
    .refine((tags) => !hasCaseInsensitiveDuplicate(tags), {
      message: "同じ言語を重ねて書かないでください（大文字小文字は区別しません）",
    })
    // JSON Schema では、書かれたとおりに同じ値の重複だけを落とす
    .meta({ uniqueItems: true })
    .describe(
      "授業言語。大文字小文字を無視して同じになる言語を重ねない（JSON Schema では、書かれたとおりに同じ値の重複だけを uniqueItems で確かめる）",
    )
    .optional(),

  /** 授業の方法（必須） */
  participation: z.strictObject({
    mode: ParticipationMode,
    timing: ParticipationTiming.optional(),
    description: LocalizedText.optional(),
  }),

  /** 学習量（必須）。フレームワーク 1.0 の条件で、総学習時間は 10 時間以上 */
  learnerEffort: z.strictObject({
    totalHours: Quantity.min(10),
    /** 授業時間 */
    contactHours: Quantity.nonnegative().optional(),
    description: LocalizedText.optional(),
  })
    // JSON Schema では確かめない（2 つの項目の値の比較は JSON Schema で書けない）
    .refine((e) => e.contactHours === undefined || e.contactHours <= e.totalHours, {
      message: "授業時間（contactHours）は総学習時間（totalHours）以下にしてください",
      path: ["contactHours"],
    })
    .describe("学習量。contactHours は totalHours 以下（JSON Schema では確かめない）"),

  /** 評価の方法（必須） */
  assessments: withoutDuplicateItems(
    z
      .array(
        z.strictObject({
          method: AssessmentMethod,
          description: LocalizedText.optional(),
        }),
      )
      .min(1)
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  ),

  /** 質保証（必須）。内部質保証は必ず書く。第三者による評価・認証があれば external に書く */
  qualityAssurance: z.strictObject({
    internal: NamedReference,
    external: withoutDuplicateItems(
      z.array(NamedReference).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
    ).optional(),
  }),

  /** レベル（選択） */
  levels: withoutDuplicateItems(
    z
      .array(
        z.strictObject({
          /** 枠組みの名前 */
          framework: TextValue,
          /** その枠組みでの値 */
          value: TextValue,
          url: HttpUrl.optional(),
        }),
      )
      .min(1)
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  ).optional(),

  /** 証明書（選択） */
  certification: LocalizedText.optional(),

  /** 単位／その他の認定（必須）。単位もポイントも出ない講座は kind: "none" を 1 件だけ入れる */
  recognitions: withoutDuplicateItems(
    z
      .array(
        z
          .strictObject({
            kind: RecognitionKind,
            /** 単位やポイントの制度名。v1 では自由記述。amount を書くときは必須 */
            scheme: TextValue.optional(),
            amount: Quantity.positive().optional(),
            description: LocalizedText.optional(),
          })
          // 制度名の無い数値は、文章で何の数か分からない（docs/storage-rule.md の 4 章）
          .refine((r) => r.amount === undefined || r.scheme !== undefined, {
            message: "amount を書くときは、制度名（scheme）も書いてください",
            path: ["scheme"],
          })
          // refine は JSON Schema に出ないので、同じ決まりを JSON Schema の書き方で足す
          .meta({ dependentRequired: { amount: ["scheme"] } }),
      )
      .min(1)
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS))
      .refine((items) => !items.some((r) => r.kind === "none") || items.length === 1, {
        message: 'kind が "none" のときは、ほかの認定と並べず 1 件だけにしてください',
      })
      .refine(
        (items) =>
          items.every((r) => r.kind !== "none" || (r.scheme === undefined && r.amount === undefined)),
        { message: 'kind が "none" のときは、scheme と amount を書かないでください' },
      )
      .meta({
        allOf: [
          { if: { contains: NONE_RECOGNITION }, then: { maxItems: 1 } },
          {
            not: {
              contains: {
                ...NONE_RECOGNITION,
                anyOf: [
                  { type: "object", required: ["scheme"] },
                  { type: "object", required: ["amount"] },
                ],
              },
            },
          },
        ],
      }),
  ),

  /** （受講）前提条件（選択） */
  prerequisites: withoutDuplicateItems(
    z
      .array(
        z.strictObject({
          description: LocalizedText,
          url: HttpUrl.optional(),
        }),
      )
      .min(1)
      .max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  ).optional(),

  /** 積み上げ可能性（選択）。積み上げ先を書く */
  stackableInto: withoutDuplicateItems(
    z.array(NamedReference).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  ).optional(),
});

export const microCredentialProfile = defineProfile({
  id: "microcredential",
  version: "0.1.0",
  title: "マイクロクレデンシャル記述子",
  description:
    "国内フレームワーク 1.0 の記述子のうち、ガイドライン 3.0 が文章で入れる 11 個を、値として取り出せる形にした構造化データ",
  references: [
    "https://micro-credentials.jp/wp-content/uploads/2024/04/MC_frameworkver1.0.pdf",
    "https://micro-credential-jwg.org/wp-content/uploads/2025/05/Guideline-for-issuing-micro-credentials-digitally-3.0-20250527.pdf",
  ],
  schema: MicroCredentialDescriptors,
});

export type MicroCredentialDescriptors = ProfileMetadata<typeof microCredentialProfile>;
