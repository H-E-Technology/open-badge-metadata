/*
 * パッケージを使う側のコード。tests/build/types.test.ts が、TypeScript の複数の版と
 * 2 つのモジュール解決（NodeNext、Bundler）で型を確かめる（skipLibCheck: false）。
 * パッケージ名での import は、package.json の exports を通して dist/ の型定義を読む。
 * pnpm typecheck の対象にはしない（dist/ が無いと読めないため。tsconfig.json の exclude）。
 */
import { z } from "zod";
import {
  LocalizedText,
  MicroCredentialDescriptors,
  microCredentialProfile,
  narrativeTestVectors,
  toCriteriaNarrative,
  validateBadge,
  validateMetadata,
  type ProfileMetadata,
  type ValidationResult,
} from "@h-e-technology/open-badge-metadata";
import schema from "@h-e-technology/open-badge-metadata/schemas/microcredential.json" with { type: "json" };

type Descriptors = z.infer<typeof MicroCredentialDescriptors>;
type SameDescriptors = ProfileMetadata<typeof microCredentialProfile>;

const vector = narrativeTestVectors[0];
if (vector === undefined) throw new Error("照合用データがありません");
const descriptors: Descriptors = vector.descriptors;
const same: SameDescriptors = descriptors;
const narrative: string = toCriteriaNarrative(same);

const result: ValidationResult<Descriptors> = validateMetadata(microCredentialProfile, descriptors);
if (result.success) {
  const hours: number = result.data.learnerEffort.totalHours;
  void hours;
}

const badge = validateBadge({});
if (!badge.success) {
  const count: number = badge.issues.length;
  void count;
}

// 使う側の zod のスキーマと組み合わせる
const Course = z.object({ title: LocalizedText, descriptors: MicroCredentialDescriptors.optional() });
const course: z.infer<typeof Course> = { title: { ja: "データサイエンス入門" } };

const schemaId: unknown = (schema as { $id?: unknown }).$id;

void narrative;
void course;
void schemaId;
