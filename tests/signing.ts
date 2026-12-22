import { contexts as vcContexts } from "@digitalbazaar/credentials-context";
import { contexts as obContexts } from "@digitalcredentials/open-badges-context";
import jsonld from "jsonld";
import { createHash, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
import { gzipSync } from "node:zlib";
import {
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  FRAMEWORK_URLS,
  OB_CONTEXT_URL,
  OB_CREDENTIAL_SCHEMA_URL,
  OB_EXTENSIONS_CONTEXT_URL,
  SCHEMA_VALIDATOR_TYPE,
  VC_CONTEXT_URL,
  jsonLdContext,
  toCriteriaNarrative,
  type MicroCredentialDescriptors,
} from "../src/index.ts";
import obContext from "./vendor/context-3.0.3.json" with { type: "json" };

/*
 * 署名付きのバッジを作って確かめるための道具（テストと scripts/sign-test-badge.ts が使う）。
 *
 * - 署名は Data Integrity の eddsa-rdfc-2022（https://www.w3.org/TR/vc-di-eddsa/）。
 *   JSON-LD は safe mode で処理する（コンテキストに定義の無い項目があると失敗する）
 * - 鍵は、その場で作って捨てる Ed25519 の鍵。発行者は did:key で表す
 * - コンテキストはネットワークから取らず、手元の写しを使う
 */

type Json = Record<string, unknown>;

/** 手元の写しだけを返す、JSON-LD の documentLoader */
export function offlineDocumentLoader(
  overrides: ReadonlyMap<string, unknown> = new Map(),
): (url: string) => Promise<{ contextUrl: null; documentUrl: string; document: unknown }> {
  const documents = new Map<string, unknown>([
    ...vcContexts,
    ...obContexts,
    [OB_CONTEXT_URL, obContext],
    [CONTEXT_URL, jsonLdContext],
    ...overrides,
  ]);
  return async (url) => {
    if (!documents.has(url)) throw new Error(`手元に無いコンテキスト: ${url}`);
    return { contextUrl: null, documentUrl: url, document: documents.get(url) };
  };
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let out = "";
  while (value > 0n) {
    out = BASE58_ALPHABET[Number(value % 58n)] + out;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    out = `1${out}`;
  }
  return out;
}

function decodeBase58(text: string): Uint8Array {
  let value = 0n;
  for (const ch of text) {
    const digit = BASE58_ALPHABET.indexOf(ch);
    if (digit < 0) throw new Error(`base58 でない文字: ${ch}`);
    value = value * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  while (value > 0n) {
    bytes.unshift(Number(value % 256n));
    value /= 256n;
  }
  for (const ch of text) {
    if (ch !== "1") break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

/** その場で作った Ed25519 の鍵と、それを表す did:key */
export interface TestKey {
  readonly privateKey: KeyObject;
  readonly publicKey: KeyObject;
  /** did:key:z6Mk... */
  readonly did: string;
  /** proof.verificationMethod に入れる値（did:key:z6Mk...#z6Mk...） */
  readonly verificationMethod: string;
}

/** 使い捨ての Ed25519 の鍵を作る */
export function generateTestKey(): TestKey {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x ?? "", "base64url");
  // Multikey: ed25519-pub のマルチコーデック（0xed 0x01）＋ 公開鍵 32 バイトを base58btc（先頭 z）で
  const multibase = `z${encodeBase58(Uint8Array.from([0xed, 0x01, ...raw]))}`;
  const did = `did:key:${multibase}`;
  return { privateKey, publicKey, did, verificationMethod: `${did}#${multibase}` };
}

type DocumentLoader = ReturnType<typeof offlineDocumentLoader>;

const canonize = (document: unknown, documentLoader: DocumentLoader): Promise<string> =>
  jsonld.canonize(document, {
    algorithm: "RDFC-1.0",
    format: "application/n-quads",
    documentLoader,
    safe: true,
  });

const sha256 = (text: string): Buffer => createHash("sha256").update(text, "utf8").digest();

async function hashData(document: Json, proofConfig: Json, documentLoader: DocumentLoader): Promise<Buffer> {
  return Buffer.concat([
    sha256(await canonize(proofConfig, documentLoader)),
    sha256(await canonize(document, documentLoader)),
  ]);
}

/** eddsa-rdfc-2022 で署名し、proof を付けた文書を返す */
export async function signDocument(
  document: Json,
  key: TestKey,
  options: { created: string; documentLoader?: DocumentLoader },
): Promise<Json> {
  const documentLoader = options.documentLoader ?? offlineDocumentLoader();
  const proofConfig = {
    "@context": document["@context"],
    type: "DataIntegrityProof",
    cryptosuite: "eddsa-rdfc-2022",
    created: options.created,
    verificationMethod: key.verificationMethod,
    proofPurpose: "assertionMethod",
  };
  const signature = sign(null, await hashData(document, proofConfig, documentLoader), key.privateKey);
  const { "@context": _, ...proof } = proofConfig;
  return { ...document, proof: { ...proof, proofValue: `z${encodeBase58(signature)}` } };
}

/** eddsa-rdfc-2022 の proof を確かめる */
export async function verifyDocument(
  signed: Json,
  publicKey: KeyObject,
  documentLoader: DocumentLoader = offlineDocumentLoader(),
): Promise<boolean> {
  const { proof, ...document } = signed;
  const { proofValue, ...proofOptions } = proof as Json;
  if (typeof proofValue !== "string" || !proofValue.startsWith("z")) return false;
  const proofConfig = { "@context": document["@context"], ...proofOptions };
  const data = await hashData(document, proofConfig, documentLoader);
  return verify(null, data, publicKey, decodeBase58(proofValue.slice(1)));
}

/** 受取人のメールのハッシュ（OB 3.0 の IdentityObject。sha256$ + hex(SHA-256(メール + ソルト))） */
export function hashEmail(email: string, salt: string): string {
  return `sha256$${createHash("sha256").update(`${email}${salt}`, "utf8").digest("hex")}`;
}

/** Bitstring Status List で、失効の状態を持つ項目（VC 2.0 のコンテキストで定義されている） */
export function statusEntry(statusListCredential: string, index: number): Json {
  return {
    id: `${statusListCredential}#${index}`,
    type: "BitstringStatusListEntry",
    statusPurpose: "revocation",
    statusListIndex: String(index),
    statusListCredential,
  };
}

/**
 * 失効を表すビット列の資格情報（未署名）。revoked の番号のビットを 1 にする。
 * ビット列は 131072 ビット（16KB。仕様の最小の長さ）を gzip し、base64url の multibase（先頭 u）にする。
 */
export function statusListCredential(options: {
  id: string;
  issuer: string;
  validFrom: string;
  revoked?: readonly number[];
}): Json {
  const bits = new Uint8Array(131072 / 8);
  for (const index of options.revoked ?? []) {
    // 左端（最上位のビット）が 0 番
    bits[Math.floor(index / 8)]! |= 0x80 >> index % 8;
  }
  return {
    "@context": [VC_CONTEXT_URL],
    id: options.id,
    type: ["VerifiableCredential", "BitstringStatusListCredential"],
    issuer: options.issuer,
    validFrom: options.validFrom,
    credentialSubject: {
      id: `${options.id}#list`,
      type: "BitstringStatusList",
      statusPurpose: "revocation",
      encodedList: `u${gzipSync(bits).toString("base64url")}`,
    },
  };
}

/**
 * 本番の発行と同じ形の、記述子入りのバッジ（未署名）。架空の大学と受取人。
 * - credentialSubject に id は無く、identifier（ハッシュしたメール）だけを持つ
 * - achievement.id は urn:uuid、画像は URL で持つ
 */
export function productionShapedBadge(options: {
  descriptors: MicroCredentialDescriptors;
  issuerId: string;
  validFrom: string;
  validUntil?: string;
  credentialStatus?: Json;
}): Json {
  const salt = "3q2-7wEAAAAAAAAAAAAAAA";
  return {
    "@context": [VC_CONTEXT_URL, OB_CONTEXT_URL, OB_EXTENSIONS_CONTEXT_URL, CONTEXT_URL],
    id: "https://badges.example.com/badges/Xy7Qm2fJcR4sV9tW1aB3dE",
    type: ["VerifiableCredential", "OpenBadgeCredential"],
    issuer: {
      id: options.issuerId,
      type: ["Profile"],
      name: "サンプル大学 / Sample University",
      url: "https://university.example.com",
      image: { id: "https://badges.example.com/issuers/sample/image", type: "Image" },
    },
    validFrom: options.validFrom,
    ...(options.validUntil === undefined ? {} : { validUntil: options.validUntil }),
    name: "データサイエンス入門 / Introduction to Data Science",
    credentialSchema: [
      { id: OB_CREDENTIAL_SCHEMA_URL, type: SCHEMA_VALIDATOR_TYPE },
      { id: CREDENTIAL_SCHEMA_URL, type: SCHEMA_VALIDATOR_TYPE },
    ],
    credentialSubject: {
      type: ["AchievementSubject"],
      identifier: [
        {
          type: "IdentityObject",
          identityType: "emailAddress",
          hashed: true,
          identityHash: hashEmail("learner@example.com", salt),
          salt,
        },
      ],
      achievement: {
        id: "urn:uuid:0b5c3a52-4f9e-4a8e-9a43-6a1d2b7c9e10",
        type: ["Achievement"],
        name: "データサイエンス入門 / Introduction to Data Science",
        description: "データ分析の基礎を学ぶ講座",
        image: { id: "https://badges.example.com/badge-classes/sample/image", type: "Image" },
        achievementType: "MicroCredential",
        alignment: [
          {
            type: ["Alignment"],
            targetName: "Micro-credential Framework v1.0",
            targetUrl: FRAMEWORK_URLS[0],
          },
        ],
        criteria: { narrative: toCriteriaNarrative(options.descriptors) },
        microCredentialDescriptors: options.descriptors,
      },
    },
    ...(options.credentialStatus === undefined ? {} : { credentialStatus: options.credentialStatus }),
  };
}
