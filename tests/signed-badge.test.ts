import { Ajv2019 } from "ajv/dist/2019.js";
import addFormats from "ajv-formats";
import jsonld from "jsonld";
import { describe, expect, it } from "vitest";
import { CONTEXT_URL, jsonLdContext, toCredentialJsonSchema, validateBadge } from "../src/index.ts";
import { minimalDescriptors, validDescriptors } from "./fixtures.ts";
import {
  generateTestKey,
  offlineDocumentLoader,
  productionShapedBadge,
  signDocument,
  statusEntry,
  statusListCredential,
  verifyDocument,
} from "./signing.ts";
import obCredentialSchema from "./vendor/ob_v3p0_achievementcredential_schema.json" with { type: "json" };

/*
 * 本番の発行と同じ形のバッジに記述子を入れ、使い捨ての鍵で署名して確かめる（docs/production-readiness.md）。
 * - credentialSubject に id が無く、identifier（ハッシュしたメール）だけを持つ
 * - credentialStatus（BitstringStatusListEntry）と有効期間（validUntil）を持つ
 * - 署名は eddsa-rdfc-2022。JSON-LD は safe mode で処理する
 * ネットワークは使わない。
 */

const ajv = new Ajv2019({ strict: false, allErrors: true });
addFormats.default(ajv);
const validateObSchema = ajv.compile(obCredentialSchema);
const validateRuleSchema = ajv.compile(toCredentialJsonSchema());

const key = generateTestKey();
const CREATED = "2026-04-01T00:00:00Z";
const STATUS_LIST = "https://badges.example.com/status/1";

const variants = [
  ["identifier だけ", productionShapedBadge({ descriptors: validDescriptors, issuerId: key.did, validFrom: CREATED })],
  [
    "identifier だけ・credentialStatus・有効期間あり",
    productionShapedBadge({
      descriptors: validDescriptors,
      issuerId: key.did,
      validFrom: CREATED,
      validUntil: "2032-03-31T14:59:59Z",
      credentialStatus: statusEntry(STATUS_LIST, 94567),
    }),
  ],
  [
    "必須の記述子だけ・発行者が https の URL",
    productionShapedBadge({
      descriptors: minimalDescriptors,
      issuerId: "https://badges.example.com/.well-known/badge-issuers/sample",
      validFrom: CREATED,
      credentialStatus: statusEntry(STATUS_LIST, 1),
    }),
  ],
] as const;

describe.each(variants)("本番と同じ形のバッジ（%s）", (_, badge) => {
  it("credentialSubject に id が無い", () => {
    expect(badge.credentialSubject).not.toHaveProperty("id");
  });

  it("validateBadge() を通る", () => {
    const result = validateBadge(badge);
    expect(result.success ? [] : result.issues).toEqual([]);
  });

  it("このルールの JSON Schema と OB 3.0 本体の JSON Schema を通る", () => {
    expect(validateRuleSchema(badge) ? [] : validateRuleSchema.errors).toEqual([]);
    expect(validateObSchema(badge) ? [] : validateObSchema.errors).toEqual([]);
  });

  it("署名して、署名を確かめられる。署名したバッジも validateBadge() と 2 つの JSON Schema を通る", async () => {
    const signed = await signDocument(badge, key, { created: CREATED });
    expect(await verifyDocument(signed, key.publicKey)).toBe(true);
    const result = validateBadge(signed);
    expect(result.success ? [] : result.issues).toEqual([]);
    expect(validateRuleSchema(signed) ? [] : validateRuleSchema.errors).toEqual([]);
    expect(validateObSchema(signed) ? [] : validateObSchema.errors).toEqual([]);
  });

  it("署名したバッジを、定義の無い項目なしで JSON-LD として展開できる", async () => {
    const signed = await signDocument(badge, key, { created: CREATED });
    await expect(
      jsonld.expand(signed, { documentLoader: offlineDocumentLoader(), safe: true }),
    ).resolves.toHaveLength(1);
  });
});

describe("署名は構造化データを含む", () => {
  const badge = variants[1][1];

  it("署名の後で構造化データの値を変えると、署名が通らない", async () => {
    const signed = await signDocument(badge, key, { created: CREATED });
    const tampered = structuredClone(signed) as typeof signed & {
      credentialSubject: { achievement: { microCredentialDescriptors: { learnerEffort: { totalHours: number } } } };
    };
    tampered.credentialSubject.achievement.microCredentialDescriptors.learnerEffort.totalHours += 1;
    expect(await verifyDocument(tampered, key.publicKey)).toBe(false);
  });

  it("署名の後で credentialStatus の番号を変えると、署名が通らない", async () => {
    const signed = await signDocument(badge, key, { created: CREATED });
    const tampered = { ...signed, credentialStatus: statusEntry(STATUS_LIST, 94568) };
    expect(await verifyDocument(tampered, key.publicKey)).toBe(false);
  });

  it("同じ URL のコンテキストの中身が変わると、署名したバッジは検証で通らなくなる", async () => {
    const signed = await signDocument(badge, key, { created: CREATED });
    // 項目の IRI を 1 つ変えた、同じ URL のコンテキスト
    const changed = JSON.parse(
      JSON.stringify(jsonLdContext).replace('/vocab#totalHours"', '/vocab#totalHoursV2"'),
    ) as unknown;
    expect(JSON.stringify(changed)).not.toBe(JSON.stringify(jsonLdContext));
    const loader = offlineDocumentLoader(new Map([[CONTEXT_URL, changed]]));
    expect(await verifyDocument(signed, key.publicKey, loader)).toBe(false);
  });
});

describe("失効を表すビット列の資格情報", () => {
  it("VC 2.0 のコンテキストだけで署名して、署名を確かめられる", async () => {
    const list = statusListCredential({ id: STATUS_LIST, issuer: key.did, validFrom: CREATED, revoked: [3] });
    const signed = await signDocument(list, key, { created: CREATED });
    expect(await verifyDocument(signed, key.publicKey)).toBe(true);
  });
});
