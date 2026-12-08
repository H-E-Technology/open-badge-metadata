/**
 * JSON Schema の `pattern` に出す正規表現の部品（docs/storage-rule.md の 5 章「JSON Schema の読み込み方」）。
 *
 * JSON Schema の仕様は `pattern` を ECMA-262 の正規表現として読むよう求めているが、多くの検証ツールは
 * 自分の言語の正規表現をそのまま使う。このルールの `pattern` は、ECMAScript（u フラグの有無とも）と
 * Python の re（`re.search`）で同じ結果になるよう、次の書き方をしない。
 * - `$`: Python では末尾の改行 1 つの前、Java では末尾の行末（`\n`、`\r\n`、`\r` など）の前にも合う。
 *   値の終わりは PATTERN_END で書く。
 * - `\d`、`\s`、`\S`、`\w`: 合う文字が言語ごとに違う（Python の `\d` は全角数字に合い、Python の `\s` には
 *   U+FEFF が入らない）。`[0-9]` や、文字を並べた形で書く。
 */

/**
 * 値の終わり（後ろに文字が無い）。`$` の代わりに使う。
 * `[\s\S]` は、どの正規表現でも、すべての文字に合う。
 */
export const PATTERN_END = "(?![\\s\\S])";

/**
 * ECMAScript の正規表現の `\s` のうち、改行と制御文字でないもの（空白、ノーブレークスペース、
 * Unicode の空白（Zs）、U+FEFF）。
 * Unicode の版で `\s` が変わっても、この並びは変わらない。
 */
export const SPACE_CHARS = " \\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000\\ufeff";

/**
 * ECMAScript の正規表現の `\s` と同じ文字の並び（タブ、LF、VT、FF、CR、U+2028、U+2029 と SPACE_CHARS）。
 * `\v` は Java では別の意味になるので、`\x09-\x0d` で書く。
 */
export const WHITESPACE_CHARS = `\\x09-\\x0d\\u2028\\u2029${SPACE_CHARS}`;

/** 日付（YYYY-MM-DD）。zod の z.iso.date() と同じ値に合う（うるう年の 2 月 29 日を含む） */
const DATE = [
  "(?:(?:[0-9]{2}(?:[2468][048]|[13579][26]|0[48])|(?:[02468][048]|[13579][26])00)-02-29",
  "|[0-9]{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12][0-9]|3[01])",
  "|(?:0[469]|11)-(?:0[1-9]|[12][0-9]|30)",
  "|02-(?:0[1-9]|1[0-9]|2[0-8])))",
].join("");

/** z.iso.date() の値に合う pattern（JSON Schema に出す） */
export const ISO_DATE_PATTERN = `^${DATE}${PATTERN_END}`;

/**
 * タイムゾーン付きの日時に合う pattern（JSON Schema に出す）。
 * zod の z.iso.datetime({ offset: true }) と同じ値に合う。
 */
export const ISO_DATE_TIME_OFFSET_PATTERN = `^${DATE}T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\.[0-9]+)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])${PATTERN_END}`;
