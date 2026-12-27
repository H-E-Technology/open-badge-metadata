import { z } from "zod";
import { toCriteriaNarrative } from "./narrative.ts";
import {
  ARRAY_MAX_ITEMS,
  MULTILINE_TEXT_PATTERN,
  TEXT_MAX_LENGTH,
  maxItemsError,
  stringWithMaxLength,
} from "./common.ts";
import { ISO_DATE_TIME_OFFSET_PATTERN } from "./pattern.ts";
import type { ValidationResult } from "./profile.ts";
import { Alignment, MicroCredentialDescriptors } from "./profiles/microcredential.ts";
import {
  ACHIEVEMENT_TYPE,
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  FRAMEWORK_URLS,
  OB_CONTEXT_URLS,
  OB_EXTENSIONS_CONTEXT_URL,
  SCHEMA_VALIDATOR_TYPE,
  VC_CONTEXT_URL,
} from "./rule.ts";

/**
 * 格納ルールに沿ったバッジ全体（OpenBadgeCredential）の検証。
 *
 * 確かめるのは、このルールとガイドライン 3.0 が求めることだけ。
 * ガイドライン 3.0 が必須とする OB 3.0 本体の項目は、値が入っていることまでを確かめる
 * （発行日は日時として読めること、名前と内容は何も見えない値でなく、制御文字と文字の向きの制御を含まないこと）。
 * 署名や、OB 3.0 本体の項目の細かい形（issuer.type など）は確かめない。
 * そちらは OB 3.0 本体の JSON Schema と検証ツールに任せる。
 * そのため、ここに無い項目はそのまま通す（looseObject）。
 */

/**
 * 発行機関の名前、名称、内容に使える文字列（複数行のテキスト。MULTILINE_TEXT_PATTERN）。
 * テキストの値（TextValue）と同じく、何も見えない値、改行とタブでない制御文字、値の後ろまで効く文字の向きの制御、
 * 対になっていないサロゲートを通さない。改行とタブは使える（内容は複数行になりうる）。値は書き換えずに判定する。
 * どれも、このルールを知らないウォレットでもバッジの名前・発行元として目立つ場所に表示されるので、
 * 構造化データのテキストと同じく、見えない名前や、文字の並びを入れ替えて見せる値を通さない。
 * 長さはテキストの値と同じく TEXT_MAX_LENGTH 文字まで（コードポイントで数える）。長すぎる値は正規表現に掛けずに断る。
 */
const MultilineText = stringWithMaxLength(TEXT_MAX_LENGTH, "テキストは")
  .regex(
    MULTILINE_TEXT_PATTERN,
    "改行とタブでない制御文字、文字の向きを変える制御、対になっていないサロゲートを含めず、空白や改行、見えない文字だけにしないでください",
  )
  .meta({ maxLength: TEXT_MAX_LENGTH })
  .describe(
    "改行とタブでない制御文字、値の後ろまで効く文字の向きの制御、対になっていないサロゲートを含まず、空白でも改行とタブでも見えない文字でもない文字を 1 つ以上含む文字列",
  );

/**
 * OB 3.0 本体の DateTimeZ（タイムゾーン付きの日時。例: 2025-04-01T00:00:00Z、2025-04-01T09:00:00+09:00）。
 * 秒まで書き、タイムゾーンは Z か ±hh:mm で書く。T と Z は大文字。
 * JSON Schema には format: date-time と、format を確かめない検証ツールのための pattern が出る。
 * pattern は、zod が出すもの（`\d` と `$` を使う）ではなく、どの正規表現でも同じに読める形にする（src/pattern.ts）。
 */
const DateTimeZ = z.iso
  .datetime({
    offset: true,
    error: "タイムゾーン付きの日時（例: 2025-04-01T00:00:00Z）で書いてください",
  })
  .meta({ pattern: ISO_DATE_TIME_OFFSET_PATTERN })
  .describe("タイムゾーン付きの日時（OB 3.0 の DateTimeZ）");

const CredentialSchemaEntry = z.looseObject({
  id: z.string().min(1),
  type: z.string().min(1),
});

/** バッジの中の構造化データの位置 */
const DESCRIPTORS_PATH = ["credentialSubject", "achievement", "microCredentialDescriptors"] as const;

export const MicroCredentialBadge = z
  .looseObject({
    "@context": z.array(z.unknown()).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
    type: z.array(z.string()).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
    /** 発行機関。ガイドライン 3.0 は、名前を実際の発行では必須としている */
    issuer: z.looseObject({
      id: z.string().min(1),
      name: MultilineText,
    }),
    /** 発行日 */
    validFrom: DateTimeZ,
    credentialSchema: z.union(
      [CredentialSchemaEntry, z.array(CredentialSchemaEntry).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS))],
      {
        error: (issue) =>
          Array.isArray(issue.input) && issue.input.length > ARRAY_MAX_ITEMS
            ? `credentialSchema の配列は ${ARRAY_MAX_ITEMS} 件以下にしてください`
            : `credentialSchema は、id と type を持つオブジェクトか、その配列で書いてください（このルールの JSON Schema ${CREDENTIAL_SCHEMA_URL} の type は ${SCHEMA_VALIDATOR_TYPE}）`,
      },
    ),
    credentialSubject: z
      .looseObject({
        id: z.string().min(1).optional(),
        identifier: z.array(z.unknown()).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)).optional(),
        achievement: z.looseObject({
          /** マイクロクレデンシャル名称 */
          name: MultilineText,
          /** 内容 */
          description: MultilineText,
          achievementType: z.literal(ACHIEVEMENT_TYPE),
          alignment: z.array(Alignment).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
          criteria: z.looseObject({
            narrative: z.string().min(1),
          }),
          microCredentialDescriptors: MicroCredentialDescriptors,
        }),
      })
      .refine((subject) => subject.id !== undefined || subject.identifier !== undefined, {
        message: "学習者を識別する情報として、id か identifier のどちらかを入れてください",
      }),
  })
  .superRefine((badge, ctx) => {
    // 1 番目と 2 番目は位置で確かめる。拡張用とこのルールのコンテキストは、3 番目以降のどこかにあればよい
    const contexts = badge["@context"];
    if (contexts[0] !== VC_CONTEXT_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["@context", 0],
        message: `@context の 1 番目は ${VC_CONTEXT_URL} にしてください`,
      });
    }
    if (typeof contexts[1] !== "string" || !OB_CONTEXT_URLS.includes(contexts[1])) {
      ctx.addIssue({
        code: "custom",
        path: ["@context", 1],
        message: `@context の 2 番目は Open Badges 3.0 のコンテキスト（${OB_CONTEXT_URLS.join("、")}）にしてください`,
      });
    }
    const rest = contexts.slice(2);
    if (!rest.includes(OB_EXTENSIONS_CONTEXT_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["@context"],
        message: `@context の 3 番目以降に、credentialSchema の type を定義する ${OB_EXTENSIONS_CONTEXT_URL} を入れてください`,
      });
    }
    if (!rest.includes(CONTEXT_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["@context"],
        message: `@context の 3 番目以降に、このルールのコンテキスト ${CONTEXT_URL} を入れてください`,
      });
    }

    if (
      !badge.type.includes("VerifiableCredential") ||
      !(badge.type.includes("OpenBadgeCredential") || badge.type.includes("AchievementCredential"))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "type に VerifiableCredential と、OpenBadgeCredential（または AchievementCredential）を入れてください",
      });
    }

    const schemas = Array.isArray(badge.credentialSchema)
      ? badge.credentialSchema
      : [badge.credentialSchema];
    if (!schemas.some((s) => s.id === CREDENTIAL_SCHEMA_URL && s.type === SCHEMA_VALIDATOR_TYPE)) {
      ctx.addIssue({
        code: "custom",
        path: ["credentialSchema"],
        message: `credentialSchema に、このルールの JSON Schema ${CREDENTIAL_SCHEMA_URL}（type は ${SCHEMA_VALIDATOR_TYPE}）を入れてください`,
      });
    }

    const achievement = badge.credentialSubject.achievement;
    const frameworkUrls: readonly string[] = FRAMEWORK_URLS;
    if (!achievement.alignment.some((a) => frameworkUrls.includes(a.targetUrl))) {
      ctx.addIssue({
        code: "custom",
        path: ["credentialSubject", "achievement", "alignment"],
        message: "alignment に、マイクロクレデンシャルのフレームワーク 1.0 の名前と URL を入れてください",
      });
    }

    // 構造化データの形が合っていないときは、そちらの指摘だけを出す。文章との照合はしない。
    // 構造化データを確かめた結果の指摘は、ここまでの指摘（ctx.issues）に入っているので、構造化データを 2 度確かめない
    const descriptorsHaveIssues = ctx.issues.some((issue) =>
      DESCRIPTORS_PATH.every((key, i) => issue.path?.[i] === key),
    );
    if (
      !descriptorsHaveIssues &&
      achievement.criteria.narrative !== toCriteriaNarrative(achievement.microCredentialDescriptors)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["credentialSubject", "achievement", "criteria", "narrative"],
        message:
          "criteria.narrative が、microCredentialDescriptors から作った文章と一致しません。toCriteriaNarrative() で作り直してください",
      });
    }
  });
export type MicroCredentialBadge = z.infer<typeof MicroCredentialBadge>;

/** バッジ全体が格納ルールに沿っているかを調べる */
export function validateBadge(input: unknown): ValidationResult<MicroCredentialBadge> {
  const result = MicroCredentialBadge.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: result.error.issues };
}

/** zod のスキーマから、$schema を除いた JSON Schema を作る（ほかの JSON Schema に埋め込む用） */
function embeddedJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { target: "draft-2020-12" });
  return rest;
}

/** JSON Schema で、空でない文字列 */
const NON_EMPTY_STRING = { type: "string", minLength: 1 } as const;

/** JSON Schema で、配列にこの値を含む */
const containsValue = (value: string) => ({ contains: { const: value } });

/**
 * バッジの credentialSchema に入れる JSON Schema（Draft 2019-09）。
 *
 * TypeScript 以外からも使えるよう、validateBadge() が確かめる決まりを JSON Schema で書く。
 * 同じ入力に validateBadge() と同じ結果を返す。ただし、次は JSON Schema では書けないので含まない。
 * - criteria.narrative が、構造化データから作った文章と一致すること
 * - URL の項目と組織の識別子が、WHATWG URL（URL.canParse()）で読めること（RFC 3986 の URI の形は pattern で確かめる）
 * - テキストのキーと languages の値を、大文字小文字を無視して比べた重複
 * - learnerEffort.contactHours が totalHours 以下であること
 */
export function toCredentialJsonSchema(): Record<string, unknown> {
  const credentialSchemaEntry = {
    type: "object",
    required: ["id", "type"],
    properties: { id: NON_EMPTY_STRING, type: NON_EMPTY_STRING },
  };
  const multilineText = embeddedJsonSchema(MultilineText);
  const ruleCredentialSchema = {
    type: "object",
    required: ["id", "type"],
    properties: { id: { const: CREDENTIAL_SCHEMA_URL }, type: { const: SCHEMA_VALIDATOR_TYPE } },
  };

  return {
    $schema: "https://json-schema.org/draft/2019-09/schema",
    $id: CREDENTIAL_SCHEMA_URL,
    title: "マイクロクレデンシャル記述子の格納ルール",
    description:
      "Open Badges 3.0 のバッジに、マイクロクレデンシャルの記述子を構造化して入れるときの形",
    type: "object",
    required: ["@context", "type", "issuer", "validFrom", "credentialSchema", "credentialSubject"],
    properties: {
      "@context": {
        type: "array",
        // 1 番目は VC 2.0、2 番目は OB 3.0 のコンテキスト（Draft 2019-09 の、配列で書く items）。
        // 拡張用とこのルールのコンテキストは、どちらも 1 番目と 2 番目の値にはなり得ないので、
        // contains で 3 番目以降のどこかにあることを確かめられる。2 つの順は問わない。
        // 3 番目以降も書けるので、tuple を閉じない（additionalItems: false を付けず、maxItems は配列の件数の上限にする）。
        // strict モードの Ajv は、閉じていない tuple に strictTuples の警告を出す（5 章）
        minItems: 2,
        maxItems: ARRAY_MAX_ITEMS,
        items: [
          { const: VC_CONTEXT_URL },
          { enum: [...OB_CONTEXT_URLS] },
        ],
        allOf: [containsValue(OB_EXTENSIONS_CONTEXT_URL), containsValue(CONTEXT_URL)],
      },
      type: {
        type: "array",
        maxItems: ARRAY_MAX_ITEMS,
        items: { type: "string" },
        allOf: [
          containsValue("VerifiableCredential"),
          {
            anyOf: [containsValue("OpenBadgeCredential"), containsValue("AchievementCredential")],
          },
        ],
      },
      issuer: {
        type: "object",
        required: ["id", "name"],
        properties: { id: NON_EMPTY_STRING, name: multilineText },
      },
      validFrom: embeddedJsonSchema(DateTimeZ),
      credentialSchema: {
        anyOf: [
          { allOf: [credentialSchemaEntry, ruleCredentialSchema] },
          {
            type: "array",
            maxItems: ARRAY_MAX_ITEMS,
            items: credentialSchemaEntry,
            contains: ruleCredentialSchema,
          },
        ],
      },
      credentialSubject: {
        type: "object",
        required: ["achievement"],
        // 学習者を識別する情報として、id か identifier のどちらか
        anyOf: [{ required: ["id"] }, { required: ["identifier"] }],
        properties: {
          id: NON_EMPTY_STRING,
          identifier: { type: "array", minItems: 1, maxItems: ARRAY_MAX_ITEMS },
          achievement: {
            type: "object",
            required: [
              "name",
              "description",
              "achievementType",
              "alignment",
              "criteria",
              "microCredentialDescriptors",
            ],
            properties: {
              name: multilineText,
              description: multilineText,
              achievementType: { const: ACHIEVEMENT_TYPE },
              alignment: {
                type: "array",
                minItems: 1,
                maxItems: ARRAY_MAX_ITEMS,
                items: embeddedJsonSchema(Alignment),
                // フレームワーク 1.0 を入れる
                contains: {
                  type: "object",
                  required: ["targetUrl"],
                  properties: { targetUrl: { enum: [...FRAMEWORK_URLS] } },
                },
              },
              criteria: {
                type: "object",
                required: ["narrative"],
                properties: { narrative: NON_EMPTY_STRING },
              },
              microCredentialDescriptors: embeddedJsonSchema(MicroCredentialDescriptors),
            },
          },
        },
      },
    },
  };
}
