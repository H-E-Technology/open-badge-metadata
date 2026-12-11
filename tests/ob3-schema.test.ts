import { Ajv2019 } from "ajv/dist/2019.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import exampleBadge from "../examples/microcredential-badge.json" with { type: "json" };
import obCredentialSchema from "./vendor/ob_v3p0_achievementcredential_schema.json" with { type: "json" };
import {
  ALIGNMENT_TARGET_TYPES,
  OB_CREDENTIAL_SCHEMA_URL,
  narrativeTestVectors,
  toCredentialJsonSchema,
  type NarrativeTestVector,
} from "../src/index.ts";

/*
 * 記載例と照合用データで組んだバッジが、credentialSchema に並べる 2 つの JSON Schema
 * （OB 3.0 本体のものと、このルールのもの）を通ることを確かめる。
 * OB 3.0 本体の JSON Schema は tests/vendor/ に写したものを使い、ネットワークは使わない。
 * どちらの JSON Schema も、format（date-time、uri など）まで検証する。
 */

const ajv = new Ajv2019({ strict: false, allErrors: true });
addFormats.default(ajv);
const validateObSchema = ajv.compile(obCredentialSchema);
const validateRule = ajv.compile(toCredentialJsonSchema());

/** 記載例の構造化データと文章を、照合用データのものに差し替えたバッジ */
const badgeFrom = (vector: NarrativeTestVector): unknown => {
  const badge = structuredClone(exampleBadge) as { credentialSubject: { achievement: Record<string, unknown> } };
  badge.credentialSubject.achievement.microCredentialDescriptors = vector.descriptors;
  badge.credentialSubject.achievement.criteria = { narrative: vector.narrative };
  return badge;
};

describe("OB 3.0 本体の JSON Schema", () => {
  it("写しは credentialSchema に入れる URL のものである", () => {
    expect(obCredentialSchema.$id).toBe(OB_CREDENTIAL_SCHEMA_URL);
  });

  it("記載例のバッジを通す", () => {
    expect(validateObSchema(exampleBadge) ? [] : validateObSchema.errors).toEqual([]);
  });

  it.each(narrativeTestVectors.map((v) => [v.name, v] as const))(
    "照合用データ「%s」で組んだバッジを、OB 3.0 本体とこのルールの両方の JSON Schema で通す",
    (_, vector) => {
      const badge = badgeFrom(vector);
      expect(validateObSchema(badge) ? [] : validateObSchema.errors).toEqual([]);
      expect(validateRule(badge) ? [] : validateRule.errors).toEqual([]);
    },
  );

  describe("achievement.alignment の targetType", () => {
    const withTargetType = (targetType: string): unknown => {
      const badge = structuredClone(exampleBadge) as {
        credentialSubject: { achievement: { alignment: Record<string, unknown>[] } };
      };
      badge.credentialSubject.achievement.alignment[0]!.targetType = targetType;
      return badge;
    };

    // このルールが通す値は、どれも OB 3.0 本体の JSON Schema でも通る
    it.each([...ALIGNMENT_TARGET_TYPES, "ext:Level", "ext:skill.level-1_a"])(
      "%s を、OB 3.0 本体とこのルールの両方の JSON Schema で通す",
      (targetType) => {
        const badge = withTargetType(targetType);
        expect(validateObSchema(badge) ? [] : validateObSchema.errors).toEqual([]);
        expect(validateRule(badge) ? [] : validateRule.errors).toEqual([]);
      },
    );

    it.each(["foo", "Competency"])(
      "%s を、OB 3.0 本体とこのルールの両方の JSON Schema で落とす",
      (targetType) => {
        const badge = withTargetType(targetType);
        expect(validateObSchema(badge)).toBe(false);
        expect(validateRule(badge)).toBe(false);
      },
    );
  });

  it("OB 3.0 本体の必須項目が無いバッジを落とす", () => {
    const { issuer: _, ...rest } = exampleBadge;
    expect(validateObSchema(rest)).toBe(false);
  });
});
