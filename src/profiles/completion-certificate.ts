import { z } from "zod";
import { IsoDate, LocalizedText, Organization } from "../common.ts";
import { defineProfile, type ProfileMetadata } from "../profile.ts";

/**
 * 修了証明書。講座・プログラムを修了したことを示す。
 *
 * ⚠️ 項目は未確定。大学・企業研修の修了証によく載るものを入れている。
 *    実際に発行している修了証と突き合わせるか、外すかは未決（docs/open-questions.md）。
 *
 * 項目名の打ち間違いを見逃さないよう、決まりに無い項目は通さない（strictObject）。
 * 配信する JSON Schema の additionalProperties: false と同じ結果になる。
 */
export const CompletionCertificateMetadata = z.strictObject({
  /** 証明書番号（発行者内で一意） */
  certificateNumber: z.string().min(1),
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
  completedOn: IsoDate,
  /** 総学習時間 */
  totalHours: z.number().positive(),
  /** 修了要件（出席率、課題提出など） */
  completionRequirements: z.array(LocalizedText).min(1),
  /** 成績・評価（任意） */
  grade: z.string().min(1).optional(),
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
