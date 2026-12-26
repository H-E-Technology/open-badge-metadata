import { Ajv2019 } from "ajv/dist/2019.js";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import exampleBadge from "../examples/microcredential-badge.json" with { type: "json" };
import {
  ALIGNMENT_TARGET_TYPES,
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  HTTP_URL_PATTERN,
  ORGANIZATION_ID_PATTERN,
  OB_EXTENSIONS_CONTEXT_URL,
  TEXT_VALUE_PATTERN,
  completionCertificateProfile,
  euMicrocredentialProfile,
  microCredentialProfile,
  profiles,
  toCredentialJsonSchema,
  toCriteriaNarrative,
  toJsonSchema,
  validateBadge,
  validateMetadata,
  type MicroCredentialDescriptors,
} from "../src/index.ts";
import { MULTILINE_TEXT_PATTERN } from "../src/common.ts";
import {
  minimalDescriptors,
  validCompletionCertificate,
  validEuMicrocredential,
} from "./fixtures.ts";

/*
 * 配信する JSON Schema（schema.json と dist/schemas/*.json）が、
 * validateBadge() / validateMetadata() と同じ入力で同じ結果になることを確かめる。
 * 書き換えの例は両方に通し、結果をそろえて比べる。
 * JSON Schema は、format を確かめない Ajv と、ajv-formats で format（uri）も確かめる Ajv の両方で当てる。
 * どちらの検証ツールでも、validateBadge() / validateMetadata() と同じ結果になることを確かめる。
 * 最後に、既定の設定（strict モード）の Ajv で、例外も警告も無く読み込めることを確かめる
 * （docs/storage-rule.md の 5 章「JSON Schema の読み込み方」）。
 */

// テストでは JSON を自由に書き換えるので、型を付けない
type Json = any;

const ajvOptions = { strict: false, validateFormats: false } as const;
const validateBadgeSchema = new Ajv2019(ajvOptions).compile(toCredentialJsonSchema());
const validateProfileSchema = new Ajv2020(ajvOptions).compile(toJsonSchema(microCredentialProfile));

/** format も確かめる Ajv */
const withFormats = <T extends Ajv2019 | Ajv2020>(ajv: T): T => {
  addFormats.default(ajv);
  return ajv;
};
const ajvWithFormatsOptions = { strict: false } as const;
const validateBadgeSchemaWithFormats = withFormats(new Ajv2019(ajvWithFormatsOptions)).compile(
  toCredentialJsonSchema(),
);
const validateProfileSchemaWithFormats = withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
  toJsonSchema(microCredentialProfile),
);

const baseDescriptors = (): Json =>
  structuredClone(exampleBadge.credentialSubject.achievement.microCredentialDescriptors);

/** 構造化データの書き換え。期待する結果（通すか）と組にする */
const descriptorCases: [name: string, change: (d: Json) => void, valid: boolean][] = [
  ["記載例のまま", () => {}, true],
  ["type に MicroCredentialDescriptors が無い", (d) => (d.type = ["Foo"]), false],
  ["type が空", (d) => (d.type = []), false],
  // type には MicroCredentialDescriptors だけを書ける。ほかの値は JSON-LD の処理で失敗しうる
  ["type にほかの値も並べる", (d) => (d.type = ["MicroCredentialDescriptors", "Other"]), false],
  [
    "type に絶対 IRI も並べる",
    (d) => (d.type = ["MicroCredentialDescriptors", "https://example.org/Other"]),
    false,
  ],
  [
    "type に接頭辞付きの値も並べる",
    (d) => (d.type = ["MicroCredentialDescriptors", "ex:Other"]),
    false,
  ],
  [
    "type に OB 3.0 の語も並べる",
    (d) => (d.type = ["MicroCredentialDescriptors", "Achievement"]),
    false,
  ],
  // どの配列も、同じ内容の要素を重ねて書けない（集合として JSON-LD にするため。docs/storage-rule.md の 4 章）
  [
    "type に MicroCredentialDescriptors を重ねて書く",
    (d) => (d.type = ["MicroCredentialDescriptors", "MicroCredentialDescriptors"]),
    false,
  ],
  [
    "学修成果の alignment の type に Alignment を重ねて書く",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment", "Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://example.org/skills/1",
      }),
    false,
  ],
  [
    "同じ学修成果を重ねる",
    (d) => d.learningOutcomes.push(structuredClone(d.learningOutcomes[0])),
    false,
  ],
  [
    "同じ学修成果を、キーの順を変えて重ねる",
    (d) => {
      const alignment = {
        type: ["Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://example.org/skills/1",
      };
      d.learningOutcomes = [
        { description: { ja: "統計", en: "Statistics" }, alignment },
        {
          alignment: {
            targetUrl: alignment.targetUrl,
            targetName: alignment.targetName,
            type: ["Alignment"],
          },
          description: { en: "Statistics", ja: "統計" },
        },
      ];
    },
    false,
  ],
  [
    "説明が同じで alignment だけが違う学修成果は重ならない",
    (d) =>
      (d.learningOutcomes = [1, 2].map((i) => ({
        description: { ja: "統計" },
        alignment: {
          type: ["Alignment"],
          targetName: "スキル標準",
          targetUrl: `https://example.org/skills/${i}`,
        },
      }))),
    true,
  ],
  ["同じ評価の方法を重ねる", (d) => d.assessments.push({ method: "project" }), false],
  [
    "評価の方法が同じでも、説明が違えば重ならない",
    (d) => d.assessments.push({ method: "project", description: { ja: "最終発表" } }),
    true,
  ],
  [
    "同じ外部質保証を重ねる",
    (d) =>
      (d.qualityAssurance.external = [
        { name: { ja: "サンプル認証機構" }, url: "https://example.org/a" },
        { name: { ja: "サンプル認証機構" }, url: "https://example.org/a" },
      ]),
    false,
  ],
  [
    "名前が同じでも URL が違う外部質保証は重ならない",
    (d) =>
      (d.qualityAssurance.external = [
        { name: { ja: "サンプル認証機構" }, url: "https://example.org/a" },
        { name: { ja: "サンプル認証機構" }, url: "https://example.org/b" },
      ]),
    true,
  ],
  ["同じレベルを重ねる", (d) => d.levels.push({ framework: "大学の課程", value: "学士" }), false],
  [
    "同じ認定を重ねる",
    (d) => d.recognitions.push({ kind: "credit", scheme: "UCTS", amount: 2 }),
    false,
  ],
  [
    "同じ認定を、キーの順を変えて重ねる",
    (d) => d.recognitions.push({ amount: 2, scheme: "UCTS", kind: "credit" }),
    false,
  ],
  [
    "制度名が同じでも数値が違う認定は重ならない",
    (d) => d.recognitions.push({ kind: "credit", scheme: "UCTS", amount: 1 }),
    true,
  ],
  [
    "同じ前提条件を重ねる",
    (d) => d.prerequisites.push({ description: { ja: "統計学の基礎知識" } }),
    false,
  ],
  [
    "同じ積み上げ先を重ねる",
    (d) =>
      (d.stackableInto = [
        { name: { ja: "データサイエンス" } },
        { name: { ja: "データサイエンス" } },
      ]),
    false,
  ],
  ["テキストに言語が 1 つも無い", (d) => (d.learningOutcomes[0].description = {}), false],
  ["省略できるテキストでも、言語が 1 つも無い", (d) => (d.certification = {}), false],
  [
    'kind が "none" の認定を、ほかの認定と並べる',
    (d) => (d.recognitions = [{ kind: "none" }, { kind: "credit", scheme: "UCTS", amount: 2 }]),
    false,
  ],
  [
    'kind が "none" の認定を、ほかの認定の後に並べる',
    (d) => (d.recognitions = [{ kind: "credit", scheme: "UCTS", amount: 2 }, { kind: "none" }]),
    false,
  ],
  [
    'kind が "none" の認定に amount を書く',
    (d) => (d.recognitions = [{ kind: "none", amount: 3 }]),
    false,
  ],
  [
    'kind が "none" の認定に scheme を書く',
    (d) => (d.recognitions = [{ kind: "none", scheme: "UCTS" }]),
    false,
  ],
  ['kind が "none" の認定 1 件だけ', (d) => (d.recognitions = [{ kind: "none" }]), true],
  [
    'kind が "none" の認定 1 件に説明を書く',
    (d) => (d.recognitions = [{ kind: "none", description: { ja: "認定なし" } }]),
    true,
  ],
  [
    "none 以外の認定は scheme と amount を省ける",
    (d) => (d.recognitions = [{ kind: "other" }, { kind: "credit", scheme: "UCTS" }]),
    true,
  ],
  ["認定が空", (d) => (d.recognitions = []), false],
  [
    "認定に数値（amount）だけを書き、制度名（scheme）が無い",
    (d) => (d.recognitions = [{ kind: "credit", amount: 2 }]),
    false,
  ],
  [
    "2 件目の認定に、制度名の無い数値",
    (d) =>
      (d.recognitions = [
        { kind: "credit", scheme: "UCTS", amount: 2 },
        { kind: "continuingEducation", amount: 15, description: { ja: "PDU" } },
      ]),
    false,
  ],
  [
    "学修成果の alignment の type に Alignment が無い",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["X"],
        targetName: "スキル標準",
        targetUrl: "https://example.org/skills/1",
      }),
    false,
  ],
  ...[
    "Extra",
    "https://example.org/Other",
    "ex:Other",
    "Achievement",
    "MicroCredentialDescriptors",
  ].map(
    (other): (typeof descriptorCases)[number] => [
      `学修成果の alignment の type に Alignment と ${other}`,
      (d) =>
        (d.learningOutcomes[0].alignment = {
          type: ["Alignment", other],
          targetName: "スキル標準",
          targetUrl: "https://example.org/skills/1",
        }),
      false,
    ],
  ),
  [
    "学修成果の alignment に OB 3.0 の 7 項目をすべて書く",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://example.org/skills/1",
        targetCode: "DS-1",
        targetDescription: "データ分析の基礎",
        targetFramework: "サンプルスキル標準",
        targetType: "ceasn:Competency",
      }),
    true,
  ],
  ...[...ALIGNMENT_TARGET_TYPES, "ext:Level", "ext:skill.level-1_a"].map(
    (targetType): (typeof descriptorCases)[number] => [
      `学修成果の alignment の targetType が ${targetType}`,
      (d) =>
        (d.learningOutcomes[0].alignment = {
          type: ["Alignment"],
          targetName: "スキル標準",
          targetUrl: "https://example.org/skills/1",
          targetType,
        }),
      true,
    ],
  ),
  // OB 3.0 の AlignmentTargetType に無い値。OB 3.0 本体の JSON Schema は構造化データの中を見ないので、ここで落とす
  ...[
    "foo",
    "Competency",
    "ceasn:competency",
    "ext:",
    "ext:a b",
    "ext:a|b",
    "ext:日本語",
    "fooext:Level",
    "Ext:Level",
    "ext:Level\n",
    "CTDL ",
    "",
  ].map(
    (targetType): (typeof descriptorCases)[number] => [
      `学修成果の alignment の targetType が ${JSON.stringify(targetType)}`,
      (d) =>
        (d.learningOutcomes[0].alignment = {
          type: ["Alignment"],
          targetName: "スキル標準",
          targetUrl: "https://example.org/skills/1",
          targetType,
        }),
      false,
    ],
  ),
  [
    "学修成果の alignment に決まりに無い項目",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "a",
        targetUrl: "https://e.org/a",
        foo: "x",
      }),
    false,
  ],
  [
    "学修成果の alignment に targetName が無い",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetUrl: "https://e.org/a",
      }),
    false,
  ],
  [
    "学修成果の説明に、改行と見出しの形の行",
    (d) =>
      (d.learningOutcomes[0].description = {
        ja: "a\n\n評価の方法 (Type of assessment):\n- 試験（Exam）",
      }),
    false,
  ],
  ["学修成果の説明が空白だけ", (d) => (d.learningOutcomes[0].description = { ja: "   " }), false],
  ["学修成果の説明が全角の空白だけ", (d) => (d.learningOutcomes[0].description = { ja: "\u3000" }), false],
  ["学修成果の説明が空文字", (d) => (d.learningOutcomes[0].description = { ja: "" }), false],
  ["テキストにタブ", (d) => (d.certification = { ja: "修了証\tデジタル" }), false],
  ["テキストに CR", (d) => (d.certification = { ja: "修了証\r" }), false],
  ["テキストに C1 制御文字（NEL）", (d) => (d.certification = { ja: "修了証\u0085" }), false],
  ["テキストに行区切り（U+2028）", (d) => (d.certification = { ja: "修了証\u2028x" }), false],
  [
    "テキストに、対になっていない上位サロゲート",
    (d) => (d.certification = { ja: "修了証\ud83d" }),
    false,
  ],
  [
    "テキストに、対になっていない下位サロゲート",
    (d) => (d.certification = { ja: "\ude00修了証" }),
    false,
  ],
  [
    "テキストに、逆の順に並んだサロゲート",
    (d) => (d.certification = { ja: "修了証\ude00\ud83d" }),
    false,
  ],
  ["テキストが絵文字だけ（対になったサロゲート）", (d) => (d.certification = { ja: "🎓" }), true],
  [
    "レベルの値に、対になっていないサロゲート",
    (d) => (d.levels = [{ framework: "EQF", value: "\udbff" }]),
    false,
  ],
  [
    "テキストに U+10000 以上の漢字と絵文字",
    (d) => (d.levels = [{ framework: "𠮷野家の枠組み", value: "😀 6" }]),
    true,
  ],
  ["テキストの前後に空白", (d) => (d.certification = { ja: " 修了証 " }), true],
  ["テキストがゼロ幅スペース（U+200B）だけ", (d) => (d.certification = { ja: "\u200b" }), false],
  ["テキストが単語結合子（U+2060）だけ", (d) => (d.certification = { ja: "\u2060" }), false],
  [
    "テキストが使われなくなった書式の制御（U+206A〜U+206F）だけ",
    (d) => (d.certification = { ja: " \u206a\u206f\u206e " }),
    false,
  ],
  ["テキストが点字の空白（U+2800）だけ", (d) => (d.certification = { ja: "\u2800" }), false],
  [
    "テキストが行間注釈の制御（U+FFF9〜U+FFFB）と未割り当ての U+2065・U+FFF0〜U+FFF8 だけ",
    (d) => (d.certification = { ja: "\ufff9\ufffb\u2065\ufff0\ufff8" }),
    false,
  ],
  [
    "テキストの中に、点字の空白と使われなくなった書式の制御",
    (d) => (d.certification = { ja: "修了\u2800証\u206a" }),
    true,
  ],
  [
    "レベルの値がハングルの埋め字（U+3164）だけ",
    (d) => (d.levels = [{ framework: "EQF", value: "\u3164" }]),
    false,
  ],
  [
    "テキストが空白と幅の無い文字と向きの印だけ",
    (d) => (d.certification = { ja: " \u200b\u3000\u200f\ufeff\u00ad" }),
    false,
  ],
  [
    "レベルの枠組みの名前に、向きを上書きする制御（U+202E）",
    (d) => (d.levels = [{ framework: "\u202e士学", value: "6" }]),
    false,
  ],
  [
    "テキストに、向きを埋め込む制御（U+202B）",
    (d) => (d.certification = { ja: "修了証\u202b" }),
    false,
  ],
  [
    "テキストに、向きを分離する制御（U+2066〜U+2069）",
    (d) => (d.certification = { ja: "\u2067修了証\u2069" }),
    false,
  ],
  [
    "テキストの途中に、幅の無い文字と ZWJ の絵文字",
    (d) => (d.certification = { ja: "修了\u200b証 👩\u200d🎓" }),
    true,
  ],
  [
    "テキストに、アラビア文字と向きの印（U+200F）",
    (d) => (d.certification = { ar: "\u0634\u0647\u0627\u062f\u0629\u200f 2" }),
    true,
  ],
  ["テキストの先頭に、幅の無い文字", (d) => (d.certification = { ja: "\u200b修了証" }), true],
  [
    "テキストに Markdown と HTML の記号",
    (d) => (d.certification = { ja: "# 修了証 *x* <b>y</b> [z](https://e.org)" }),
    true,
  ],
  [
    "レベルの枠組みの名前に改行",
    (d) => (d.levels = [{ framework: "a\nb", value: "c" }]),
    false,
  ],
  ["レベルの値が空白だけ", (d) => (d.levels = [{ framework: "EQF", value: " " }]), false],
  [
    "認定の制度名に改行",
    (d) => (d.recognitions = [{ kind: "credit", scheme: "UCTS\n- x", amount: 2 }]),
    false,
  ],
  [
    "学修成果の alignment の targetName に改行",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "スキル標準\n\n# x",
        targetUrl: "https://example.org/skills/1",
      }),
    false,
  ],
  [
    "学修成果の alignment の targetCode が空白だけ",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://example.org/skills/1",
        targetCode: " ",
      }),
    false,
  ],
  ...(
    [
      ["https://example.org/skills/ds-1", true],
      ["http://example.org/skills/ds-1", true],
      ["https://example.org/skills/(v2)/%5Bds-1%5D?q=a&b=c#x", true],
      ["https://xn--r8jz45g.jp/%E3%83%91%E3%82%B9", true],
      ["https://example.org:8443/a;b=c/~d@e?f=g/h?@i#j/k?@l", true],
      ["https://user:pass@example.org:8443/a", false],
      ["https://micro-credentials.jp@evil.example/x", false],
      ["https://@example.org/", false],
      ["http://user@192.0.2.1/", false],
      ["https://user%40x@[2001:db8::1]/", false],
      ["https://[2001:db8::1]:8443/a", true],
      ["https://192.0.2.1/a", true],
      ["https://example.org/a\u0005b", false],
      ["https://example.org/a\u0085b", false],
      ["https://example.org/a\u009fb", false],
      ["https://例え.jp/パス", false],
      ["https://example.org/{x}", false],
      ["https://example.org/a|b", false],
      ["https://example.org/a^b", false],
      ["https://example.org/a`b", false],
      ['https://example.org/a"b', false],
      ["https://example.org/%zz", false],
      ["https://example.org/%4", false],
      ["https://example.org/a[b]", false],
      ["https://example.org/a#b#c", false],
      ["https://example.org:8a/x", false],
      ["https:///skills/ds-1", false],
      ["https://[2001:db8::1/a", false],
      ["https://[example.org]/a", false],
      ["https://[v1.x]/a", false],
    ] as const
  ).map(
    ([url, valid]): [string, (d: Json) => void, boolean] => [
      `学修成果の alignment の targetUrl が ${JSON.stringify(url)}`,
      (d) =>
        (d.learningOutcomes[0].alignment = {
          type: ["Alignment"],
          targetName: "スキル標準",
          targetUrl: url,
        }),
      valid,
    ],
  ),
  [
    "レベルの URL に C1 制御文字（NEL）",
    (d) => (d.levels = [{ framework: "EQF", value: "6", url: "https://example.org/eqf\u0085" }]),
    false,
  ],
  [
    "外部質保証の URL に ASCII でない文字",
    (d) => (d.qualityAssurance.external = [{ name: { ja: "認証" }, url: "https://例え.jp/qa" }]),
    false,
  ],
  ["レベルが空の配列", (d) => (d.levels = []), false],
  ["外部質保証が空の配列", (d) => (d.qualityAssurance.external = []), false],
  ["前提条件が空の配列", (d) => (d.prerequisites = []), false],
  ["授業言語が空の配列", (d) => (d.languages = []), false],
  ["授業の方法に決まりに無い項目", (d) => (d.participation.foo = "x"), false],
  ["内部質保証に決まりに無い項目", (d) => (d.qualityAssurance.internal.foo = "x"), false],
  ["認定に決まりに無い項目", (d) => (d.recognitions[0].foo = "x"), false],
  ["学修成果に決まりに無い項目", (d) => (d.learningOutcomes[0].foo = "x"), false],
  ["授業時間が負", (d) => (d.learnerEffort.contactHours = -1), false],
  [
    "認定の数が 0",
    (d) => (d.recognitions = [{ kind: "credit", scheme: "UCTS", amount: 0 }]),
    false,
  ],
  ["授業の方法が語彙に無い値", (d) => (d.participation.mode = "remote"), false],
  ["同期・非同期が語彙に無い値", (d) => (d.participation.timing = "live"), false],
  ["評価の方法が語彙に無い値", (d) => (d.assessments[0].method = "interview"), false],
  ["認定の種類が語彙に無い値", (d) => (d.recognitions[0].kind = "badge"), false],
  ["証明書の値が空文字", (d) => (d.certification = { ja: "" }), false],
  ["総学習時間が 10 時間未満", (d) => (d.learnerEffort.totalHours = 5), false],
  ["決まりに無い項目名", (d) => (d.learnerEffort.totalHour = 90), false],
  ["言語タグの書式に合わない", (d) => (d.languages = ["日本語"]), false],
  ["テキストのキーが言語タグの書式に合わない", (d) => (d.learningOutcomes[0].description = { 日本語: "成果" }), false],
  // JSON.parse() は __proto__ を普通のキーとして残す。zod の z.record() は __proto__ を確かめずに飛ばすので、先に断る
  [
    "学修成果のテキストに __proto__ のキー（JSON.parse() で読んだもの）",
    (d) => (d.learningOutcomes[0].description = JSON.parse('{"__proto__":"偽の文","ja":"成果"}')),
    false,
  ],
  [
    "質保証の名前のテキストに __proto__ のキーだけ",
    (d) => (d.qualityAssurance.internal.name = JSON.parse('{"__proto__":"偽の文"}')),
    false,
  ],
  [
    "前提条件のテキストに __proto__ のキー",
    (d) => (d.prerequisites[0].description = JSON.parse('{"ja":"前提","__proto__":{"en":"x"}}')),
    false,
  ],
  ["同じ言語を重ねる", (d) => (d.languages = ["ja", "ja"]), false],
  ["授業時間が総学習時間と同じ", (d) => (d.learnerEffort.contactHours = 90), true],
  ["総学習時間が 0.25 の倍数の小数", (d) => (d.learnerEffort.totalHours = 90.75), true],
  ["総学習時間が 0.25 の倍数でない", (d) => (d.learnerEffort.totalHours = 10.3), false],
  ["総学習時間に丸めの誤差がある", (d) => (d.learnerEffort.totalHours = 0.1 + 10.2), false],
  ["総学習時間が上限と同じ", (d) => (d.learnerEffort.totalHours = 100000), true],
  ["総学習時間が上限を超える", (d) => (d.learnerEffort.totalHours = 100000.25), false],
  ["総学習時間が指数表記になる大きさ", (d) => (d.learnerEffort.totalHours = 1e21), false],
  ["授業時間が 0.25 の倍数でない", (d) => (d.learnerEffort.contactHours = 0.1), false],
  ["授業時間が 0", (d) => (d.learnerEffort.contactHours = 0), true],
  [
    "認定の数が 0.25 の倍数の小数",
    (d) => (d.recognitions = [{ kind: "credit", scheme: "UCTS", amount: 0.5 }]),
    true,
  ],
  [
    "認定の数が 0.25 の倍数でない",
    (d) => (d.recognitions = [{ kind: "continuingEducation", scheme: "CEU", amount: 1.2 }]),
    false,
  ],
  [
    "認定の数が上限を超える",
    (d) => (d.recognitions = [{ kind: "credit", scheme: "UCTS", amount: 100000.25 }]),
    false,
  ],
];

/**
 * validateMetadata() では落とし、JSON Schema では確かめない書き換え。
 * 確かめない決まりを書いた説明（description）がある、JSON Schema の中の場所（JSON Pointer）と組にする
 */
const zodOnlyCases: [name: string, change: (d: Json) => void, describedAt: string][] = [
  [
    "大文字小文字だけが違う言語を重ねる",
    (d) => (d.languages = ["ja", "JA"]),
    "/properties/languages",
  ],
  // テキストの言語タグは JSON-LD で小文字になるので、大文字小文字だけが違う要素も重なる
  [
    "テキストの言語タグの大文字小文字だけが違う学修成果を重ねる",
    (d) => d.learningOutcomes.push({ description: { JA: "データサイエンスの基本概念を理解する" } }),
    "/properties/learningOutcomes",
  ],
  [
    "テキストの言語タグの大文字小文字だけが違う評価の方法を重ねる",
    (d) =>
      (d.assessments = [
        { method: "project", description: { ja: "最終発表" } },
        { method: "project", description: { Ja: "最終発表" } },
      ]),
    "/properties/assessments",
  ],
  [
    "テキストの言語タグの大文字小文字だけが違う外部質保証を重ねる",
    (d) =>
      (d.qualityAssurance.external = [
        { name: { ja: "サンプル認証機構" } },
        { name: { JA: "サンプル認証機構" } },
      ]),
    "/properties/qualityAssurance/properties/external",
  ],
  [
    "テキストの言語タグの大文字小文字だけが違う認定を重ねる",
    (d) =>
      (d.recognitions = [
        { kind: "other", description: { ja: "修了証" } },
        { kind: "other", description: { JA: "修了証" } },
      ]),
    "/properties/recognitions",
  ],
  [
    "テキストの言語タグの大文字小文字だけが違う前提条件を重ねる",
    (d) => d.prerequisites.push({ description: { JA: "統計学の基礎知識" } }),
    "/properties/prerequisites",
  ],
  [
    "テキストの言語タグの大文字小文字だけが違う積み上げ先を重ねる",
    (d) =>
      (d.stackableInto = [
        { name: { "en-US": "Data science" } },
        { name: { "EN-us": "Data science" } },
      ]),
    "/properties/stackableInto",
  ],
  [
    "授業時間が総学習時間を超える",
    (d) => (d.learnerEffort.contactHours = 91),
    "/properties/learnerEffort",
  ],
  [
    "テキストに大文字小文字だけが違う言語タグを並べる",
    (d) => (d.certification = { ja: "認定", JA: "認定" }),
    "/properties/certification",
  ],
  // RFC 3986 の形だが、WHATWG URL（URL.canParse()）では読めない URL
  [
    "学修成果の alignment の URL のポートが 65535 を超える",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://example.org:65536/x",
      }),

    "/properties/learningOutcomes/items/properties/alignment/properties/targetUrl",
  ],
  [
    "学修成果の alignment の URL のホストが範囲外の IPv4 アドレス",
    (d) =>
      (d.learningOutcomes[0].alignment = {
        type: ["Alignment"],
        targetName: "スキル標準",
        targetUrl: "https://192.0.2.256/x",
      }),

    "/properties/learningOutcomes/items/properties/alignment/properties/targetUrl",
  ],
];

/** JSON Schema の中の、JSON Pointer の場所にある説明（description） */
const describedAt = (schema: Json, pointer: string): unknown =>
  pointer
    .split("/")
    .slice(1)
    .reduce((node, key) => node?.[key], schema)?.description;

/** 構造化データを差し替えたバッジ。構造化データが正しければ、文章もそれに合わせて作り直す */
const badgeWithDescriptors = (descriptors: Json): Json => {
  const badge: Json = structuredClone(exampleBadge);
  badge.credentialSubject.achievement.microCredentialDescriptors = descriptors;
  const parsed = validateMetadata(microCredentialProfile, descriptors);
  if (parsed.success) {
    badge.credentialSubject.achievement.criteria.narrative = toCriteriaNarrative(parsed.data);
  }
  return badge;
};

/** バッジの、構造化データの外の書き換え */
const badgeCases: [name: string, change: (b: Json) => void, valid: boolean][] = [
  ["記載例のまま", () => {}, true],
  [
    "バッジの type に VerifiableCredential が無い",
    (b) => (b.type = ["OpenBadgeCredential"]),
    false,
  ],
  [
    "バッジの type に OpenBadgeCredential が無い",
    (b) => (b.type = ["VerifiableCredential"]),
    false,
  ],
  [
    "バッジの type が AchievementCredential",
    (b) => (b.type = ["VerifiableCredential", "AchievementCredential"]),
    true,
  ],
  [
    "@context にこのルールのコンテキストが無い",
    (b) => (b["@context"] = b["@context"].filter((c: string) => c !== CONTEXT_URL)),
    false,
  ],
  [
    "@context に拡張用のコンテキストが無い",
    (b) => (b["@context"] = b["@context"].filter((c: string) => c !== OB_EXTENSIONS_CONTEXT_URL)),
    false,
  ],
  [
    "@context の 1 番目と 2 番目が逆",
    (b) => {
      const [vc, ob, ...rest] = b["@context"];
      b["@context"] = [ob, vc, ...rest];
    },
    false,
  ],
  [
    "@context の拡張用とこのルールのコンテキストの順が逆",
    (b) => {
      const [vc, ob, ext, rule, ...rest] = b["@context"];
      expect([ext, rule]).toEqual([OB_EXTENSIONS_CONTEXT_URL, CONTEXT_URL]);
      b["@context"] = [vc, ob, rule, ext, ...rest];
    },
    true,
  ],
  [
    "@context の拡張用とこのルールのコンテキストの間に、ほかのコンテキストがある",
    (b) => {
      const [vc, ob, ext, rule, ...rest] = b["@context"];
      b["@context"] = [vc, ob, ext, "https://example.org/other-context.json", rule, ...rest];
    },
    true,
  ],
  [
    "@context の 2 番目の後に、ほかのコンテキストを置いてから拡張用とこのルールのコンテキストを置く",
    (b) => {
      const [vc, ob, ...rest] = b["@context"];
      b["@context"] = [vc, ob, "https://example.org/other-context.json", ...rest];
    },
    true,
  ],
  [
    "@context の 2 番目にこのルールのコンテキストを置く",
    (b) => {
      const [vc, ob, ...rest] = b["@context"];
      b["@context"] = [vc, CONTEXT_URL, ob, ...rest.filter((c: string) => c !== CONTEXT_URL)];
    },
    false,
  ],
  [
    "@context の 2 番目が OB 3.0 の 3.0.0 の版（配信されていない）",
    (b) => (b["@context"][1] = "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.0.json"),
    false,
  ],
  [
    "@context の 2 番目が OB 3.0 の 3.0.1 の版（VC 2.0 と組むと JSON-LD の処理で失敗する）",
    (b) => (b["@context"][1] = "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.1.json"),
    false,
  ],
  [
    "@context の 2 番目が OB 3.0 の 3.0.2 の版（仕様が定める版ではない）",
    (b) => (b["@context"][1] = "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.2.json"),
    false,
  ],
  [
    "@context の 2 番目が OB 3.0 の 3.0.4 の版（配信されていない）",
    (b) => (b["@context"][1] = "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.4.json"),
    false,
  ],
  [
    "@context の 2 番目が版の無い OB 3.0 のコンテキスト",
    (b) => (b["@context"][1] = "https://purl.imsglobal.org/spec/ob/v3p0/context.json"),
    false,
  ],
  [
    "@context が VC 2.0 のコンテキストだけ",
    (b) => (b["@context"] = [b["@context"][0]]),
    false,
  ],
  [
    "@context が VC 2.0 と OB 3.0 のコンテキストだけ",
    (b) => (b["@context"] = b["@context"].slice(0, 2)),
    false,
  ],
  [
    "@context の 2 番目が OB 3.0 ではない",
    (b) => (b["@context"][1] = "https://example.org/context.json"),
    false,
  ],
  ["発行機関の名前が無い", (b) => delete b.issuer.name, false],
  ["発行機関が文字列", (b) => (b.issuer = "https://example.com/issuers/876543"), false],
  ["発行日が無い", (b) => delete b.validFrom, false],
  ["発行日が日時として読めない", (b) => (b.validFrom = "tomorrow"), false],
  ["発行日にタイムゾーンが無い", (b) => (b.validFrom = "2025-04-01T00:00:00"), false],
  ["発行日の日付と時刻の間が空白", (b) => (b.validFrom = "2025-04-01 00:00:00Z"), false],
  ["発行日の T と Z が小文字", (b) => (b.validFrom = "2025-04-01t00:00:00z"), false],
  ["発行日が無い日付", (b) => (b.validFrom = "2025-02-29T00:00:00Z"), false],
  ["発行日がうるう秒", (b) => (b.validFrom = "2016-12-31T23:59:60Z"), false],
  ["発行日がうるう年の 2 月 29 日", (b) => (b.validFrom = "2024-02-29T00:00:00Z"), true],
  ["発行日のタイムゾーンが +09:00", (b) => (b.validFrom = "2025-04-01T09:00:00+09:00"), true],
  ["発行日のタイムゾーンが +0900", (b) => (b.validFrom = "2025-04-01T09:00:00+0900"), false],
  ["発行日の秒に小数がある", (b) => (b.validFrom = "2025-04-01T00:00:00.123Z"), true],
  ["発行機関の名前が空白だけ", (b) => (b.issuer.name = "\n"), false],
  ["名称が空白だけ", (b) => (b.credentialSubject.achievement.name = "   "), false],
  ["名称の前後に空白がある", (b) => (b.credentialSubject.achievement.name = " 名称 "), true],
  ["内容が全角の空白だけ", (b) => (b.credentialSubject.achievement.description = "\u3000"), false],
  [
    "内容が複数行",
    (b) => (b.credentialSubject.achievement.description = "1 行目\n2 行目"),
    true,
  ],
  [
    "内容が CRLF、CR、タブ、U+2028、U+2029 を含む",
    (b) =>
      (b.credentialSubject.achievement.description = "1 行目\r\n2 行目\r3 行目\t続き\u20284 行目\u20295 行目"),
    true,
  ],
  ["名称が改行で終わる", (b) => (b.credentialSubject.achievement.name = "名称\n"), true],
  [
    "名称が絵文字と、結合に使う幅の無い文字（U+200D）を含む",
    (b) => (b.credentialSubject.achievement.name = "👩\u200d💻 データ分析"),
    true,
  ],
  [
    "発行機関の名前がアラビア語で、向きの印（U+200F）を含む",
    (b) => (b.issuer.name = "\u200fجامعة"),
    true,
  ],
  ...(
    [
      ["幅の無い空白（U+200B）だけ", "\u200b"],
      ["点字の空白（U+2800）だけ", "\u2800"],
      ["ハングルの埋め字（U+3164）だけ", "\u3164"],
      ["ソフトハイフンと幅の無い空白だけ", "\u00ad\u200b"],
      ["改行と幅の無い空白だけ", "\n\u200b\n"],
      ["U+FEFF だけ", "\ufeff"],
      ["右から左への上書き（U+202E）を含む", "\u202eFDP.exe"],
      ["左から右への埋め込み（U+202A）を含む", "a\u202ab"],
      ["向きの分離（U+2066）を含む", "a\u2066b"],
      ["向きの分離の終わり（U+2069）を含む", "a\u2069b"],
      ["NUL を含む", "a\u0000b"],
      ["VT を含む", "a\u000bb"],
      ["FF を含む", "a\u000cb"],
      ["DEL を含む", "a\u007fb"],
      ["U+0085（NEL）を含む", "a\u0085b"],
      ["対になっていないサロゲートを含む", "a\ud800b"],
    ] as const
  ).flatMap(([what, value]): (typeof badgeCases)[number][] => [
    [`発行機関の名前が${what}`, (b) => (b.issuer.name = value), false],
    [`名称が${what}`, (b) => (b.credentialSubject.achievement.name = value), false],
    [`内容が${what}`, (b) => (b.credentialSubject.achievement.description = value), false],
  ]),
  [
    "credentialSchema にこのルールの JSON Schema が無い",
    (b) =>
      (b.credentialSchema = b.credentialSchema.filter((s: Json) => s.id !== CREDENTIAL_SCHEMA_URL)),
    false,
  ],
  ["credentialSchema の type が違う", (b) => (b.credentialSchema[1].type = "JsonSchema"), false],
  [
    "credentialSchema がこのルールの JSON Schema 1 件だけ（配列でない）",
    (b) => (b.credentialSchema = b.credentialSchema[1]),
    true,
  ],
  [
    "credentialSchema がほかの JSON Schema 1 件だけ（配列でない）",
    (b) => (b.credentialSchema = b.credentialSchema[0]),
    false,
  ],
  ["学習者を識別する情報が無い", (b) => delete b.credentialSubject.id, false],
  [
    "学習者を identifier で識別する",
    (b) => {
      delete b.credentialSubject.id;
      b.credentialSubject.identifier = [{ type: "IdentityObject", identityHash: "x" }];
    },
    true,
  ],
  [
    "identifier が空",
    (b) => {
      delete b.credentialSubject.id;
      b.credentialSubject.identifier = [];
    },
    false,
  ],
  [
    "achievementType が MicroCredential ではない",
    (b) => (b.credentialSubject.achievement.achievementType = "Certificate"),
    false,
  ],
  ["名称が無い", (b) => delete b.credentialSubject.achievement.name, false],
  ["内容が空", (b) => (b.credentialSubject.achievement.description = ""), false],
  [
    "alignment の type に Alignment が無い",
    (b) => (b.credentialSubject.achievement.alignment[0].type = ["X"]),
    false,
  ],
  ...["Other", "https://example.org/Other", "MicroCredentialDescriptors"].map(
    (other): (typeof badgeCases)[number] => [
      `alignment の type に Alignment と ${other}`,
      (b) => (b.credentialSubject.achievement.alignment[0].type = ["Alignment", other]),
      false,
    ],
  ),
  [
    "alignment の type が空",
    (b) => (b.credentialSubject.achievement.alignment[0].type = []),
    false,
  ],
  [
    "alignment にフレームワークが無い",
    (b) =>
      (b.credentialSubject.achievement.alignment = [
        { type: ["Alignment"], targetName: "別の枠組み", targetUrl: "https://example.org/other" },
      ]),
    false,
  ],
  [
    "alignment にフレームワークとほかの枠組み",
    (b) =>
      b.credentialSubject.achievement.alignment.push({
        type: ["Alignment"],
        targetName: "別の枠組み",
        targetUrl: "https://example.org/other",
      }),
    true,
  ],
  ["alignment が空", (b) => (b.credentialSubject.achievement.alignment = []), false],
  [
    "alignment の targetName に改行",
    (b) => (b.credentialSubject.achievement.alignment[0].targetName = "Framework\nv1.0"),
    false,
  ],
  [
    "alignment に決まりに無い項目",
    (b) => (b.credentialSubject.achievement.alignment[0].foo = "x"),
    false,
  ],
  [
    "alignment に OB 3.0 の 7 項目をすべて書く",
    (b) =>
      Object.assign(b.credentialSubject.achievement.alignment[0], {
        targetCode: "MC-1.0",
        targetDescription: "マイクロクレデンシャルのフレームワーク",
        targetFramework: "マイクロクレデンシャルのフレームワーク",
        targetType: "CTDL",
      }),
    true,
  ],
  ...["CFItem", "ext:Level"].map(
    (targetType): (typeof badgeCases)[number] => [
      `alignment の targetType が ${targetType}`,
      (b) => (b.credentialSubject.achievement.alignment[0].targetType = targetType),
      true,
    ],
  ),
  ...["foo", "Competency", "fooext:Level", "ext:a|b"].map(
    (targetType): (typeof badgeCases)[number] => [
      `alignment の targetType が ${targetType}`,
      (b) => (b.credentialSubject.achievement.alignment[0].targetType = targetType),
      false,
    ],
  ),
  [
    "criteria.narrative が無い",
    (b) => delete b.credentialSubject.achievement.criteria.narrative,
    false,
  ],
  [
    "構造化データが無い",
    (b) => delete b.credentialSubject.achievement.microCredentialDescriptors,
    false,
  ],
];

describe("構造化データ: validateMetadata() と dist/schemas/microcredential.json", () => {
  it.each(descriptorCases)("%s", (_, change, valid) => {
    const descriptors = baseDescriptors();
    change(descriptors);
    expect({
      validateMetadata: validateMetadata(microCredentialProfile, descriptors).success,
      jsonSchema: validateProfileSchema(descriptors),
      jsonSchemaWithFormats: validateProfileSchemaWithFormats(descriptors),
    }).toEqual({ validateMetadata: valid, jsonSchema: valid, jsonSchemaWithFormats: valid });
  });

  it.each(zodOnlyCases)("JSON Schema では確かめない: %s", (_, change) => {
    const descriptors = baseDescriptors();
    change(descriptors);
    expect({
      validateMetadata: validateMetadata(microCredentialProfile, descriptors).success,
      jsonSchema: validateProfileSchema(descriptors),
      jsonSchemaWithFormats: validateProfileSchemaWithFormats(descriptors),
    }).toEqual({ validateMetadata: false, jsonSchema: true, jsonSchemaWithFormats: true });
  });

  it.each(zodOnlyCases)("JSON Schema では確かめない決まりを、説明に書いている: %s", (_, __, at) => {
    expect(describedAt(toJsonSchema(microCredentialProfile), at)).toContain(
      "JSON Schema では",
    );
  });

  it("必須の記述子だけのデータ", () => {
    expect(validateMetadata(microCredentialProfile, minimalDescriptors).success).toBe(true);
    expect(validateProfileSchema(minimalDescriptors)).toBe(true);
  });
});

describe("バッジ全体: validateBadge() と schema.json", () => {
  it.each(descriptorCases)("構造化データ: %s", (_, change, valid) => {
    const descriptors = baseDescriptors();
    change(descriptors);
    const badge = badgeWithDescriptors(descriptors);
    expect({
      validateBadge: validateBadge(badge).success,
      jsonSchema: validateBadgeSchema(badge),
      jsonSchemaWithFormats: validateBadgeSchemaWithFormats(badge),
    }).toEqual({ validateBadge: valid, jsonSchema: valid, jsonSchemaWithFormats: valid });
  });

  it.each(badgeCases)("%s", (_, change, valid) => {
    const badge: Json = structuredClone(exampleBadge);
    change(badge);
    expect({
      validateBadge: validateBadge(badge).success,
      jsonSchema: validateBadgeSchema(badge),
      jsonSchemaWithFormats: validateBadgeSchemaWithFormats(badge),
    }).toEqual({ validateBadge: valid, jsonSchema: valid, jsonSchemaWithFormats: valid });
  });

  it("文章と構造化データの一致は、JSON Schema では確かめない", () => {
    const badge: Json = structuredClone(exampleBadge);
    badge.credentialSubject.achievement.criteria.narrative = "別の文章";
    expect(validateBadge(badge).success).toBe(false);
    expect(validateBadgeSchema(badge)).toBe(true);
  });

  it("必須の記述子だけのバッジ", () => {
    const badge = badgeWithDescriptors(
      structuredClone(minimalDescriptors) as MicroCredentialDescriptors,
    );
    expect(validateBadge(badge).success).toBe(true);
    expect(validateBadgeSchema(badge)).toBe(true);
    expect(validateBadgeSchemaWithFormats(badge)).toBe(true);
  });
});

describe("ほかのプロファイルの JSON Schema", () => {
  it.each([
    [euMicrocredentialProfile, validEuMicrocredential],
    [completionCertificateProfile, validCompletionCertificate],
  ] as const)("$0.id: 正しいメタデータを通す", (profile, metadata) => {
    expect(validateMetadata(profile, metadata).success).toBe(true);
    expect(new Ajv2020(ajvOptions).compile(toJsonSchema(profile))(metadata)).toBe(true);
    expect(
      withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(toJsonSchema(profile))(metadata),
    ).toBe(true);
  });

  describe("JSON Schema では確かめない決まり", () => {
    const cases = [
      [
        "completion-certificate の受講期間の開始日が終了日より後",
        completionCertificateProfile,
        { ...validCompletionCertificate, period: { startDate: "2026-11-21", endDate: "2026-11-20" } },
        "/properties/period",
      ],
      [
        "completion-certificate の名称に大文字小文字だけが違う言語タグを並べる",
        completionCertificateProfile,
        { ...validCompletionCertificate, programName: { ja: "講座", JA: "講座" } },
        "/properties/programName",
      ],
      [
        "completion-certificate の provider.id のポートが 65535 を超える",
        completionCertificateProfile,
        {
          ...validCompletionCertificate,
          provider: { name: { ja: "サンプル大学" }, id: "https://example.org:65536/" },
        },
        "/properties/provider/properties/id",
      ],
      [
        "eu-microcredential の名称に大文字小文字だけが違う言語タグを並べる",
        euMicrocredentialProfile,
        { ...validEuMicrocredential, title: { en: "Course", EN: "Course" } },
        "/properties/title",
      ],
      [
        "eu-microcredential の awardingBody の id のポートが 65535 を超える",
        euMicrocredentialProfile,
        {
          ...validEuMicrocredential,
          awardingBody: [{ name: { en: "University" }, id: "https://example.org:65536/" }],
        },
        "/properties/awardingBody/items/properties/id",
      ],
      [
        "completion-certificate の修了日が受講期間の開始日より前",
        completionCertificateProfile,
        { ...validCompletionCertificate, completedOn: "2000-01-01" },
        "/properties/completedOn",
      ],
    ] as const;

    it.each(cases)("%s", (_, profile, metadata, at) => {
      expect({
        validateMetadata: validateMetadata(profile, metadata).success,
        jsonSchema: new Ajv2020(ajvOptions).compile(toJsonSchema(profile))(metadata),
        jsonSchemaWithFormats: withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
          toJsonSchema(profile),
        )(metadata),
        description: describedAt(toJsonSchema(profile), at),
      }).toEqual({
        validateMetadata: false,
        jsonSchema: true,
        jsonSchemaWithFormats: true,
        description: expect.stringContaining("JSON Schema では確かめない"),
      });
    });
  });

  describe("組織の識別子（Organization.id）", () => {
    const withOrgId = [
      [
        "eu-microcredential の awardingBody",
        euMicrocredentialProfile,
        (id: string): unknown => ({
          ...validEuMicrocredential,
          awardingBody: [{ name: { ja: "サンプル大学" }, id }],
        }),
      ],
      [
        "eu-microcredential の qualityAssurance.body",
        euMicrocredentialProfile,
        (id: string): unknown => ({
          ...validEuMicrocredential,
          qualityAssurance: { description: { ja: "審査" }, body: { name: { ja: "認証機関" }, id } },
        }),
      ],
      [
        "completion-certificate の provider",
        completionCertificateProfile,
        (id: string): unknown => ({
          ...validCompletionCertificate,
          provider: { name: { ja: "サンプル大学" }, id },
        }),
      ],
    ] as const;

    const ids: [id: string, valid: boolean][] = [
      ["https://example.ac.jp", true],
      ["http://example.ac.jp/about", true],
      ["did:example:ebfeb1f712ebc6f1c276e12ec21", true],
      ["did:web:example.ac.jp", true],
      ["urn:example:corporate-number:1234567890123", true],
      ["https://example.ac.jp@evil.example/", false],
      ["https://user:pass@example.ac.jp/", false],
      ["did:web:example.ac.jp:user@host", true],
      ["javascript:alert(1)", false],
      ["data:text/html,x", false],
      ["ftp://example.org/x", false],
      ["mailto:info@example.org", false],
      ["HTTPS://example.org", false],
      ["DID:example:x", false],
      ["did:Example:x", false],
      ["did:example:", false],
      ["urn:", false],
      ["urn:example", false],
      ["https://", false],
      [" https://example.org", false],
      ["https://example.org\n", false],
      ["https://example.org/a b", false],
      ["did:example:<x>", false],
      ["urn:example:a\\b", false],
      ["https://[2001:db8::1]/about", true],
      ["did:web:example.ac.jp%3A8443:org", true],
      ["urn:example:a/b?c=d#e", true],
      ["https://example.org/a\u0005", false],
      ["https://example.org/a\u0085", false],
      ["did:example:a\u0085", false],
      ["urn:corp:例", false],
      ["did:web:例.jp", false],
      ["https://例え.jp", false],
      ["did:example:{x}", false],
      ["urn:example:a|b", false],
      ["did:example:%zz", false],
      ["urn:example:a#b#c", false],
      ["urn:example:?x", false],
    ];

    describe.each(withOrgId)("%s", (_, profile, withId) => {
      const validateJson = new Ajv2020(ajvOptions).compile(toJsonSchema(profile));
      const validateJsonWithFormats = withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
        toJsonSchema(profile),
      );
      it.each(ids)("%j", (id, valid) => {
        const metadata = withId(id);
        expect({
          validateMetadata: validateMetadata(profile, metadata).success,
          jsonSchema: validateJson(metadata),
          jsonSchemaWithFormats: validateJsonWithFormats(metadata),
        }).toEqual({ validateMetadata: valid, jsonSchema: valid, jsonSchemaWithFormats: valid });
      });
    });
  });

  describe("決まりに無い項目", () => {
    const cases = [
      [
        "eu-microcredential の最上位",
        euMicrocredentialProfile,
        { ...validEuMicrocredential, extra: 1 },
      ],
      [
        "eu-microcredential の learner",
        euMicrocredentialProfile,
        { ...validEuMicrocredential, learner: { ...validEuMicrocredential.learner, extra: 1 } },
      ],
      [
        "eu-microcredential の awardingBody（組織）",
        euMicrocredentialProfile,
        { ...validEuMicrocredential, awardingBody: [{ name: { ja: "サンプル大学" }, extra: 1 }] },
      ],
      [
        "eu-microcredential の level",
        euMicrocredentialProfile,
        { ...validEuMicrocredential, level: { framework: "EQF", value: "6", extra: 1 } },
      ],
      [
        "completion-certificate の最上位（打ち間違えた項目名）",
        completionCertificateProfile,
        { ...validCompletionCertificate, certificateNumbr: "A-1" },
      ],
      [
        "completion-certificate の provider（組織）",
        completionCertificateProfile,
        {
          ...validCompletionCertificate,
          provider: { ...validCompletionCertificate.provider, extra: 1 },
        },
      ],
      [
        "completion-certificate の period",
        completionCertificateProfile,
        {
          ...validCompletionCertificate,
          period: { ...validCompletionCertificate.period, extra: 1 },
        },
      ],
    ] as const;

    it.each(cases)("%s は、validateMetadata() でも JSON Schema でも落とす", (_, profile, metadata) => {
      expect({
        validateMetadata: validateMetadata(profile, metadata).success,
        jsonSchema: new Ajv2020(ajvOptions).compile(toJsonSchema(profile))(metadata),
        jsonSchemaWithFormats: withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
          toJsonSchema(profile),
        )(metadata),
      }).toEqual({ validateMetadata: false, jsonSchema: false, jsonSchemaWithFormats: false });
    });
  });

  describe("文字列と数値の項目（テキストの値と、0.25 の倍数・100000 以下の数値）", () => {
    const eu = (patch: Record<string, unknown>): unknown => ({ ...validEuMicrocredential, ...patch });
    const cc = (patch: Record<string, unknown>): unknown => ({
      ...validCompletionCertificate,
      ...patch,
    });
    const invalid = [
      ["certificateNumber が空白だけ", completionCertificateProfile, cc({ certificateNumber: "   " })],
      ["certificateNumber が空", completionCertificateProfile, cc({ certificateNumber: "" })],
      [
        "certificateNumber に改行と向きを上書きする制御",
        completionCertificateProfile,
        cc({ certificateNumber: "A\nB\u202e" }),
      ],
      ["grade が幅の無い文字だけ", completionCertificateProfile, cc({ grade: "\u200b" })],
      [
        "programName に __proto__ のキー（JSON.parse() で読んだもの）",
        completionCertificateProfile,
        cc({ programName: JSON.parse('{"__proto__":"偽の文","ja":"講座"}') }),
      ],
      [
        "awardingBody の名前に __proto__ のキー（JSON.parse() で読んだもの）",
        euMicrocredentialProfile,
        eu({ awardingBody: [{ ...validEuMicrocredential.awardingBody[0], name: JSON.parse('{"__proto__":"x","ja":"大学"}') }] }),
      ],
      ["totalHours が 1e300", completionCertificateProfile, cc({ totalHours: 1e300 })],
      ["totalHours が 0.1", completionCertificateProfile, cc({ totalHours: 0.1 })],
      ["totalHours が 100000.25", completionCertificateProfile, cc({ totalHours: 100000.25 })],
      ["totalHours が 0", completionCertificateProfile, cc({ totalHours: 0 })],
      [
        "learner.identifier が空白だけ",
        euMicrocredentialProfile,
        eu({ learner: { identifier: " " } }),
      ],
      [
        "learner.name が制御文字",
        euMicrocredentialProfile,
        eu({ learner: { name: "\u0000", identifier: "sha256$0f1e2d3c" } }),
      ],
      [
        "level が改行と空白だけ",
        euMicrocredentialProfile,
        eu({ level: { framework: "\n", value: " " } }),
      ],
      [
        "notionalWorkload が 1e-300 と 1e300",
        euMicrocredentialProfile,
        eu({ notionalWorkload: { hours: 1e-300, ectsCredits: 1e300 } }),
      ],
      [
        "notionalWorkload.ectsCredits が 0",
        euMicrocredentialProfile,
        eu({ notionalWorkload: { hours: 30, ectsCredits: 0 } }),
      ],
    ] as const;

    it.each(invalid)("%s は、validateMetadata() でも JSON Schema でも落とす", (_, profile, metadata) => {
      expect({
        validateMetadata: validateMetadata(profile, metadata).success,
        jsonSchema: new Ajv2020(ajvOptions).compile(toJsonSchema(profile))(metadata),
        jsonSchemaWithFormats: withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
          toJsonSchema(profile),
        )(metadata),
      }).toEqual({ validateMetadata: false, jsonSchema: false, jsonSchemaWithFormats: false });
    });

    const valid = [
      [
        "certificateNumber と grade に前後の空白のあるテキスト",
        completionCertificateProfile,
        cc({ certificateNumber: " CC-1 ", grade: "A（優）" }),
      ],
      ["totalHours が 0.25", completionCertificateProfile, cc({ totalHours: 0.25 })],
      ["totalHours が 100000", completionCertificateProfile, cc({ totalHours: 100000 })],
      [
        "修了日が受講期間の開始日と同じ",
        completionCertificateProfile,
        cc({ completedOn: validCompletionCertificate.period.startDate }),
      ],
      [
        "level と notionalWorkload の小数",
        euMicrocredentialProfile,
        eu({
          level: { framework: "EQF", value: "6" },
          notionalWorkload: { hours: 37.5, ectsCredits: 1.5 },
        }),
      ],
    ] as const;

    it.each(valid)("%s は、validateMetadata() でも JSON Schema でも通す", (_, profile, metadata) => {
      expect({
        validateMetadata: validateMetadata(profile, metadata).success,
        jsonSchema: new Ajv2020(ajvOptions).compile(toJsonSchema(profile))(metadata),
        jsonSchemaWithFormats: withFormats(new Ajv2020(ajvWithFormatsOptions)).compile(
          toJsonSchema(profile),
        )(metadata),
      }).toEqual({ validateMetadata: true, jsonSchema: true, jsonSchemaWithFormats: true });
    });
  });

  it("テキストに言語が 1 つも無ければ、JSON Schema でも落とす", () => {
    const metadata = { ...validCompletionCertificate, programName: {} };
    expect(validateMetadata(completionCertificateProfile, metadata).success).toBe(false);
    expect(
      new Ajv2020(ajvOptions).compile(toJsonSchema(completionCertificateProfile))(metadata),
    ).toBe(false);
  });
});

/** 決まった種から作る疑似乱数（mulberry32。テストの結果を毎回同じにする）。0 以上 n 未満の整数を返す */
const seededRandom = (seed: number) => (n: number): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n);
};

describe("テキストの値の pattern", () => {
  /** 改行と制御文字、値の後ろまで効く文字の向きの制御（docs/storage-rule.md の 4 章） */
  const notInText = "\\x00-\\x1f\\x7f-\\x9f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069";
  /** 何も見えない文字（docs/storage-rule.md の 4 章） */
  const invisible =
    "\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u2060-\\u2065\\u206a-\\u206f\\u2800\\u3164\\ufe00-\\ufe0f\\uffa0\\ufff0-\\ufffb";
  /** 決まりをそのまま書いた形。「見える文字」をどこに当ててもよいので、後戻りが長さの 2 乗になる */
  const straightforward = new RegExp(
    `^[^${notInText}]*[^\\s${notInText}${invisible}][^${notInText}]*$`,
  );
  /** 対になっていないサロゲートを含む（u フラグがあると、対になったサロゲートは 1 文字になり \p{Cs} に合わない） */
  const hasLoneSurrogate = (v: string): boolean => /\p{Cs}/u.test(v);

  it("決まりをそのまま書いた形（と、対になっていないサロゲートを落とすこと）と、どの値でも同じ結果になる", () => {
    const random = seededRandom(42);
    const chars = [
      ..."aZ0#-",
      " ",
      "\u3000",
      "\u00a0",
      "\ufeff",
      "\u2000",
      "\u2028",
      "\u2029",
      "\t",
      "\n",
      "\r",
      "\u000b",
      "\u0000",
      "\u007f",
      "\u0085",
      "\u009f",
      "\u200b",
      "\u200d",
      "\u200f",
      "\u3164",
      "\u2800",
      "\u206a",
      "\ufffb",
      "\u00ad",
      "\u202a",
      "\u202e",
      "\u2066",
      "\u2069",
      "例",
      "😀",
      "\ud83d",
      "\ude00",
      "\udbff",
      "\udc00",
    ];
    const values = Array.from({ length: 20000 }, () => {
      const length = random(8);
      let value = "";
      for (let i = 0; i < length; i++) value += chars[random(chars.length)];
      return value;
    });
    for (const flags of ["", "u"]) {
      const pattern = new RegExp(TEXT_VALUE_PATTERN.source, flags);
      const expected = new RegExp(straightforward.source, flags);
      expect(
        values.filter((v) => pattern.test(v) !== (expected.test(v) && !hasLoneSurrogate(v))),
      ).toEqual([]);
    }
    // 対になっていないサロゲートを含む値と、たまたま対になったサロゲート（絵文字など）を含む値が十分にある
    expect(values.filter(hasLoneSurrogate).length).toBeGreaterThan(2000);
    expect(
      values.filter((v) => /[\ud800-\udbff][\udc00-\udfff]/.test(v) && TEXT_VALUE_PATTERN.test(v))
        .length,
    ).toBeGreaterThan(200);
    // 確かめた値の中に、合う値と合わない値が十分にある
    const matched = values.filter((v) => TEXT_VALUE_PATTERN.test(v)).length;
    expect(matched).toBeGreaterThan(1000);
    expect(values.length - matched).toBeGreaterThan(2000);
  });

  it("U+0000〜U+FFFF の Default_Ignorable_Code_Point と空白の文字は、見える文字に数えない", () => {
    const counted: string[] = [];
    for (let code = 0; code <= 0xffff; code++) {
      const c = String.fromCharCode(code);
      if (!/^[\p{Default_Ignorable_Code_Point}\p{White_Space}]$/u.test(c)) continue;
      for (const flags of ["", "u"]) {
        if (new RegExp(TEXT_VALUE_PATTERN.source, flags).test(c)) counted.push(`U+${code.toString(16)}`);
      }
    }
    expect(counted).toEqual([]);
  });

  it.each([
    ["点字の空白", "\u2800"],
    ["行間注釈の制御", "\ufff9\ufffa\ufffb"],
  ])("%s（Default_Ignorable_Code_Point ではないが何も見えない文字）だけの値は合わない", (_, value) => {
    expect(TEXT_VALUE_PATTERN.test(value)).toBe(false);
    expect(TEXT_VALUE_PATTERN.test(`a${value}`)).toBe(true);
  });

  describe("長い値でも、判定がすぐ終わる", () => {
    const n = 100_000;
    const longValues: [name: string, value: string][] = [
      ["空白でない文字の後に改行", `${"a".repeat(n)}\n`],
      ["空白の後に改行", `${" ".repeat(n)}\n`],
      ["空白と空白でない文字の後に制御文字", `${" ".repeat(n / 2)}${"a".repeat(n / 2)}\u0000`],
      ["全角の空白だけ", "\u3000".repeat(n)],
      ["絵文字の後に、対になっていないサロゲート", `${"😀".repeat(n / 2)}\ud800`],
      ["幅の無い文字だけ", "\u200b".repeat(n)],
      ["空白と幅の無い文字が交互に並ぶだけ", " \u200b".repeat(n / 2)],
      ["見える文字の後に、向きを上書きする制御", `${"a".repeat(n)}\u202e`],
    ];
    /** 決まりをそのまま書いた形では、10 万文字で数十秒かかる */
    const limitMs = 1000;
    const elapsed = (f: () => unknown): number => {
      const start = performance.now();
      f();
      return performance.now() - start;
    };

    it.each(longValues)("%s", (_, value) => {
      const descriptors = structuredClone(minimalDescriptors) as Json;
      descriptors.certification = { ja: value };
      const badge = badgeWithDescriptors(descriptors);
      const times = {
        pattern: elapsed(() => TEXT_VALUE_PATTERN.test(value)),
        validateMetadata: elapsed(() => validateMetadata(microCredentialProfile, descriptors)),
        validateBadge: elapsed(() => validateBadge(badge)),
        jsonSchema: elapsed(() => validateBadgeSchema(badge)),
        jsonSchemaWithFormats: elapsed(() => validateBadgeSchemaWithFormats(badge)),
      };
      expect(Object.values(times).every((t) => t < limitMs), JSON.stringify(times)).toBe(true);
      expect(validateBadge(badge).success).toBe(false);
      expect(validateBadgeSchema(badge)).toBe(false);
    });
  });
});

describe("複数行のテキストの pattern（発行機関の名前、名称、内容）", () => {
  /** 改行とタブでない制御文字、値の後ろまで効く文字の向きの制御（docs/storage-rule.md の 8 章） */
  const notInText = "\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f-\\x9f\\u202a-\\u202e\\u2066-\\u2069";
  /** 何も見えない文字（docs/storage-rule.md の 4 章） */
  const invisible =
    "\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u2060-\\u2065\\u206a-\\u206f\\u2800\\u3164\\ufe00-\\ufe0f\\uffa0\\ufff0-\\ufffb";
  /** 決まりをそのまま書いた形。「見える文字」をどこに当ててもよいので、後戻りが長さの 2 乗になる */
  const straightforward = new RegExp(
    `^[^${notInText}]*[^\\s${notInText}${invisible}][^${notInText}]*(?![\\s\\S])`,
  );
  const hasLoneSurrogate = (v: string): boolean => /\p{Cs}/u.test(v);

  it("決まりをそのまま書いた形（と、対になっていないサロゲートを落とすこと）と、どの値でも同じ結果になる", () => {
    const random = seededRandom(72);
    const chars = [
      ..."aZ0#-",
      " ",
      "\u3000",
      "\u00a0",
      "\ufeff",
      "\u2028",
      "\u2029",
      "\t",
      "\n",
      "\r",
      "\u000b",
      "\u000c",
      "\u0000",
      "\u001f",
      "\u007f",
      "\u0085",
      "\u009f",
      "\u200b",
      "\u200d",
      "\u200f",
      "\u3164",
      "\u2800",
      "\u00ad",
      "\u202a",
      "\u202e",
      "\u2066",
      "\u2069",
      "例",
      "😀",
      "\ud83d",
      "\ude00",
    ];
    const values = Array.from({ length: 20000 }, () => {
      const length = random(8);
      let value = "";
      for (let i = 0; i < length; i++) value += chars[random(chars.length)];
      return value;
    });
    for (const flags of ["", "u"]) {
      const pattern = new RegExp(MULTILINE_TEXT_PATTERN.source, flags);
      const expected = new RegExp(straightforward.source, flags);
      expect(
        values.filter((v) => pattern.test(v) !== (expected.test(v) && !hasLoneSurrogate(v))),
      ).toEqual([]);
    }
    // 確かめた値の中に、改行を含んで合う値と、合わない値が十分にある
    const matched = values.filter((v) => MULTILINE_TEXT_PATTERN.test(v));
    expect(matched.filter((v) => /[\n\r\u2028\u2029]/.test(v)).length).toBeGreaterThan(500);
    expect(values.length - matched.length).toBeGreaterThan(2000);
  });

  it("テキストの値の pattern に合う値は、どれも合う", () => {
    const random = seededRandom(1);
    const chars = [..."a例😀 \u3000\u200b\u200d\u2800", "\ud83d", "\u202e", "\u0000"];
    for (let n = 0; n < 5000; n++) {
      let value = "";
      for (let i = random(6); i > 0; i--) value += chars[random(chars.length)];
      if (TEXT_VALUE_PATTERN.test(value)) expect(MULTILINE_TEXT_PATTERN.test(value), value).toBe(true);
    }
  });

  it("U+0000〜U+FFFF の Default_Ignorable_Code_Point と空白と改行の文字は、見える文字に数えない", () => {
    const counted: string[] = [];
    for (let code = 0; code <= 0xffff; code++) {
      const c = String.fromCharCode(code);
      if (!/^[\p{Default_Ignorable_Code_Point}\p{White_Space}]$/u.test(c)) continue;
      for (const flags of ["", "u"]) {
        if (new RegExp(MULTILINE_TEXT_PATTERN.source, flags).test(c)) counted.push(`U+${code.toString(16)}`);
      }
    }
    expect(counted).toEqual([]);
  });

  it("制御文字のうち、使えるのはタブ、LF、CR だけ", () => {
    const usable: string[] = [];
    for (let code = 0; code <= 0x9f; code++) {
      if (code > 0x1f && code < 0x7f) continue;
      if (MULTILINE_TEXT_PATTERN.test(`a${String.fromCharCode(code)}b`)) usable.push(`U+${code.toString(16)}`);
    }
    expect(usable).toEqual(["U+9", "U+a", "U+d"]);
  });

  describe("長い値でも、判定がすぐ終わる", () => {
    const n = 100_000;
    const longValues: [name: string, value: string][] = [
      ["改行と空白の後に制御文字", `${"\n ".repeat(n / 2)}\u0000`],
      ["見える文字の後に、向きを上書きする制御", `${"a\n".repeat(n / 2)}\u202e`],
      ["幅の無い文字と改行だけ", "\u200b\n".repeat(n / 2)],
      ["絵文字の後に、対になっていないサロゲート", `${"😀".repeat(n / 2)}\ud800`],
    ];
    const limitMs = 1000;
    const elapsed = (f: () => unknown): number => {
      const start = performance.now();
      f();
      return performance.now() - start;
    };

    it.each(longValues)("%s", (_, value) => {
      const badge: Json = structuredClone(exampleBadge);
      badge.credentialSubject.achievement.description = value;
      const times = {
        pattern: elapsed(() => MULTILINE_TEXT_PATTERN.test(value)),
        validateBadge: elapsed(() => validateBadge(badge)),
        jsonSchema: elapsed(() => validateBadgeSchema(badge)),
        jsonSchemaWithFormats: elapsed(() => validateBadgeSchemaWithFormats(badge)),
      };
      expect(Object.values(times).every((t) => t < limitMs), JSON.stringify(times)).toBe(true);
      expect(validateBadge(badge).success).toBe(false);
      expect(validateBadgeSchema(badge)).toBe(false);
    });
  });
});

describe("URL の pattern と format: uri", () => {
  const isUri = withFormats(new Ajv2020(ajvWithFormatsOptions)).compile({
    type: "string",
    format: "uri",
  });

  const random = seededRandom(26);
  const chars = [
    ..."aZ09-._~!$&'()*+,;=:@/?#[]%",
    ..."fF",
    ..." <>\\\"{}|^`",
    "\u0000",
    "\u001f",
    "\u007f",
    "\u0085",
    "\u009f",
    "\u00a0",
    "例",
  ];
  const prefixes = ["https://", "http://", "https://[::1]", "did:web:", "urn:example:"];
  const values = Array.from({ length: 20000 }, () => {
    const length = random(12);
    let value = prefixes[random(prefixes.length)]!;
    for (let i = 0; i < length; i++) value += chars[random(chars.length)];
    return value;
  });

  it("pattern に合う値は、どれも format: uri（RFC 3986）にも合う", () => {
    const mismatched = values.filter(
      (v) => (HTTP_URL_PATTERN.test(v) || ORGANIZATION_ID_PATTERN.test(v)) && !isUri(v),
    );
    expect(mismatched).toEqual([]);
    // 確かめた値の中に、pattern に合う値が十分にある
    expect(values.filter((v) => ORGANIZATION_ID_PATTERN.test(v)).length).toBeGreaterThan(1000);
  });

  it("pattern は、JSON Schema の検証ツールと同じく u フラグでも読める", () => {
    expect(() => new RegExp(HTTP_URL_PATTERN.source, "u")).not.toThrow();
    expect(() => new RegExp(ORGANIZATION_ID_PATTERN.source, "u")).not.toThrow();
  });
});

describe("既定の設定（strict モード）の Ajv での読み込み", () => {
  /** Ajv が出した警告とログを集める */
  const collectLogs = () => {
    const logs: string[] = [];
    const record = (...args: unknown[]) => void logs.push(args.join(" "));
    return { logs, logger: { log: record, warn: record, error: record } };
  };

  it("schema.json は、Ajv2019 + ajv-formats で例外を出さない。警告は @context の strictTuples だけ", () => {
    const { logs, logger } = collectLogs();
    const ajv = withFormats(new Ajv2019({ logger }));
    expect(() => ajv.compile(toCredentialJsonSchema())).not.toThrow();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^strict mode: "items" is 2-tuple, .*"#\/properties\/%40context"$/);
  });

  it("schema.json は、Ajv2019 + ajv-formats + strictTuples: false で例外も警告も出さない", () => {
    const { logs, logger } = collectLogs();
    const validate = withFormats(new Ajv2019({ logger, strictTuples: false })).compile(
      toCredentialJsonSchema(),
    );
    expect(logs).toEqual([]);
    expect(validate(exampleBadge)).toBe(true);
  });

  it.each(profiles.map((p) => [p.id, p] as const))(
    "プロファイル %s の JSON Schema は、Ajv2020 + ajv-formats で例外も警告も出さない",
    (_, profile) => {
      const { logs, logger } = collectLogs();
      const ajv = withFormats(new Ajv2020({ logger }));
      expect(() => ajv.compile(toJsonSchema(profile))).not.toThrow();
      expect(logs).toEqual([]);
    },
  );
});
