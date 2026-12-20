import type { MicroCredentialDescriptors } from "./profiles/microcredential.ts";

/**
 * 照合用のデータ。構造化データと、そこから作られるはずの criteria.narrative の組。
 *
 * TypeScript 以外で文章の生成を実装するときに、結果を突き合わせるために使う。
 * 文章は関数の出力を写したものではなく、決まりに沿って書いた期待値である。
 * ビルドすると dist/rule/microcredential/v1/test-vectors.json に書き出される。
 */
export interface NarrativeTestVector {
  readonly name: string;
  /**
   * 構造化データを JSON で書いたテキスト（任意）。
   * `90.0` のように、JSON の書き方が違っても同じ値になる数値を確かめるときに入れる。
   * descriptors を JSON に書き出すと `90` になって書き方が残らないため、テキストのまま持つ。
   * これがある例では、このテキストを JSON として読んだものから文章を作る。
   * 読んだ結果は descriptors と同じ値になる。
   */
  readonly descriptorsJson?: string;
  readonly descriptors: MicroCredentialDescriptors;
  readonly narrative: string;
}

/** docs/storage-rule.md の記載例 */
const example: NarrativeTestVector = {
  name: "記載例",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      { description: { ja: "データサイエンスの基本概念を理解する" } },
      { description: { ja: "統計手法を実世界の問題に適用する" } },
    ],
    languages: ["ja"],
    participation: { mode: "online", timing: "synchronous" },
    learnerEffort: { totalHours: 90, contactHours: 30 },
    assessments: [{ method: "project" }, { method: "peer-assessment" }],
    qualityAssurance: { internal: { name: { ja: "質保証委員会による審査" } } },
    levels: [{ framework: "大学の課程", value: "学士" }],
    recognitions: [
      { kind: "credit", scheme: "UCTS", amount: 2 },
      { kind: "continuingEducation", scheme: "PDU", amount: 15 },
    ],
    prerequisites: [{ description: { ja: "統計学の基礎知識" } }],
  },
  narrative: `学修成果 (Learning Outcomes):
- データサイエンスの基本概念を理解する
- 統計手法を実世界の問題に適用する

授業言語 (Language):
日本語（Japanese）

授業の方法 (Form of participation):
オンライン、同期（Online, synchronous）

学習量（総学習時間） (Learner effort):
90 時間、うち授業時間 30 時間（90 hours, including 30 contact hours）

評価の方法 (Type of assessment):
- プロジェクト・成果物（Project）
- 相互評価（Peer assessment）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 質保証委員会による審査

レベル (Level):
- 大学の課程: 学士

単位/その他認定 (Credit/Other recognition):
- 単位（Credit）: UCTS 2
- 継続教育ポイント（Continuing education）: PDU 15

(受講)前提条件 (Prerequisites needed to enroll):
- 統計学の基礎知識`,
};

/** 必須の記述子だけ。選択記述子の見出しは出ない */
const minimal: NarrativeTestVector = {
  name: "必須の記述子だけ",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    participation: { mode: "onsite" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業の方法 (Form of participation):
対面（Onsite）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

/**
 * 11 記述子すべてと、説明、URL、スキル標準への対応、複数の言語。
 * URL の項目はすべて入れる。alignment には OB 3.0 の 7 項目をすべて入れる
 * （文章に入るのは targetName と targetUrl だけ）。
 */
const full: NarrativeTestVector = {
  name: "11 記述子すべてと、説明・URL・複数言語",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      {
        description: { ja: "統計手法を適用する", en: "Apply statistical methods" },
        alignment: {
          type: ["Alignment"],
          targetName: "サンプルスキル標準 データ分析 1",
          targetUrl: "https://example.org/skills/ds-1",
          targetCode: "DS-1",
          targetDescription: "データ分析の基礎的な手法を使える",
          targetFramework: "サンプルスキル標準",
          targetType: "ceasn:Competency",
        },
      },
    ],
    languages: ["ja", "en", "fr"],
    participation: {
      mode: "hybrid",
      timing: "mixed",
      description: { ja: "講義は録画、演習は教室で行う" },
    },
    learnerEffort: {
      totalHours: 45.5,
      contactHours: 1,
      description: { ja: "授業外の学習を含む" },
    },
    assessments: [{ method: "project", description: { ja: "最終成果物を提出する" } }],
    qualityAssurance: {
      internal: { name: { ja: "質保証委員会による審査" }, url: "https://example.ac.jp/qa" },
      external: [
        { name: { ja: "サンプル認証機構の認証" }, url: "https://example.org/accreditation" },
      ],
    },
    levels: [{ framework: "EQF", value: "6", url: "https://example.org/eqf/6" }],
    certification: { ja: "修了証をデジタル発行", en: "Certificate issued digitally" },
    recognitions: [
      { kind: "credit", scheme: "UCTS", amount: 2, description: { ja: "卒業要件に算入できる" } },
      { kind: "other", description: { ja: "業界団体による認定" } },
    ],
    prerequisites: [
      { description: { ja: "統計学の基礎知識" }, url: "https://example.ac.jp/courses/stat-101" },
    ],
    stackableInto: [
      {
        name: { ja: "データサイエンス・マイクロクレデンシャル" },
        url: "https://example.ac.jp/credentials/data-science",
      },
    ],
  },
  narrative: `学修成果 (Learning Outcomes):
- 統計手法を適用する（Apply statistical methods） [サンプルスキル標準 データ分析 1](<https://example.org/skills/ds-1>)

授業言語 (Language):
日本語（Japanese）、英語（English）、fr

授業の方法 (Form of participation):
対面とオンラインの併用、同期と非同期の併用（Hybrid, mixed）
講義は録画、演習は教室で行う

学習量（総学習時間） (Learner effort):
45.5 時間、うち授業時間 1 時間（45.5 hours, including 1 contact hour）
授業外の学習を含む

評価の方法 (Type of assessment):
- プロジェクト・成果物（Project）: 最終成果物を提出する

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 質保証委員会による審査 <https://example.ac.jp/qa>
- 外部質保証（External）: サンプル認証機構の認証 <https://example.org/accreditation>

レベル (Level):
- EQF: 6 <https://example.org/eqf/6>

証明書 (Certification):
修了証をデジタル発行（Certificate issued digitally）

単位/その他認定 (Credit/Other recognition):
- 単位（Credit）: UCTS 2、卒業要件に算入できる
- その他の認定（Other recognition）: 業界団体による認定

(受講)前提条件 (Prerequisites needed to enroll):
- 統計学の基礎知識 <https://example.ac.jp/courses/stat-101>

積み上げ可能性 (Stackability):
- データサイエンス・マイクロクレデンシャル <https://example.ac.jp/credentials/data-science>`,
};

/**
 * Markdown のエスケープが要る値。
 * テキストの値の ASCII の記号には `\` を付け、URL は `<URL>` の形で入れる。
 * URL の中の括弧と `%XX` は、そのまま残る。
 */
const escaping: NarrativeTestVector = {
  name: "Markdown のエスケープが要る値",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      {
        description: { ja: "表形式のデータを集計できる" },
        alignment: {
          type: ["Alignment"],
          targetName: "スキル標準 [第2版] 集計\\分析",
          targetUrl: "https://example.org/skills/(v2)/%5Bds-1%5D",
        },
      },
      { description: { ja: "# 見出しの形 *強調* <b>HTML</b> &amp;", en: "1. C++ & `code`" } },
    ],
    participation: { mode: "onsite" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: {
      internal: {
        name: { ja: "教務委員会による審査" },
        url: "https://example.ac.jp/qa/%5Bx%5D(y)",
      },
    },
    levels: [{ framework: "e-Learning Level_1", value: "A+" }],
    certification: { ja: "---" },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる [スキル標準 \\[第2版\\] 集計\\\\分析](<https://example.org/skills/(v2)/%5Bds-1%5D>)
- \\# 見出しの形 \\*強調\\* \\<b\\>HTML\\<\\/b\\> \\&amp\\;（1\\. C\\+\\+ \\& \\\`code\\\`）

授業の方法 (Form of participation):
対面（Onsite）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査 <https://example.ac.jp/qa/%5Bx%5D(y)>

レベル (Level):
- e\\-Learning Level\\_1: A\\+

証明書 (Certification):
\\-\\-\\-

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

/**
 * `&` を含む URL。学修成果のリンク先（`[名前](<URL>)`）では文字参照が効くので、`&` の前に `\` を付ける。
 * 付けないと、`&amp;` は `&` に、`&#64;` は `@` に、`&sol;` は `/` になり、
 * 表示されるリンク先が構造化データの URL と別の URL（別のホスト）になる。
 * 名前の後ろに続ける URL（`<URL>` の自動リンク）では文字参照が効かないので、そのまま書く
 * （docs/storage-rule.md の 6 章）。
 */
const ampersandUrls: NarrativeTestVector = {
  name: "& を含む URL",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      {
        description: { ja: "表形式のデータを集計できる" },
        alignment: {
          type: ["Alignment"],
          targetName: "クエリのある URL",
          targetUrl: "https://example.org/skills?a=1&b=2",
        },
      },
      {
        description: { ja: "表形式のデータを可視化できる" },
        alignment: {
          type: ["Alignment"],
          targetName: "文字参照の形のある URL",
          targetUrl: "https://example.org/skills?a=1&amp;b=2",
        },
      },
      {
        description: { ja: "統計手法を適用する" },
        alignment: {
          type: ["Alignment"],
          targetName: "ホストに文字参照の形のある URL",
          targetUrl: "https://evil.example&sol;.skills.example.jp/",
        },
      },
      {
        description: { ja: "分析の結果を説明できる" },
        alignment: {
          type: ["Alignment"],
          targetName: "数値の文字参照の形のある URL",
          targetUrl: "https://trusted.example&#64;evil.example/",
        },
      },
    ],
    participation: { mode: "onsite" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: {
      internal: { name: { ja: "教務委員会による審査" }, url: "https://example.ac.jp/qa?a=1&amp;b=2" },
    },
    recognitions: [{ kind: "none" }],
    prerequisites: [
      {
        description: { ja: "統計学の基礎知識" },
        url: "https://trusted.example&#64;evil.example/",
      },
    ],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる [クエリのある URL](<https://example.org/skills?a=1\\&b=2>)
- 表形式のデータを可視化できる [文字参照の形のある URL](<https://example.org/skills?a=1\\&amp;b=2>)
- 統計手法を適用する [ホストに文字参照の形のある URL](<https://evil.example\\&sol;.skills.example.jp/>)
- 分析の結果を説明できる [数値の文字参照の形のある URL](<https://trusted.example\\&#64;evil.example/>)

授業の方法 (Form of participation):
対面（Onsite）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査 <https://example.ac.jp/qa?a=1&amp;b=2>

単位/その他認定 (Credit/Other recognition):
- なし（None）

(受講)前提条件 (Prerequisites needed to enroll):
- 統計学の基礎知識 <https://trusted.example&#64;evil.example/>`,
};

/**
 * 先頭と末尾に空白のある値。値の先頭と末尾に続く空白（4 章の空白。全角の空白などを含む）は、
 * 1 文字ずつ 10 進の文字参照（U+0020 は `&#32;`、U+3000 は `&#12288;`、U+00A0 は `&#160;`）にする。
 * 箇条書きの中身がコードブロックにならず、表示で空白が消えない。値の中ほどの空白はそのまま書く
 * （docs/storage-rule.md の 6 章）。
 */
const edgeSpaces: NarrativeTestVector = {
  name: "先頭と末尾に空白のある値",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      { description: { ja: "    統計手法を適用する" } },
      { description: { ja: "データを集計する  ", en: " Aggregate data" } },
    ],
    participation: { mode: "online", description: { ja: "\u3000毎週 課題を提出する\u3000" } },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam", description: { ja: "  筆記試験 " } }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    levels: [{ framework: " EQF", value: "6  " }],
    certification: { ja: "  修了証 (デジタル)  " },
    recognitions: [{ kind: "credit", scheme: " UCTS ", amount: 2 }],
    prerequisites: [
      { description: { ja: "     統計学の基礎知識" }, url: "https://example.ac.jp/courses/stat-101" },
    ],
    stackableInto: [{ name: { ja: "\u00a0データ サイエンス \u00a0" } }],
  },
  narrative: `学修成果 (Learning Outcomes):
- &#32;&#32;&#32;&#32;統計手法を適用する
- データを集計する&#32;&#32;（&#32;Aggregate data）

授業の方法 (Form of participation):
オンライン（Online）
&#12288;毎週 課題を提出する&#12288;

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）: &#32;&#32;筆記試験&#32;

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

レベル (Level):
- &#32;EQF: 6&#32;&#32;

証明書 (Certification):
&#32;&#32;修了証 \\(デジタル\\)&#32;&#32;

単位/その他認定 (Credit/Other recognition):
- 単位（Credit）: &#32;UCTS&#32; 2

(受講)前提条件 (Prerequisites needed to enroll):
- &#32;&#32;&#32;&#32;&#32;統計学の基礎知識 <https://example.ac.jp/courses/stat-101>

積み上げ可能性 (Stackability):
- &#160;データ サイエンス&#32;&#160;`,
};

/**
 * 地域や文字の付いた言語タグ。日本語か英語かは、言語の部分（最初の `-` の前、大文字小文字を無視）で
 * 判定する。同じ順位の中は言語タグの文字コードの順。授業言語の名前も言語の部分で引く
 * （docs/storage-rule.md の 6 章）。
 */
const regionalTags: NarrativeTestVector = {
  name: "地域付きの言語タグ",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [
      { description: { "en-US": "Apply statistical methods", "ja-JP": "統計手法を適用する" } },
      {
        description: {
          "fr-CA": "Agréger des données",
          "en-US": "Aggregate data (US)",
          "en-GB": "Aggregate data (UK)",
          ja: "データを集計する",
        },
      },
    ],
    languages: ["ja-JP", "en-US", "zh-Hant", "fr-CA"],
    participation: { mode: "online" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { "JA-jp": "教務委員会による審査" } } },
    certification: { fr: "Certificat numérique", "EN-gb": "Digital certificate" },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 統計手法を適用する（Apply statistical methods）
- データを集計する（Aggregate data \\(UK\\) / Aggregate data \\(US\\) / Agréger des données）

授業言語 (Language):
日本語（Japanese）、英語（English）、中国語（Chinese）、fr-CA

授業の方法 (Form of participation):
オンライン（Online）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

証明書 (Certification):
Digital certificate（Certificat numérique）

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

/**
 * 言語の部分が同じ授業言語。同じ名前が並ばないよう、名前に言語タグを書かれたとおりに添える。
 * 言語の部分が重ならない言語（ここでは英語）は、タグを添えない（docs/storage-rule.md の 6 章）。
 */
const sameLanguageTags: NarrativeTestVector = {
  name: "言語の部分が同じ授業言語",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    languages: ["ja", "ja-JP", "en", "zh-Hans", "zh-Hant", "fr", "fr-CA"],
    participation: { mode: "online" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業言語 (Language):
日本語（Japanese, ja）、日本語（Japanese, ja-JP）、英語（English）、中国語（Chinese, zh-Hans）、中国語（Chinese, zh-Hant）、fr、fr-CA

授業の方法 (Form of participation):
オンライン（Online）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

/** 小数と上限。小数は 0.25 の倍数、上限は 100000（docs/storage-rule.md の 4 章） */
const numbers: NarrativeTestVector = {
  name: "小数と上限の数値",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    participation: { mode: "online", timing: "asynchronous" },
    learnerEffort: { totalHours: 100000, contactHours: 0.75 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [
      { kind: "credit", scheme: "UCTS", amount: 0.5 },
      { kind: "continuingEducation", scheme: "PDU", amount: 22.25 },
      { kind: "other", scheme: "サンプル認定", amount: 100000 },
    ],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業の方法 (Form of participation):
オンライン、非同期（Online, asynchronous）

学習量（総学習時間） (Learner effort):
100000 時間、うち授業時間 0.75 時間（100000 hours, including 0.75 contact hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- 単位（Credit）: UCTS 0.5
- 継続教育ポイント（Continuing education）: PDU 22.25
- その他の認定（Other recognition）: サンプル認定 100000`,
};

/**
 * JSON での数値の書き方が違っても、同じ値なら同じ文章になる。
 * `90.0` は `90`、`10.50` は `10.5`、`1.5e1` は `15` と書く（docs/storage-rule.md の 6 章）。
 */
const jsonNumbers: NarrativeTestVector = {
  name: "JSON での数値の書き方",
  descriptorsJson: `{
  "type": ["MicroCredentialDescriptors"],
  "learningOutcomes": [{ "description": { "ja": "表形式のデータを集計できる" } }],
  "participation": { "mode": "onsite" },
  "learnerEffort": { "totalHours": 90.0, "contactHours": 10.50 },
  "assessments": [{ "method": "exam" }],
  "qualityAssurance": { "internal": { "name": { "ja": "教務委員会による審査" } } },
  "recognitions": [
    { "kind": "credit", "scheme": "UCTS", "amount": 2.0 },
    { "kind": "continuingEducation", "scheme": "PDU", "amount": 1.5e1 }
  ]
}`,
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    participation: { mode: "onsite" },
    learnerEffort: { totalHours: 90, contactHours: 10.5 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [
      { kind: "credit", scheme: "UCTS", amount: 2 },
      { kind: "continuingEducation", scheme: "PDU", amount: 15 },
    ],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業の方法 (Form of participation):
対面（Onsite）

学習量（総学習時間） (Learner effort):
90 時間、うち授業時間 10.5 時間（90 hours, including 10.5 contact hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- 単位（Credit）: UCTS 2
- 継続教育ポイント（Continuing education）: PDU 15`,
};

/**
 * 評価の方法の 9 区分すべてを、語彙の順に並べる。授業の方法は、対面で時間の区分のある形
 * （`対面、同期（Onsite, synchronous）`）。
 */
const allAssessments: NarrativeTestVector = {
  name: "評価の方法の 9 区分と、対面で同期の授業",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    participation: { mode: "onsite", timing: "synchronous" },
    learnerEffort: { totalHours: 30, contactHours: 20 },
    assessments: [
      { method: "exam" },
      { method: "assignment" },
      { method: "project" },
      { method: "practical" },
      { method: "portfolio" },
      { method: "observation" },
      { method: "self-assessment", description: { ja: "振り返りシートを提出する" } },
      { method: "peer-assessment" },
      { method: "other", description: { ja: "口頭での発表" } },
    ],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業の方法 (Form of participation):
対面、同期（Onsite, synchronous）

学習量（総学習時間） (Learner effort):
30 時間、うち授業時間 20 時間（30 hours, including 20 contact hours）

評価の方法 (Type of assessment):
- 試験（Exam）
- 課題・レポート（Assignment）
- プロジェクト・成果物（Project）
- 実技（Practical）
- ポートフォリオ（Portfolio）
- 行動の観察（Observation）
- 自己評価（Self-assessment）: 振り返りシートを提出する
- 相互評価（Peer assessment）
- その他（Other）: 口頭での発表

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

/**
 * 授業言語の韓国語と、時間の区分の無い併用の授業（`対面とオンラインの併用（Hybrid）`）。
 * 授業言語は書かれた順に並べる。
 */
const koreanHybrid: NarrativeTestVector = {
  name: "授業言語に韓国語、時間の区分の無い併用の授業",
  descriptors: {
    type: ["MicroCredentialDescriptors"],
    learningOutcomes: [{ description: { ja: "表形式のデータを集計できる" } }],
    languages: ["ko", "ja"],
    participation: { mode: "hybrid" },
    learnerEffort: { totalHours: 10 },
    assessments: [{ method: "exam" }],
    qualityAssurance: { internal: { name: { ja: "教務委員会による審査" } } },
    recognitions: [{ kind: "none" }],
  },
  narrative: `学修成果 (Learning Outcomes):
- 表形式のデータを集計できる

授業言語 (Language):
韓国語（Korean）、日本語（Japanese）

授業の方法 (Form of participation):
対面とオンラインの併用（Hybrid）

学習量（総学習時間） (Learner effort):
10 時間（10 hours）

評価の方法 (Type of assessment):
- 試験（Exam）

質保証 (Type of quality assurance):
- 内部質保証（Internal）: 教務委員会による審査

単位/その他認定 (Credit/Other recognition):
- なし（None）`,
};

export const narrativeTestVectors: readonly NarrativeTestVector[] = [
  example,
  minimal,
  full,
  escaping,
  ampersandUrls,
  edgeSpaces,
  regionalTags,
  sameLanguageTags,
  numbers,
  jsonNumbers,
  allAssessments,
  koreanHybrid,
];
