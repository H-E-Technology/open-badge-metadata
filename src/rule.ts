/**
 * 格納ルール（docs/storage-rule.md）が使う URL と決まった値。
 */

/**
 * コンテキスト、JSON Schema、語彙の公開先。
 *
 * 公開先を切り替えるときは、ここだけを変える。コンテキストと JSON Schema の URL、語彙の IRI、
 * プロファイルの JSON Schema の $id、GitHub Pages で配信する site/ の並びは、この値から決まる
 * （docs/releasing.md）。
 *
 * ⚠️ 試すための URL（GitHub Pages の draft/ の下）。ここに置いたファイルは書き換えることがある。
 *    本番の URL は、発行したバッジに書き込まれると変えられない。本番の公開先は会社が新しく取る
 *    ドメインの下に置く（docs/open-questions.md）。公開先が draft/ の間は、版を公開できない。
 */
export const RULE_BASE_URL = "https://h-e-technology.github.io/open-badge-metadata/draft";

/**
 * ルールの版（v1、v2、…）。公開した版のファイルは published/ に固定し、書き換えない。
 * 公開した版のファイルが変わる変更（項目、語彙、言い回し、検証の決まり、照合用のデータ）は、次の版で出す（docs/releasing.md）
 */
export const RULE_VERSION = "v1";

/** バッジの @context に入れる、このルールの JSON-LD コンテキスト */
export const CONTEXT_URL = `${RULE_BASE_URL}/microcredential/${RULE_VERSION}/context.json`;

/** バッジの credentialSchema に入れる、このルールの JSON Schema */
export const CREDENTIAL_SCHEMA_URL = `${RULE_BASE_URL}/microcredential/${RULE_VERSION}/schema.json`;

/** このルールが足す項目名の IRI の先頭 */
export const VOCAB_URL = `${RULE_BASE_URL}/vocab#`;

/** W3C Verifiable Credentials 2.0 のコンテキスト。@context の 1 番目 */
export const VC_CONTEXT_URL = "https://www.w3.org/ns/credentials/v2";

/** Open Badges 3.0 のコンテキスト。@context の 2 番目 */
export const OB_CONTEXT_URL = "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json";

/**
 * @context の 2 番目に書ける、Open Badges 3.0 のコンテキストの URL。
 * OB 3.0 の仕様は 2 番目を context-3.0.3.json と定めている。ほかの版は受け付けない
 * （3.0.1 は VC 2.0 のコンテキストと組むと JSON-LD の処理で失敗し、3.0.0 と 3.0.4 は配信されていない）。
 * JSON Schema では enum に出す
 */
export const OB_CONTEXT_URLS: readonly string[] = [OB_CONTEXT_URL];

/**
 * Open Badges 3.0 の拡張用コンテキスト。credentialSchema の type
 * （1EdTechJsonSchemaValidator2019）を定義している。
 * これが @context に無いと、署名の前処理（JSON-LD としての処理）で失敗する。
 */
export const OB_EXTENSIONS_CONTEXT_URL = "https://purl.imsglobal.org/spec/ob/v3p0/extensions.json";

/** Open Badges 3.0 本体の JSON Schema。credentialSchema にこのルールのものと並べて入れる */
export const OB_CREDENTIAL_SCHEMA_URL =
  "https://purl.imsglobal.org/spec/ob/v3p0/schema/json/ob_v3p0_achievementcredential_schema.json";

/** credentialSchema の type。Open Badges 3.0 の仕様が定める値 */
export const SCHEMA_VALIDATOR_TYPE = "1EdTechJsonSchemaValidator2019";

/** ガイドライン 3.0 が achievementType に入れるよう求める値 */
export const ACHIEVEMENT_TYPE = "MicroCredential";

/**
 * マイクロクレデンシャルのフレームワーク 1.0 の URL。
 * ガイドライン 3.0 は、achievement.alignment にこのフレームワークを入れるよう求めている。
 * 同じ文書が 2 か所で公開されているので、どちらも受け付ける。
 */
export const FRAMEWORK_URLS = [
  "https://micro-credential-jwg.org/wp-content/uploads/2024/04/MC_frameworkver1.0.pdf",
  "https://micro-credentials.jp/wp-content/uploads/2024/04/MC_frameworkver1.0.pdf",
] as const;
