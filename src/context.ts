import { VOCAB_URL } from "./rule.ts";

/**
 * このルールの JSON-LD コンテキスト。
 *
 * 足す項目名は microCredentialDescriptors の 1 つだけで、その中で使う項目名は
 * すべて「この項目の中だけで効く定義」（プロパティに付けたコンテキスト）に入れている。
 *
 * - VC 2.0 と OB 3.0 のコンテキストは、name、description、url などの再定義を禁じている。
 *   ただし JSON-LD 1.1 では、プロパティに付けたコンテキストの中に限って再定義できる。
 *   これを使い、name と description を「言語タグをキーにしたテキスト」として定義し直している。
 * - プロパティに付けたコンテキストは入れ子の中まで効くので、
 *   learningOutcomes の要素や participation の中でも同じ定義が使える。
 * - 配列は、コンテナを付けず、順序の無い集合として定義している（@list にしない）。
 *   @list（RDF のリスト）にすると、要素がオブジェクトの配列は、互いに見分けのつかない空白ノード（リストの節）の
 *   連なりになり、要素が 4 つ以上で、JSON-LD の処理系の既定の上限
 *   （jsonld.js が使う rdf-canonize の maxWorkFactor: 1）のまま RDF の正規化が止まる。
 *   正規化は署名の前処理なので、署名も検証もできなくなる。
 * - 集合なので、配列の順は署名の対象に入らない。文章にしたときの順（表示の順）は、署名される
 *   criteria.narrative が固定し、validateBadge() が文章と構造化データの一致を確かめる。
 *   同じ文字列を重ねると RDF で 1 つに畳まれるので、どの配列も、同じ内容の要素を重ねて書けない（withoutDuplicateItems()）。
 */

const term = (name: string): string => `${VOCAB_URL}${name}`;

const XSD_ANY_URI = "http://www.w3.org/2001/XMLSchema#anyURI";

export const jsonLdContext = {
  "@context": {
    "@version": 1.1,
    "@protected": true,
    microCredentialDescriptors: {
      "@id": term("microCredentialDescriptors"),
      "@context": {
        MicroCredentialDescriptors: term("MicroCredentialDescriptors"),

        // テキスト（言語タグをキーにしたオブジェクト）と URL
        description: { "@id": "https://schema.org/description", "@container": "@language" },
        name: { "@id": "https://schema.org/name", "@container": "@language" },
        url: { "@id": "https://schema.org/url", "@type": XSD_ANY_URI },

        // 学修成果。alignment は OB 3.0 の定義をそのまま使う
        learningOutcomes: term("learningOutcomes"),

        // 授業言語
        languages: term("languages"),

        // 授業の方法
        participation: term("participation"),
        mode: term("mode"),
        timing: term("timing"),

        // 学習量
        learnerEffort: term("learnerEffort"),
        totalHours: term("totalHours"),
        contactHours: term("contactHours"),

        // 評価の方法
        assessments: term("assessments"),
        method: term("method"),

        // 質保証
        qualityAssurance: term("qualityAssurance"),
        internal: term("internal"),
        external: term("external"),

        // レベル
        levels: term("levels"),
        framework: term("framework"),
        value: term("value"),

        // 証明書
        certification: { "@id": term("certification"), "@container": "@language" },

        // 単位／その他の認定
        recognitions: term("recognitions"),
        kind: term("kind"),
        scheme: term("scheme"),
        amount: term("amount"),

        // 前提条件、積み上げ可能性
        prerequisites: term("prerequisites"),
        stackableInto: term("stackableInto"),
      },
    },
  },
} as const;
