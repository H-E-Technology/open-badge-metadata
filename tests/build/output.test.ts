import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json" with { type: "json" };
import {
  CONTEXT_URL,
  CREDENTIAL_SCHEMA_URL,
  RULE_BASE_URL,
  RULE_VERSION,
  jsonLdContext,
  narrativeTestVectors,
  profileSchemaUrl,
  profiles,
  toCredentialJsonSchema,
  toJsonSchema,
} from "../../src/index.ts";
import { sitePathSegments } from "../../scripts/published.ts";

/*
 * ビルドの出力を確かめる。pnpm build と scripts/build-site.ts の後に動かす（pnpm test:build）。
 * - dist/ の JSON が、ソースの値と同じ内容であること
 * - site/ に、公開先の URL と同じ並びでファイルが置かれていること
 * - package.json の exports が指すファイルが存在すること。CommonJS からも require() で読めること
 * - パッケージに要るファイルが入り、.map の参照先が、パッケージの中で解決できること
 */

const root = join(import.meta.dirname, "..", "..");
const dist = join(root, "dist");
const site = join(root, "site");

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

/** JSON に書き出して読み直した値（undefined の項目などが落ちた形） */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

const TEST_VECTORS_URL = CONTEXT_URL.replace(/context\.json$/, "test-vectors.json");

/** 公開するファイル。URL と、ソースの値 */
const published: [url: string, value: unknown][] = [
  [CONTEXT_URL, jsonLdContext],
  [CREDENTIAL_SCHEMA_URL, toCredentialJsonSchema()],
  [TEST_VECTORS_URL, narrativeTestVectors],
];

describe("dist/rule/microcredential/<版>/", () => {
  const ruleDir = join(dist, "rule", "microcredential", RULE_VERSION);

  it.each(published)("%s の中身が、ソースの値と同じ", (url, value) => {
    const name = url.split("/").at(-1) ?? "";
    expect(readJson(join(ruleDir, name))).toEqual(asJson(value));
  });
});

describe("dist/schemas/", () => {
  it.each(profiles.map((p) => [p.id, p] as const))("%s.json が toJsonSchema() と同じ", (id, profile) => {
    expect(readJson(join(dist, "schemas", `${id}.json`))).toEqual(asJson(toJsonSchema(profile)));
  });

  it.each(profiles.map((p) => [`${p.id}/${p.version}`, p] as const))(
    "%s.json（$id と同じ並び）が toJsonSchema() と同じ",
    (_, profile) => {
      expect(readJson(join(dist, "schemas", profile.id, `${profile.version}.json`))).toEqual(
        asJson(toJsonSchema(profile)),
      );
    },
  );
});

describe("site/", () => {
  /** URL に当たる site/ の中の置き場所 */
  const sitePathOf = (url: string): string => join(site, ...sitePathSegments(url));

  it("公開する URL は、RULE_BASE_URL の下にある", () => {
    for (const [url] of published) expect(url.startsWith(`${RULE_BASE_URL}/`)).toBe(true);
  });

  it.each(published)("%s が、URL と同じ並びで置かれている", (url, value) => {
    const file = sitePathOf(url);
    expect(existsSync(file)).toBe(true);
    expect(readJson(file)).toEqual(asJson(value));
  });

  it.each(profiles.map((p) => [profileSchemaUrl(p), p] as const))(
    "プロファイルの JSON Schema が、$id の URL（%s）と同じ並びで置かれている",
    (url, profile) => {
      const file = sitePathOf(url);
      expect(existsSync(file)).toBe(true);
      expect(readJson(file)).toEqual(asJson(toJsonSchema(profile)));
    },
  );

  it("index.html があり、3 つのファイルと、プロファイルの JSON Schema の URL を載せている", () => {
    const html = readFileSync(join(site, "index.html"), "utf8");
    for (const [url] of published) expect(html).toContain(`href="${url}"`);
    for (const profile of profiles) expect(html).toContain(`href="${profileSchemaUrl(profile)}"`);
  });
});

describe("package.json の exports", () => {
  /** パッケージ名から、Node.js と同じ方法で解決したファイル（自分自身のパッケージを名前で参照する） */
  const resolve = (specifier: string): string => {
    const url = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", `console.log(import.meta.resolve(${JSON.stringify(specifier)}))`],
      { cwd: root, encoding: "utf8" },
    ).trim();
    return fileURLToPath(url);
  };

  const specifiers = [
    packageJson.name,
    ...profiles.map((p) => `${packageJson.name}/schemas/${p.id}.json`),
    ...profiles.map((p) => `${packageJson.name}/schemas/${p.id}/${p.version}.json`),
    ...published.map(
      ([url]) => `${packageJson.name}/rule/${url.slice(`${RULE_BASE_URL}/`.length)}`,
    ),
  ];

  it.each(specifiers)("%s が、存在するファイルに解決される", (specifier) => {
    const file = resolve(specifier);
    expect(file.startsWith(`${dist}/`)).toBe(true);
    expect(existsSync(file)).toBe(true);
  });

  it("型定義のファイルがある", () => {
    expect(existsSync(join(root, packageJson.exports["."].types))).toBe(true);
  });

  it("パッケージの入口から、主な関数を読み込める", async () => {
    const entry = (await import(resolve(packageJson.name))) as Record<string, unknown>;
    for (const name of ["toCriteriaNarrative", "validateBadge", "validateMetadata", "escapeMarkdown"]) {
      expect(typeof entry[name]).toBe("function");
    }
  });

  it("dist/ の JS に top-level await が無く、CommonJS から require() で読める", () => {
    // Node.js は ES モジュールを require() で読める（engines.node の下限の 22.18.0 から既定で使える）が、
    // top-level await のあるモジュールは ERR_REQUIRE_ASYNC_MODULE で読めない
    const files = readdirSync(dist, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".js"))
      .map((file) => join(dist, file));
    expect(files).toContain(join(dist, "index.js"));
    const script = [
      "const failed = [];",
      "for (const file of JSON.parse(process.argv[1])) {",
      "  try { require(file); } catch (error) { failed.push(`${file}: ${error.code ?? error.message}`); }",
      "}",
      "console.log(JSON.stringify(failed));",
    ].join("\n");
    const failed = execFileSync(process.execPath, ["--input-type=commonjs", "-e", script, JSON.stringify(files)], {
      cwd: root,
      encoding: "utf8",
    });
    expect(JSON.parse(failed)).toEqual([]);
  });

  it("パッケージ名で require() すると、import と同じファイルに解決される", () => {
    const resolved = execFileSync(
      process.execPath,
      ["--input-type=commonjs", "-e", `console.log(require.resolve(${JSON.stringify(packageJson.name)}))`],
      { cwd: root, encoding: "utf8" },
    ).trim();
    expect(resolved).toBe(resolve(packageJson.name));
  });

  it("exports の * を含まない行き先は、すべて存在する", () => {
    const targets = Object.values(packageJson.exports).flatMap((t) =>
      typeof t === "string" ? [t] : Object.values(t),
    );
    for (const target of targets.filter((t) => !t.includes("*"))) {
      expect(existsSync(join(root, target)), target).toBe(true);
    }
  });
});

describe("パッケージに入るファイル", () => {
  /** pnpm pack で作るパッケージに入るファイル（パッケージのルートからの相対パス） */
  const packed = (
    JSON.parse(
      execFileSync("pnpm", ["pack", "--dry-run", "--json"], { cwd: root, encoding: "utf8" }),
    ) as { files: { path: string }[] }
  ).files.map((f) => f.path);
  const maps = packed.filter((file) => file.endsWith(".map"));

  it("README.md、LICENSE、CHANGELOG.md、package.json と、入口のファイルが入っている", () => {
    for (const file of ["README.md", "LICENSE", "CHANGELOG.md", "package.json", "dist/index.js", "dist/index.d.ts"]) {
      expect(packed).toContain(file);
    }
  });

  it("宣言マップとソースマップが入っている", () => {
    expect(maps.some((file) => file.endsWith(".d.ts.map"))).toBe(true);
    expect(maps.some((file) => file.endsWith(".js.map"))).toBe(true);
  });

  it.each(maps)("%s の sources が、パッケージの中で解決できる", (file) => {
    const map = readJson(join(root, file)) as {
      sourceRoot?: string;
      sources: string[];
      sourcesContent?: (string | null)[];
    };
    expect(map.sources.length).toBeGreaterThan(0);
    map.sources.forEach((source, i) => {
      // マップの中にソースがあれば、それで解決できる
      if (typeof map.sourcesContent?.[i] === "string") return;
      const resolved = posix.normalize(posix.join(dirname(file), map.sourceRoot ?? "", source));
      expect(packed, `${file} の ${source}`).toContain(resolved);
    });
  });
});

describe("package.json の zod", () => {
  const manifest = packageJson as {
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  /** "^4.5.0" と "4.5.0" の 4.5.0 を [4, 5, 0] にする（CI の下限の検査では devDependencies が "4.5.0" になる） */
  const lowerBound = (range: string | undefined): [number, number, number] => {
    const match = /^\^?(\d+)\.(\d+)\.(\d+)$/.exec(range ?? "");
    expect(match, range).not.toBeNull();
    const [major = 0, minor = 0, patch = 0] = (match ?? []).slice(1).map(Number);
    return [major, minor, patch];
  };

  it("利用者の zod を使うため、dependencies ではなく peerDependencies にある", () => {
    expect(manifest.dependencies?.zod).toBeUndefined();
    expect(manifest.peerDependencies?.zod).toMatch(/^\^/);
    expect(lowerBound(manifest.peerDependencies?.zod)[0]).toBe(4);
  });

  it("開発に使う zod（devDependencies）は、peerDependencies の範囲に入る", () => {
    const peer = lowerBound(manifest.peerDependencies?.zod);
    const dev = lowerBound(manifest.devDependencies?.zod);
    expect(dev[0]).toBe(peer[0]);
    expect(dev[1] * 1e6 + dev[2]).toBeGreaterThanOrEqual(peer[1] * 1e6 + peer[2]);
  });
});
