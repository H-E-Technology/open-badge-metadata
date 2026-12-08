import { HtmlRenderer, Parser, type Node, type NodeType } from "commonmark";
import { describe, expect, it } from "vitest";
import {
  microCredentialProfile,
  narrativeTestVectors,
  toCriteriaNarrative,
  validateMetadata,
  type MicroCredentialDescriptors,
} from "../src/index.ts";
import { minimalDescriptors } from "./fixtures.ts";

/**
 * criteria.narrative を CommonMark の処理系（commonmark.js）で読み、
 * 書かれた文字のまま表示されるか（docs/storage-rule.md の 6 章）を確かめる。
 */

const parse = (markdown: string): Node => new Parser().parse(markdown);
const toHtml = (markdown: string): string => new HtmlRenderer().render(parse(markdown));

/** 文章に出てよい要素。見出し、コードブロック、強調、HTML などは、値から作られてはいけない */
const ALLOWED_NODES: ReadonlySet<NodeType> = new Set([
  "document",
  "paragraph",
  "list",
  "item",
  "text",
  "softbreak",
  "link",
]);

/** 文章の中の要素の種類 */
function nodeTypes(root: Node): Set<NodeType> {
  const types = new Set<NodeType>();
  const walker = root.walker();
  for (let event = walker.next(); event !== null; event = walker.next()) {
    if (event.entering) types.add(event.node.type);
  }
  return types;
}

/** 表示される文字。段落と改行の区切りは改行にする */
function plainText(root: Node): string {
  let text = "";
  const walker = root.walker();
  for (let event = walker.next(); event !== null; event = walker.next()) {
    const { node, entering } = event;
    if (entering && node.type === "text") text += node.literal ?? "";
    if (entering && node.type === "softbreak") text += "\n";
    if (!entering && node.type === "paragraph") text += "\n";
  }
  return text;
}

/** 構造化データの中の、文章に入るテキストの値（多言語テキストの各値、targetName、framework、value、scheme） */
function textValues(d: MicroCredentialDescriptors): string[] {
  const localized = [
    ...d.learningOutcomes.map((o) => o.description),
    d.participation.description,
    d.learnerEffort.description,
    ...d.assessments.map((a) => a.description),
    d.qualityAssurance.internal.name,
    ...(d.qualityAssurance.external ?? []).map((e) => e.name),
    d.certification,
    ...d.recognitions.map((r) => r.description),
    ...(d.prerequisites ?? []).map((p) => p.description),
    ...(d.stackableInto ?? []).map((s) => s.name),
  ];
  return [
    ...localized.flatMap((t) => (t === undefined ? [] : Object.values(t))),
    ...d.learningOutcomes.flatMap((o) => (o.alignment === undefined ? [] : [o.alignment.targetName])),
    ...(d.levels ?? []).flatMap((l) => [l.framework, l.value]),
    ...d.recognitions.flatMap((r) => (r.scheme === undefined ? [] : [r.scheme])),
  ];
}

/** 文章を CommonMark で読み、決まった要素だけで、テキストの値が書かれた文字のまま表示されることを確かめる */
function expectRenderedAsWritten(d: MicroCredentialDescriptors): void {
  const root = parse(toCriteriaNarrative(d));
  expect([...nodeTypes(root)].filter((t) => !ALLOWED_NODES.has(t))).toEqual([]);
  const text = plainText(root);
  for (const value of textValues(d)) expect(text).toContain(value);
}

describe("criteria.narrative を CommonMark で表示する", () => {
  it.each(narrativeTestVectors.map((v) => [v.name, v] as const))(
    "照合用データ「%s」の文章は、テキストの値が書かれた文字のまま表示される",
    (_, vector) => {
      expectRenderedAsWritten(vector.descriptors);
    },
  );

  it("先頭に空白が 4 つある学修成果は、コードブロックにならず、空白も消えない", () => {
    const descriptors: MicroCredentialDescriptors = {
      ...minimalDescriptors,
      learningOutcomes: [{ description: { ja: "    統計手法を適用する" } }],
    };
    expect(validateMetadata(microCredentialProfile, descriptors).success).toBe(true);
    expect(toHtml(toCriteriaNarrative(descriptors))).toContain(
      "<ul>\n<li>    統計手法を適用する</li>\n</ul>",
    );
  });

  /** 値が行の先頭、行の途中、行の末尾に入る記述子 */
  const placements: ReadonlyArray<
    readonly [name: string, place: (value: string) => Partial<MicroCredentialDescriptors>]
  > = [
    ["学修成果", (v) => ({ learningOutcomes: [{ description: { ja: v } }] })],
    ["学修成果の 2 つ目の言語", (v) => ({ learningOutcomes: [{ description: { ja: "a", en: v } }] })],
    [
      "学修成果のリンクの文字",
      (v) => ({
        learningOutcomes: [
          {
            description: { ja: "a" },
            alignment: { type: ["Alignment"], targetName: v, targetUrl: "https://example.org/a" },
          },
        ],
      }),
    ],
    ["授業の方法の説明", (v) => ({ participation: { mode: "onsite", description: { ja: v } } })],
    ["学習量の説明", (v) => ({ learnerEffort: { totalHours: 10, description: { ja: v } } })],
    ["評価の方法の説明", (v) => ({ assessments: [{ method: "exam", description: { ja: v } }] })],
    ["質保証の名前", (v) => ({ qualityAssurance: { internal: { name: { ja: v } } } })],
    ["レベルの枠組みと値", (v) => ({ levels: [{ framework: v, value: v }] })],
    ["証明書", (v) => ({ certification: { ja: v } })],
    ["認定の制度名", (v) => ({ recognitions: [{ kind: "credit", scheme: v, amount: 2 }] })],
    ["認定の説明", (v) => ({ recognitions: [{ kind: "other", description: { ja: v } }] })],
    ["前提条件", (v) => ({ prerequisites: [{ description: { ja: v } }] })],
    [
      "前提条件（URL あり）",
      (v) => ({ prerequisites: [{ description: { ja: v }, url: "https://example.org/a" }] }),
    ],
    ["積み上げ可能性", (v) => ({ stackableInto: [{ name: { ja: v } }] })],
  ];

  /** 4 章の空白（U+0020、ノーブレークスペース、全角の空白、U+FEFF など）を前後に付けた値 */
  const spacedValues = [
    ...[1, 3, 4, 5, 8].flatMap((n) => [
      `${" ".repeat(n)}統計`,
      `統計${" ".repeat(n)}`,
      `${" ".repeat(n)}統計 \\# ${" ".repeat(n)}`,
    ]),
    "　統計　",
    "  　    統計  ﻿",
    " ​    統計",
  ];

  it.each(placements.flatMap(([name, place]) => spacedValues.map((v) => [name, v, place] as const)))(
    "%s が %j でも、コードブロックにならず、空白も消えない",
    (_, value, place) => {
      const descriptors = { ...minimalDescriptors, ...place(value) };
      const result = validateMetadata(microCredentialProfile, descriptors);
      expect(result.success ? [] : result.issues).toEqual([]);
      expectRenderedAsWritten(descriptors);
    },
  );
});
