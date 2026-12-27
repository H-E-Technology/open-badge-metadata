import { z } from "zod";
import {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  CountryCode,
  IsoDate,
  LocalizedText,
  maxItemsError,
  Organization,
  ParticipationMode,
  Quantity,
  TextValue,
} from "../common.ts";
import { defineProfile, type ProfileMetadata } from "../profile.ts";

/**
 * EU 理事会勧告（2022 年 6 月 16 日）付属書 I の必須 11 要素。
 * 番号はその並び順に合わせている。
 *
 * ⚠️ 国内フレームワーク 1.0 とは必須項目が違い、格納ルール案（docs/storage-rule.md）の
 *    形にもなっていない。残すか消すかは未決（docs/open-questions.md）。
 *
 * 項目名の打ち間違いを見逃さないよう、決まりに無い項目は通さない（strictObject）。
 * 配信する JSON Schema の additionalProperties: false と同じ結果になる。
 *
 * 文字列の項目はテキストの値（TextValue）、数値の項目は 0.25 の倍数・100000 以下（Quantity）にする
 * （docs/storage-rule.md の 4 章の決まりを、このプロファイルにもかける）。
 */
export const EuMicrocredentialMetadata = z.strictObject({
  /** 1. 学習者の識別情報 */
  learner: z.strictObject({
    name: TextValue.optional(),
    /** 学籍番号やメールのハッシュなど。OB3 の credentialSubject.identifier と合わせる */
    identifier: TextValue,
  }),
  /** 2. クレデンシャルの名称 */
  title: LocalizedText,
  /** 3. 発行者の国・地域 */
  issuerCountry: CountryCode,
  /** 4. 授与機関 */
  awardingBody: z.array(Organization).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  /** 5. 発行日 */
  issuedOn: IsoDate,
  /** 6. 学習成果 */
  learningOutcomes: z.array(LocalizedText).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  /** 7. 想定学習量（時間）。ECTS 単位があれば併記 */
  notionalWorkload: z.strictObject({
    hours: Quantity.positive(),
    ectsCredits: Quantity.positive().optional(),
  }),
  /** 8. 水準（EQF / 各国の資格枠組みなど）。該当しない場合は省略ではなく null を明示する */
  level: z
    .strictObject({
      framework: TextValue, // 例: "EQF"
      value: TextValue, // 例: "6"
    })
    .nullable(),
  /** 9. 評価の種類 */
  assessment: z.strictObject({
    types: z.array(AssessmentMethod).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
    description: LocalizedText.optional(),
  }),
  /** 10. 学習活動への参加形態 */
  participationForm: ParticipationMode,
  /** 11. 品質保証の種類 */
  qualityAssurance: z.strictObject({
    description: LocalizedText,
    /** 外部の認証・評価機関があれば */
    body: Organization.optional(),
  }),
});

export const euMicrocredentialProfile = defineProfile({
  id: "eu-microcredential",
  version: "0.1.0",
  title: "マイクロクレデンシャル（EU 理事会勧告）",
  description: "EU 理事会勧告（2022）の必須 11 項目に沿ったマイクロクレデンシャルのメタデータ",
  references: [
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32022H0627(02)",
  ],
  schema: EuMicrocredentialMetadata,
});

export type EuMicrocredentialMetadata = ProfileMetadata<typeof euMicrocredentialProfile>;
