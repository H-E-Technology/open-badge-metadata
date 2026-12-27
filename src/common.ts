import { z } from "zod";
import { ISO_DATE_PATTERN, PATTERN_END, SPACE_CHARS } from "./pattern.ts";

/** 複数のプロファイルで使う部品 */

/** BCP 47 の言語タグ（"ja", "en", "zh-Hant" など） */
export const LanguageTag = z
  .string()
  .regex(
    new RegExp(`^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*${PATTERN_END}`),
    "BCP 47 の言語タグで書いてください",
  )
  .describe("BCP 47 の言語タグ");

/** 大文字小文字を無視して同じになる値が 2 つ以上あるか。言語タグは大文字小文字を区別しない（BCP 47） */
export const hasCaseInsensitiveDuplicate = (values: readonly string[]): boolean =>
  new Set(values.map((v) => v.toLowerCase())).size !== values.length;

/**
 * 要素を比べるための形。オブジェクトのキーを小文字にして並べ替え、値はそのまま残す。
 * テキストのキー（言語タグ）は JSON-LD で処理すると小文字になる（`{ "JA": "…" }` と `{ "ja": "…" }` は同じ値になる）ので、
 * 大文字小文字を無視して比べる。ほかのキーは決まった名前だけ（strictObject）で、大文字小文字だけが違うキーは無い。
 */
function comparableItem(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparableItem);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [key.toLowerCase(), comparableItem(item)] as const)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  }
  return value;
}

/** 同じ内容の要素が 2 つ以上あるか。キーの順と、テキストの言語タグの大文字小文字は無視する（comparableItem()） */
export const hasDuplicateItem = (items: readonly unknown[]): boolean =>
  new Set(items.map((item) => JSON.stringify(comparableItem(item)))).size !== items.length;

/**
 * 配列に、同じ内容の要素を重ねて書けないようにする（docs/storage-rule.md の 4 章）。
 * このルールのコンテキストは配列を順序の無い集合として定義しているので、RDF にすると、
 * 同じ文字列は 1 つに畳まれ、同じ内容のオブジェクトは見分けのつかない空白ノードになる。
 * JSON Schema では uniqueItems で確かめる（キーの順は無視し、テキストの言語タグの大文字小文字は区別する）。
 */
export const withoutDuplicateItems = <T extends z.ZodType<readonly unknown[]>>(schema: T): T =>
  schema
    .refine((items) => !hasDuplicateItem(items), {
      message: "同じ内容の要素を重ねて書かないでください（テキストの言語タグの大文字小文字は区別しません）",
    })
    .meta({ uniqueItems: true })
    .describe(
      "同じ内容の要素を重ねない（キーの順は無視する）。テキストの言語タグの大文字小文字だけが違う要素も重ねない（JSON Schema では、大文字小文字の違いは確かめない）",
    );

/** 改行と制御文字（C0 制御文字、DEL、C1 制御文字）と、Unicode の行区切り（U+2028）・段落区切り（U+2029） */
const LINE_BREAK_OR_CONTROL = "\\x00-\\x1f\\x7f-\\x9f\\u2028\\u2029";

/** サロゲート（U+D800〜U+DFFF）。1 つだけでは文字にならない */
const SURROGATE = "\\ud800-\\udfff";

/** 対になったサロゲート（上位 U+D800〜U+DBFF と下位 U+DC00〜U+DFFF の組）。U+10000 以上の文字（絵文字など） */
const SURROGATE_PAIR = "[\\ud800-\\udbff][\\udc00-\\udfff]";

/**
 * 文字の向きを変える制御のうち、値の後ろの文字まで効くもの（埋め込み・上書き U+202A〜U+202E、
 * 分離 U+2066〜U+2069）。criteria.narrative では値の後ろに URL などが続くので、並びを入れ替えて見せられる
 */
const BIDI_EMBEDDING_OR_ISOLATE = "\\u202a-\\u202e\\u2066-\\u2069";

/**
 * 表示すると何も見えない文字（幅の無い文字、向きの印、異体字セレクタ、空白に見えるハングルの埋め字と点字の空白、
 * 使われなくなった書式の制御、行間注釈の制御、未割り当ての Default_Ignorable_Code_Point など）。
 * U+0000〜U+FFFF の Unicode の Default_Ignorable_Code_Point は、使えない向きの制御（BIDI_EMBEDDING_OR_ISOLATE）と
 * 空白として扱う U+FEFF を除いて、すべてここに入る。
 * 文の中では使える（絵文字の U+200D、アラビア語の向きの印 U+200E・U+200F・U+061C など）が、
 * 見える文字には数えない。U+FEFF は空白（SPACE_CHARS）として扱う。
 */
const INVISIBLE =
  "\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u2060-\\u2065\\u206a-\\u206f\\u2800\\u3164\\ufe00-\\ufe0f\\uffa0\\ufff0-\\ufffb";

/**
 * テキストの値に使える形（docs/storage-rule.md の 4 章）。
 * - 改行と制御文字（LINE_BREAK_OR_CONTROL）を含まない
 * - 値の後ろまで効く文字の向きの制御（BIDI_EMBEDDING_OR_ISOLATE）を含まない
 * - 対になっていないサロゲートを含まない（UTF-8 で書けない文字列は使えない）
 * - 空白でも何も見えない文字（INVISIBLE）でもない文字を 1 つ以上含む（見えない値は使えない）
 * 値は criteria.narrative に 1 行で入るので、改行を許すと偽の見出しや空行を作れてしまう。
 * 前後の空白は取り除かず、書かれたとおりに扱う（criteria.narrative では escapeMarkdown() が文字参照にする）。
 *
 * 先頭の見えない文字、最初の見える文字、残り、の 3 つに分けて読む。先頭の文字（空白と INVISIBLE）と
 * 見える文字は重ならないので、最初の見える文字の位置が 1 つに決まり、
 * 合わない値でも、後戻りは値の長さに比例する回数で終わる。
 * 「見える文字」をどこに当ててもよい書き方（`^[^…]*[^\s…][^…]*$`）は、後戻りが長さの 2 乗に
 * なり、長い値で検証を止められる。
 *
 * JSON Schema の `pattern` にもそのまま出す。検証ツールによって u フラグを付けるもの（Ajv）と
 * 付けないものがあるので、どちらでも同じ結果になる書き方にしている。Python の re でも同じ結果になるよう、
 * `\s` や `$` を使わない（src/pattern.ts）。
 * u フラグがあると U+10000 以上の文字は 1 文字として `[^…]` に合い、
 * u フラグが無いと 2 つのサロゲートの組として SURROGATE_PAIR に合う。
 * 対になっていないサロゲートは、どちらでも合わない。
 */
const NOT_IN_TEXT = `${LINE_BREAK_OR_CONTROL}${BIDI_EMBEDDING_OR_ISOLATE}`;
const LEADING_INVISIBLE_CHAR = `[${SPACE_CHARS}${INVISIBLE}]`;
const VISIBLE_TEXT_CHAR = `(?:[^${NOT_IN_TEXT}${SURROGATE}${SPACE_CHARS}${INVISIBLE}]|${SURROGATE_PAIR})`;
const TEXT_CHAR = `(?:[^${NOT_IN_TEXT}${SURROGATE}]|${SURROGATE_PAIR})`;
export const TEXT_VALUE_PATTERN = new RegExp(
  `^${LEADING_INVISIBLE_CHAR}*${VISIBLE_TEXT_CHAR}${TEXT_CHAR}*${PATTERN_END}`,
);

/**
 * 複数行のテキストで使える改行とタブ（タブ、LF、CR、Unicode の行区切り U+2028・段落区切り U+2029）。
 * OB 3.0 本体の内容（achievement.description）などは複数行になりうるので、使えるままにする。
 * どれも ECMAScript の正規表現の `\s` に入る
 */
const LINE_BREAK_OR_TAB = "\\x09\\x0a\\x0d\\u2028\\u2029";

/** 改行とタブ（LINE_BREAK_OR_TAB）でない制御文字（C0 制御文字、DEL、C1 制御文字。NUL、VT、FF、U+0085 NEL を含む） */
const CONTROL_NOT_LINE_BREAK_OR_TAB = "\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f-\\x9f";

/**
 * 複数行のテキストに使える形（docs/storage-rule.md の 8 章）。OB 3.0 本体の発行機関の名前（issuer.name）、
 * 名称（achievement.name）、内容（achievement.description）に使う。
 * テキストの値（TEXT_VALUE_PATTERN）と同じ決まりで、改行とタブ（LINE_BREAK_OR_TAB）だけを使えるようにしたもの。
 * - 改行とタブでない制御文字（CONTROL_NOT_LINE_BREAK_OR_TAB）を含まない
 * - 値の後ろまで効く文字の向きの制御（BIDI_EMBEDDING_OR_ISOLATE）を含まない
 * - 対になっていないサロゲートを含まない
 * - 空白、改行とタブ、何も見えない文字（INVISIBLE）のどれでもない文字を 1 つ以上含む
 * TEXT_VALUE_PATTERN と同じく、先頭の見えない文字、最初の見える文字、残り、の 3 つに分けて読むので、
 * 合わない値でも、後戻りは値の長さに比例する回数で終わる。
 */
const NOT_IN_MULTILINE_TEXT = `${CONTROL_NOT_LINE_BREAK_OR_TAB}${BIDI_EMBEDDING_OR_ISOLATE}`;
const MULTILINE_LEADING_INVISIBLE_CHAR = `[${LINE_BREAK_OR_TAB}${SPACE_CHARS}${INVISIBLE}]`;
const MULTILINE_VISIBLE_TEXT_CHAR = `(?:[^${NOT_IN_MULTILINE_TEXT}${SURROGATE}${LINE_BREAK_OR_TAB}${SPACE_CHARS}${INVISIBLE}]|${SURROGATE_PAIR})`;
const MULTILINE_TEXT_CHAR = `(?:[^${NOT_IN_MULTILINE_TEXT}${SURROGATE}]|${SURROGATE_PAIR})`;
export const MULTILINE_TEXT_PATTERN = new RegExp(
  `^${MULTILINE_LEADING_INVISIBLE_CHAR}*${MULTILINE_VISIBLE_TEXT_CHAR}${MULTILINE_TEXT_CHAR}*${PATTERN_END}`,
);

/**
 * 1 行のテキストの値。
 * z.string().trim() は値を書き換えるので使わず、値は書き換えずに判定する。
 */
export const TextValue = z
  .string()
  .regex(
    TEXT_VALUE_PATTERN,
    "改行と制御文字、文字の向きを変える制御、対になっていないサロゲートを含めず、空白や見えない文字だけにしないでください",
  )
  .describe(
    "改行と制御文字、値の後ろまで効く文字の向きの制御、対になっていないサロゲートを含まず、空白でも見えない文字でもない文字を 1 つ以上含む文字列",
  );

/** テキストのキーの誤り（言語タグでないキー）の文 */
const LANGUAGE_TAG_KEY_MESSAGE = "テキストのキーは、BCP 47 の言語タグ（ja、en、zh-Hant など）で書いてください";

/**
 * 多言語テキストの形。キーは BCP 47 の言語タグ（"ja", "en" など）。最低 1 言語。
 * 値は 1 行のテキスト（TextValue）。
 * キーは書かれたとおりに扱い、大文字小文字を無視して同じになるキー（"ja" と "JA"）は並べられない。
 */
const LocalizedTextRecord = z
  .record(LanguageTag, TextValue, {
    error: (issue) =>
      issue.code === "invalid_key"
        ? LANGUAGE_TAG_KEY_MESSAGE
        : issue.code === "invalid_type"
          ? 'テキストは、言語タグをキーにしたオブジェクト（例: { "ja": "…", "en": "…" }）で書いてください'
          : undefined,
  })
  // JSON Schema では確かめない（大文字小文字を無視した比較は JSON Schema で書けない）
  .refine((v) => !hasCaseInsensitiveDuplicate(Object.keys(v)), {
    message: "大文字小文字だけが違う言語タグを並べないでください",
  })
  .refine((v) => Object.keys(v).length > 0, { message: "最低 1 言語は必要です" })
  // refine は JSON Schema に出ないので、同じ決まりを JSON Schema の書き方で足す
  .meta({ minProperties: 1 })
  .describe(
    "言語タグをキーにしたテキスト。大文字小文字を無視して同じになるキー（ja と JA など）を並べない（JSON Schema では確かめない）",
  );

/**
 * `__proto__` のキーを断る（テキストのキーは言語タグにする。docs/storage-rule.md の 4 章）。
 * zod の z.record() は、結果のオブジェクトの prototype を書き換えないよう、`__proto__` のキーを確かめずに飛ばして
 * 結果から取り除く。JSON.parse() は `__proto__` を普通のキーとして残すので、そのままでは、言語タグでない
 * `__proto__` のキーを黙って消して通してしまう（JSON Schema は propertyNames の pattern で落とす）。
 * そのため、z.record() の前に、入力のオブジェクトをそのまま見て断る。断ったときは、そのテキストのほかの誤りは出さない。
 *
 * 値は書き換えずに次へ渡す。z.transform() にするのは、入力の型（z.input）を LocalizedTextRecord と同じに保ち、
 * z.toJSONSchema() が入力と出力のどちらの形でも LocalizedTextRecord の JSON Schema を出すようにするため。
 */
const WithoutProtoKey = z.transform((value: z.input<typeof LocalizedTextRecord>, ctx) => {
  if (typeof value === "object" && value !== null && Object.hasOwn(value, "__proto__")) {
    ctx.issues.push({ code: "custom", input: value, path: ["__proto__"], message: LANGUAGE_TAG_KEY_MESSAGE });
  }
  return value;
});

/**
 * 多言語テキスト（LocalizedTextRecord）。`__proto__` のキーを先に断る（WithoutProtoKey）。
 * JSON Schema には LocalizedTextRecord の形がそのまま出る（`__proto__` は propertyNames の pattern で落ちる）。
 */
export const LocalizedText = WithoutProtoKey.pipe(LocalizedTextRecord);
export type LocalizedText = z.infer<typeof LocalizedText>;

/** 数値（時間数、単位やポイントの数）の刻み。小数は .25、.5、.75 だけ */
export const QUANTITY_STEP = 0.25;

/** 数値（時間数、単位やポイントの数）の上限 */
export const QUANTITY_MAX = 100000;

/**
 * 時間数や、単位やポイントの数（docs/storage-rule.md の 4 章）。全プロファイルの数値の項目に使う。
 * 0.25 は 2 進数で正確に表せるので、zod と JSON Schema の multipleOf の結果が揃う
 * （0.1 の刻みは、0.3 などで検証ツールによって結果が割れる）。
 * 刻みと上限があるので、文章に入れるとき指数表記や丸めの誤差が出ない（6 章）。
 */
export const Quantity = z.number().multipleOf(QUANTITY_STEP).max(QUANTITY_MAX);

/** ISO 3166-1 alpha-2 の国コード（"JP" など） */
export const CountryCode = z
  .string()
  .regex(new RegExp(`^[A-Z]{2}${PATTERN_END}`), "ISO 3166-1 alpha-2 の大文字 2 文字で書いてください")
  .describe("ISO 3166-1 alpha-2 の国コード");

/** 日付（YYYY-MM-DD） */
export const IsoDate = z.iso
  .date()
  // zod が JSON Schema に出す pattern は `\d` と `$` を使うので、どの正規表現でも同じに読める形に差し替える
  .meta({ pattern: ISO_DATE_PATTERN })
  .describe("YYYY-MM-DD 形式の日付");

/*
 * RFC 3986 の URI の部品（docs/storage-rule.md の 4 章）。
 * 使える文字は ASCII の英数字と `-._~!$&'()*+,;=:@/?#[]` と `%XX`（XX は 16 進数）だけで、
 * 空白、制御文字、ASCII でない文字、`<`、`>`、`\`、`"`、`{`、`}`、`|`、`^`、`` ` `` は `%XX` で書く。
 * JSON Schema の `pattern` にもそのまま出すので、フラグ（i など）と `$` は使わない（src/pattern.ts）。
 */
const PCT_ENCODED = "%[0-9A-Fa-f]{2}";
/** unreserved と sub-delims（RFC 3986 の 2.2 と 2.3） */
const UNRESERVED_SUB_DELIMS = "A-Za-z0-9\\-._~!$&'()*+,;=";
/** パスの 1 文字（pchar） */
const PCHAR = `(?:[${UNRESERVED_SUB_DELIMS}:@]|${PCT_ENCODED})`;
/** クエリとフラグメントの 1 文字 */
const QUERY_OR_FRAGMENT_CHAR = `(?:[${UNRESERVED_SUB_DELIMS}:@/?]|${PCT_ENCODED})`;
/** `?` のクエリと `#` のフラグメント（どちらも省ける） */
const QUERY_AND_FRAGMENT = `(?:\\?${QUERY_OR_FRAGMENT_CHAR}*)?(?:#${QUERY_OR_FRAGMENT_CHAR}*)?`;
const H16 = "[0-9A-Fa-f]{1,4}";
const DEC_OCTET = "(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])";
const IPV4_ADDRESS = `(?:${DEC_OCTET}\\.){3}${DEC_OCTET}`;
const LS32 = `(?:${H16}:${H16}|${IPV4_ADDRESS})`;
/** IPv6 アドレス（RFC 3986 の 3.2.2） */
const IPV6_ADDRESS = [
  `(?:${H16}:){6}${LS32}`,
  `::(?:${H16}:){5}${LS32}`,
  `(?:${H16})?::(?:${H16}:){4}${LS32}`,
  `(?:(?:${H16}:){0,1}${H16})?::(?:${H16}:){3}${LS32}`,
  `(?:(?:${H16}:){0,2}${H16})?::(?:${H16}:){2}${LS32}`,
  `(?:(?:${H16}:){0,3}${H16})?::${H16}:${LS32}`,
  `(?:(?:${H16}:){0,4}${H16})?::${LS32}`,
  `(?:(?:${H16}:){0,5}${H16})?::${H16}`,
  `(?:(?:${H16}:){0,6}${H16})?::`,
].join("|");
/** `[` と `]` で囲んだ IPv6 アドレス。RFC 3986 の IPvFuture（`[v1.x]` など）は使えない */
const IP_LITERAL = `\\[(?:${IPV6_ADDRESS})\\]`;
/** ホスト名（reg-name）。IPv4 アドレスもこの形に入る。空のホストは使えない */
const REG_NAME = `(?:[${UNRESERVED_SUB_DELIMS}]|${PCT_ENCODED})+`;

/**
 * URL に使える形。スキームは http と https だけ（小文字）で、全体は RFC 3986 の URI の形にする。
 * ホストは空にできない。
 * ユーザー情報（`https://ユーザー:パスワード@ホスト/`）は使えない。`https://信頼できる名前@別のホスト/` のように、
 * 先頭の文字と違うホストに行くリンクを作れ、パスワードもバッジに残ってしまうため。
 * 空白、制御文字、`<`、`>`、`\` などは使えないので、criteria.narrative に `<URL>` の形で入れても
 * Markdown の中で URL が途中で切れない。
 * JSON Schema の `format: "uri"`（RFC 3986）で落ちる値は、この形にも合わない。
 */
export const HTTP_URL_PATTERN = new RegExp(
  `^https?://(?:${IP_LITERAL}|${REG_NAME})(?::[0-9]*)?(?:/${PCHAR}*)*${QUERY_AND_FRAGMENT}${PATTERN_END}`,
);

/**
 * http か https の URL。
 * z.url() は前後の空白などを取り除いた値を返すので使わず、値は書き換えずに判定する。
 * URL.canParse()（WHATWG URL）で読めない値（ポートが 65535 を超えるなど）も落とす。これは JSON Schema では確かめない。
 */
export const HttpUrl = z
  .string()
  .regex(
    HTTP_URL_PATTERN,
    "http か https の URL を RFC 3986 の形で書いてください（ASCII でない文字、空白、< > \\ { } | ^ ` などは %XX で書きます）",
  )
  .refine((v) => URL.canParse(v), { message: "URL として読めません" })
  .meta({ format: "uri" })
  .describe(
    "http か https の URL。WHATWG URL（URL.canParse()）で読める値に限る（JSON Schema では確かめない）",
  );

/**
 * 組織の識別子に使える形。スキームは http、https、did、urn だけ（小文字）。
 * - `http://`、`https://`: 組織の Web ページなどの URL（HTTP_URL_PATTERN と同じ形）
 * - `did:<メソッド名>:`: OB 3.0 の発行者で使われる DID（メソッド名は小文字の英数字）
 * - `urn:<名前空間>:`: 法人番号などの URN（名前空間は英数字とハイフンで 32 文字まで）
 * `did:` と `urn:` は、その後に 1 文字以上のパス（RFC 3986 の pchar と `/`）を続け、クエリとフラグメントを足せる。
 * 使える文字は HTTP_URL_PATTERN と同じ。
 */
export const ORGANIZATION_ID_PATTERN = new RegExp(
  `${HTTP_URL_PATTERN.source}|^(?:did:[a-z0-9]+:|urn:[A-Za-z0-9][A-Za-z0-9-]{0,31}:)(?:${PCHAR}|/)+${QUERY_AND_FRAGMENT}${PATTERN_END}`,
);

/**
 * 組織の識別子（URL、DID、URN）。`javascript:` や `data:` などは使えない。
 * z.url() は前後の空白などを取り除いた値を返すので使わず、値は書き換えずに判定する。
 * URL.canParse()（WHATWG URL）で読めない値も落とす。これは JSON Schema では確かめない。
 */
export const OrganizationId = z
  .string()
  .regex(
    ORGANIZATION_ID_PATTERN,
    "http か https の URL、did: の DID、urn: の URN を RFC 3986 の形で書いてください（ASCII でない文字、空白、< > \\ { } | ^ ` などは %XX で書きます）",
  )
  .refine((v) => URL.canParse(v), { message: "URI として読めません" })
  .meta({ format: "uri" })
  .describe(
    "組織の識別子（http か https の URL、did: の DID、urn: の URN）。WHATWG URL（URL.canParse()）で読める値に限る（JSON Schema では確かめない）",
  );

/** 組織。決まりに無い項目は通さない（strictObject） */
export const Organization = z.strictObject({
  name: LocalizedText,
  /** 組織の識別子。許す形は OrganizationId を参照 */
  id: OrganizationId.optional(),
  country: CountryCode.optional(),
});
export type Organization = z.infer<typeof Organization>;

/**
 * 評価の方法の語彙。
 *
 * ⚠️ この 9 種で確定の予定（docs/open-questions.md）。値を足す・変えるときは、ルールの版を上げる。
 */
export const AssessmentMethod = z.enum([
  "exam", // 筆記・口頭の試験
  "assignment", // 課題・レポート
  "project", // プロジェクト・成果物
  "practical", // 実技
  "portfolio",
  "observation", // 行動の観察
  "self-assessment",
  "peer-assessment",
  "other",
]);
export type AssessmentMethod = z.infer<typeof AssessmentMethod>;

/** 授業の方法（対面、オンライン、その併用） */
export const ParticipationMode = z.enum(["onsite", "online", "hybrid"]);
export type ParticipationMode = z.infer<typeof ParticipationMode>;
