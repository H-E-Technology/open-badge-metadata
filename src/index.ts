export {
  defineProfile,
  profileSchemaUrl,
  toJsonSchema,
  validateMetadata,
  type ProfileDefinition,
  type ProfileMetadata,
  type ValidationResult,
} from "./profile.ts";
export {
  ARRAY_MAX_ITEMS,
  AssessmentMethod,
  CountryCode,
  HTTP_URL_PATTERN,
  HttpUrl,
  IsoDate,
  LANGUAGES_MAX,
  LANGUAGE_TAG_MAX_LENGTH,
  LanguageTag,
  LocalizedText,
  ORGANIZATION_ID_PATTERN,
  Organization,
  OrganizationId,
  ParticipationMode,
  QUANTITY_MAX,
  QUANTITY_STEP,
  TEXT_MAX_LENGTH,
  TEXT_VALUE_PATTERN,
  TextValue,
  URL_MAX_LENGTH,
} from "./common.ts";
export {
  ALIGNMENT_TARGET_TYPES,
  ALIGNMENT_TARGET_TYPE_EXTENSION_PATTERN,
  Alignment,
  AlignmentTargetType,
  DESCRIPTORS_TYPE,
  MicroCredentialDescriptors,
  ParticipationTiming,
  RecognitionKind,
  microCredentialProfile,
} from "./profiles/microcredential.ts";
export {
  NARRATIVE_HEADINGS,
  escapeMarkdown,
  formatNumber,
  renderText,
  toCriteriaNarrative,
} from "./narrative.ts";
export { MicroCredentialBadge, toCredentialJsonSchema, validateBadge } from "./badge.ts";
export { jsonLdContext } from "./context.ts";
export { narrativeTestVectors, type NarrativeTestVector } from "./vectors.ts";
export {
  ACHIEVEMENT_TYPE,
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  FRAMEWORK_URLS,
  OB_CONTEXT_URL,
  OB_CONTEXT_URLS,
  OB_CREDENTIAL_SCHEMA_URL,
  OB_EXTENSIONS_CONTEXT_URL,
  RULE_BASE_URL,
  RULE_VERSION,
  SCHEMA_VALIDATOR_TYPE,
  VC_CONTEXT_URL,
  VOCAB_URL,
} from "./rule.ts";
export { EuMicrocredentialMetadata, euMicrocredentialProfile } from "./profiles/eu-microcredential.ts";
export {
  CompletionCertificateMetadata,
  completionCertificateProfile,
} from "./profiles/completion-certificate.ts";

import { completionCertificateProfile } from "./profiles/completion-certificate.ts";
import { euMicrocredentialProfile } from "./profiles/eu-microcredential.ts";
import { microCredentialProfile } from "./profiles/microcredential.ts";

/** このパッケージが定めるプロファイルの一覧 */
export const profiles = [
  microCredentialProfile,
  euMicrocredentialProfile,
  completionCertificateProfile,
] as const;
