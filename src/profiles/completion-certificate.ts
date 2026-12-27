import { z } from "zod";
import {
  ARRAY_MAX_ITEMS,
  IsoDate,
  LocalizedText,
  maxItemsError,
  Organization,
  Quantity,
  TextValue,
} from "../common.ts";
import { defineProfile, type ProfileMetadata } from "../profile.ts";

/**
 * 修了証明書。講座・プログラムを修了したことを示す。
 *
 * ⚠️ 項目は未確定。大学・企業研修の修了証によく載るものを入れている。
 *    実際に発行している修了証と突き合わせるか、外すかは未決（docs/open-questions.md）。
 *
 * 項目名の打ち間違いを見逃さないよう、決まりに無い項目は通さない（strictObject）。
 * 配信する JSON Schema の additionalProperties: false と同じ結果になる。
 *
 * 文字列の項目はテキストの値（TextValue）、数値の項目は 0.25 の倍数・100000 以下（Quantity）にする
 * （docs/storage-rule.md の 4 章の決まりを、このプロファイルにもかける）。
 */
export const CompletionCertificateMetadata = z.strictObject({
  /** 証明書番号（発行者内で一意） */
  certificateNumber: TextValue,
  /** 講座・プログラムの名称 */
  programName: LocalizedText,
  /** 実施機関 */
  provider: Organization,
  /** 受講期間 */
  period: z
    .strictObject({
      startDate: IsoDate,
      endDate: IsoDate,
    })
    .refine((p) => p.startDate <= p.endDate, {
      message: "startDate は endDate 以前にしてください",
    })
    // 日付の前後は JSON Schema では書けないので、説明に残す
    .describe("受講期間。startDate は endDate 以前（JSON Schema では確かめない）"),
  /** 修了日 */
  completedOn: IsoDate.describe(
    "YYYY-MM-DD 形式の修了日。period.startDate 以降（JSON Schema では確かめない）",
  ),
  /** 総学習時間 */
  totalHours: Quantity.positive(),
  /** 修了要件（出席率、課題提出など） */
  completionRequirements: z.array(LocalizedText).min(1).max(ARRAY_MAX_ITEMS, maxItemsError(ARRAY_MAX_ITEMS)),
  /** 成績・評価（任意） */
  grade: TextValue.optional(),
})
  // 2 つの項目の日付の前後は JSON Schema では書けないので、completedOn の説明に残す
  .refine((c) => c.period.startDate <= c.completedOn, {
    message: "completedOn は period.startDate 以降にしてください",
    path: ["completedOn"],
  });

export const completionCertificateProfile = defineProfile({
  id: "completion-certificate",
  version: "0.1.0",
  title: "修了証明書",
  description: "講座・プログラムの修了を示す証明書のメタデータ",
  references: [],
  schema: CompletionCertificateMetadata,
});

export type CompletionCertificateMetadata = ProfileMetadata<
  typeof completionCertificateProfile
>;
