import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  CountryCode,
  HTTP_URL_PATTERN,
  LanguageTag,
  ORGANIZATION_ID_PATTERN,
  TEXT_VALUE_PATTERN,
  profiles,
  toCredentialJsonSchema,
  toJsonSchema,
} from "../src/index.ts";
import { MULTILINE_TEXT_PATTERN } from "../src/common.ts";
import {
  ISO_DATE_PATTERN,
  ISO_DATE_TIME_OFFSET_PATTERN,
  PATTERN_END,
  SPACE_CHARS,
} from "../src/pattern.ts";

/*
 * 配信する JSON Schema（schema.json と dist/schemas/*.json）の pattern が、ECMAScript の正規表現
 * （u フラグの有無とも）と Python の re（re.search）で同じ結果になることを確かめる
 * （docs/storage-rule.md の 5 章「JSON Schema の読み込み方」）。
 * Python が無い手元では Python の部分を飛ばす。CI では必ず当てる。
 */

/** JSON Schema の中の pattern をすべて集める */
function collectPatterns(value: unknown, found: Set<string>): Set<string> {
  if (Array.isArray(value)) {
    for (const v of value) collectPatterns(v, found);
  } else if (value !== null && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "pattern" && typeof v === "string") found.add(v);
      else collectPatterns(v, found);
    }
  }
  return found;
}

const patterns = [
  ...collectPatterns(
    [toCredentialJsonSchema(), ...profiles.map((p) => toJsonSchema(p))],
    new Set(),
  ),
];

/** 当てる値の元（どれかの pattern に合う値） */
const baseValues = [
  "foo",
  "日本語の名前",
  "😀",
  "a b",
  "https://a.example/x",
  "http://[::1]:8080/a?b=1#c",
  "https://192.168.0.1/a@b",
  "did:web:example.com",
  "urn:example:abc",
  "ext:Level",
  "ja",
  "zh-Hant",
  "JP",
  "2025-04-01",
  "2024-02-29",
  "2025-04-01T00:00:00Z",
  "2025-04-01T09:00:00.5+09:00",
];

/** 正規表現の読み方の違いが出る文字 */
const lineEnds = ["\n", "\r\n", "\r", "\u0085", "\u2028", "\u2029"];
const spaces = [" ", "\t", "\u000b", "\u000c", "\u00a0", "\u1680", "\u2000", "\u200a", "\u202f", "\u205f", "\u3000", "\ufeff"];
/** ECMAScript の \s に入らないが、ほかの正規表現の \s に入る文字（U+001C〜U+001F、U+0085、U+180E） */
const notEcmaSpaces = ["\u001c", "\u001f", "\u0085", "\u180e"];
const toFullWidthDigits = (v: string) =>
  v.replace(/[0-9]/g, (d) => String.fromCharCode(0xff10 + Number(d)));

const samples = [
  ...new Set([
    ...baseValues,
    ...baseValues.flatMap((v) => [
      ...lineEnds.flatMap((e) => [v + e, e + v]),
      ...spaces.map((s) => v + s),
      toFullWidthDigits(v),
      v.replace(/[0-9]/g, "\u0663"), // アラビア・インド数字
    ]),
    ...spaces,
    ...notEcmaSpaces,
    ...lineEnds,
    "",
    "\ufeff\ufeff",
    "\u3000a",
    "\u3000\n",
    "\ud800",
    "a\udc00",
    "😀\ud800",
    "\u200b",
    "\u2800",
    "a\u0000b",
    "\u202eFDP.exe",
    "a\u2066b",
    "1 行目\n2 行目",
  ]),
];

/** Python の re.search で、各 pattern に各値が合うか */
function pythonSearch(): boolean[][] | undefined {
  const script = [
    "import json, re, sys",
    "data = json.loads(sys.stdin.buffer.read().decode('utf-8'))",
    "compiled = [re.compile(p) for p in data['patterns']]",
    "print(json.dumps([[p.search(s) is not None for s in data['samples']] for p in compiled]))",
  ].join("\n");
  const result = spawnSync("python3", ["-W", "error", "-c", script], {
    input: JSON.stringify({ patterns, samples }),
    encoding: "utf8",
  });
  if (result.error) return undefined;
  if (result.status !== 0) throw new Error(`python3 が失敗しました: ${result.stderr}`);
  return JSON.parse(result.stdout) as boolean[][];
}

const python = pythonSearch();
// CI（ubuntu-latest）には python3 があるので、必ず当てる
if (python === undefined && process.env.CI) throw new Error("python3 が見つかりません");

const show = (s: string) => JSON.stringify(s);

describe("配信する JSON Schema の pattern", () => {
  it("pattern を集められている（テキスト、URL、組織の識別子、言語タグ、国コード、日付、日時、名前）", () => {
    expect(patterns.length).toBeGreaterThanOrEqual(8);
  });

  it("どの pattern にも、合う値が当てる値の中にある", () => {
    for (const p of patterns) {
      expect(samples.some((s) => new RegExp(p).test(s)), p).toBe(true);
    }
  });

  it("$、\\d、\\s、\\S、\\w を使わない（値の終わりは (?![\\s\\S])）", () => {
    for (const p of patterns) {
      const rest = p.replaceAll(PATTERN_END, "");
      expect(rest, p).not.toMatch(/\\[dDsSwW]/);
      // 文字クラスの外の $（後ろが | か ) か pattern の終わり）
      expect(rest, p).not.toMatch(/\$(?:[|)]|$)/);
    }
  });

  it("ECMAScript では、u フラグの有無で結果が変わらない", () => {
    for (const p of patterns) {
      const withU = new RegExp(p, "u");
      const withoutU = new RegExp(p);
      for (const s of samples) {
        expect(withU.test(s), `${p} ${show(s)}`).toBe(withoutU.test(s));
      }
    }
  });

  it.skipIf(python === undefined)("Python の re.search でも、ECMAScript と同じ結果になる", () => {
    const mismatches: string[] = [];
    patterns.forEach((p, i) => {
      const re = new RegExp(p, "u");
      samples.forEach((s, j) => {
        if (python?.[i]?.[j] !== re.test(s)) mismatches.push(`${p.slice(0, 40)}… ${show(s)}`);
      });
    });
    expect(mismatches).toEqual([]);
  });

  it.skipIf(python === undefined)(
    "Python の re.search で、末尾の改行、全角数字、U+FEFF だけの値を落とす",
    () => {
      const jsonSchemaPattern = (schema: z.ZodType) =>
        (z.toJSONSchema(schema) as { pattern: string }).pattern;
      const cases: [pattern: string, value: string][] = [
        [TEXT_VALUE_PATTERN.source, "foo\n"],
        [TEXT_VALUE_PATTERN.source, "foo\r\n"],
        [TEXT_VALUE_PATTERN.source, "\ufeff"],
        [TEXT_VALUE_PATTERN.source, "\u3000"],
        [HTTP_URL_PATTERN.source, "https://a.example/x\n"],
        [ORGANIZATION_ID_PATTERN.source, "did:web:example.com\n"],
        [jsonSchemaPattern(LanguageTag), "ja\n"],
        [jsonSchemaPattern(CountryCode), "JP\n"],
        [ISO_DATE_PATTERN, "2025-04-01\n"],
        [ISO_DATE_PATTERN, toFullWidthDigits("2025-04-01")],
        [ISO_DATE_TIME_OFFSET_PATTERN, "2025-04-01T00:00:00Z\n"],
        [ISO_DATE_TIME_OFFSET_PATTERN, toFullWidthDigits("2025-04-01T00:00:00Z")],
        // 発行機関の名前、名称、内容（複数行のテキスト）
        [MULTILINE_TEXT_PATTERN.source, "\ufeff"],
        [MULTILINE_TEXT_PATTERN.source, "\u3000\n"],
        [MULTILINE_TEXT_PATTERN.source, "\u0085"],
      ];
      for (const [pattern, value] of cases) {
        const i = patterns.indexOf(pattern);
        const j = samples.indexOf(value);
        expect(i, pattern).toBeGreaterThanOrEqual(0);
        expect(j, show(value)).toBeGreaterThanOrEqual(0);
        expect(python?.[i]?.[j], `${pattern.slice(0, 40)}… ${show(value)}`).toBe(false);
      }
    },
  );
});

describe("pattern の部品", () => {
  it("SPACE_CHARS とタブ、LF、VT、FF、CR、U+2028、U+2029 は、ECMAScript の \\s と同じ文字に合う（すべての符号位置）", () => {
    const ecma = /^\s$/u;
    const listed = new RegExp(`^[\\x09-\\x0d\\u2028\\u2029${SPACE_CHARS}]$`, "u");
    const space = new RegExp(`^[${SPACE_CHARS}]$`, "u");
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      const c = String.fromCodePoint(cp);
      if (listed.test(c) !== ecma.test(c)) throw new Error(`U+${cp.toString(16)} が合いません`);
      // SPACE_CHARS は、そのうち改行と制御文字でないもの
      const control = cp <= 0x1f || cp === 0x2028 || cp === 0x2029;
      if (space.test(c) !== (ecma.test(c) && !control)) {
        throw new Error(`U+${cp.toString(16)} が SPACE_CHARS で合いません`);
      }
    }
  });

  it("ISO_DATE_PATTERN は、z.iso.date() と同じ値に合う", () => {
    const zodDate = z.iso.date();
    const pattern = new RegExp(ISO_DATE_PATTERN);
    const years = [0, 4, 100, 200, 400, 1600, 1700, 1896, 1900, 2000, 2023, 2024, 2100, 2400, 9996, 9999];
    for (const y of years) {
      for (let m = 0; m <= 13; m++) {
        for (let d = 0; d <= 32; d++) {
          const pad = (n: number, w: number) => String(n).padStart(w, "0");
          const value = `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
          expect(pattern.test(value), value).toBe(zodDate.safeParse(value).success);
        }
      }
    }
  });

  it("ISO_DATE_TIME_OFFSET_PATTERN は、z.iso.datetime({ offset: true }) と同じ値に合う", () => {
    const zodDateTime = z.iso.datetime({ offset: true });
    const pattern = new RegExp(ISO_DATE_TIME_OFFSET_PATTERN);
    const dates = ["2025-04-01", "2024-02-29", "2023-02-29", "2025-13-01"];
    const times = ["00:00:00", "23:59:59", "24:00:00", "23:60:00", "23:59:60", "09:00", "9:00:00"];
    const fractions = ["", ".5", ".123456789", "."];
    const zones = ["Z", "z", "+09:00", "-23:59", "+24:00", "+0900", "+09", ""];
    for (const date of dates) {
      for (const sep of ["T", "t", " "]) {
        for (const time of times) {
          for (const fraction of fractions) {
            for (const zone of zones) {
              const value = `${date}${sep}${time}${fraction}${zone}`;
              expect(pattern.test(value), value).toBe(zodDateTime.safeParse(value).success);
            }
          }
        }
      }
    }
  });
});
