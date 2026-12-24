// 公開した版のファイル（published/）と、その置き場所の決まり（docs/releasing.md）。
//
// published/<ルール>/<版>/ に、その版で公開したファイル（RULE_FILES）を固定して置く。
// このディレクトリがある版を「公開した版」とする。公開した版のファイルは書き換えない。
// プロファイルの JSON Schema は、published/schemas/<プロファイルの id>/<プロファイルの版>.json に固定して置く。
// このファイルがあるプロファイルの版を「公開したプロファイルの版」とする。並びは配信の URL
// （<公開先>/schemas/<id>/<版>.json）と同じ。
// - ビルドは、公開した版のファイルを published/ から dist/ と site/ に写す
// - tests/build/published.test.ts が、ビルドの結果と published/ がバイト単位で同じかを確かめる
// - scripts/check-published.ts が、published/ の中の公開した版のファイルの変更と削除を見つける
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");

/** 公開した版を置くディレクトリ */
export const PUBLISHED_ROOT = join(root, "published");

/** ルールの名前。公開先の URL の <公開先>/<ルール>/<版>/ の <ルール> */
export const RULE_NAME = "microcredential";

/** 1 つの版で公開するファイル */
export const RULE_FILES = ["context.json", "schema.json", "test-vectors.json"] as const;

/** プロファイルの JSON Schema を置くディレクトリの名前。配信の URL の <公開先>/schemas/ と同じ */
export const PROFILE_SCHEMAS_DIR = "schemas";

/** 版の書き方（v1、v2、…） */
const VERSION_PATTERN = /^v([1-9][0-9]*)$/;

/** 版（v1 など）の番号。版の書き方でなければ undefined */
export function versionNumber(version: string): number | undefined {
  const match = VERSION_PATTERN.exec(version);
  return match === null ? undefined : Number(match[1]);
}

/** 公開した版の一覧（番号の順）。dir の下の、版の書き方のディレクトリ */
export function publishedVersions(dir: string = join(PUBLISHED_ROOT, RULE_NAME)): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && versionNumber(entry.name) !== undefined)
    .map((entry) => entry.name)
    .sort((a, b) => (versionNumber(a) ?? 0) - (versionNumber(b) ?? 0));
}

/** プロファイルの版の書き方（SemVer の x.y.z。先行版の -rc.0 などは公開した版にしない） */
const PROFILE_VERSION_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

/** プロファイルの版（0.1.0 など）の 3 つの番号。版の書き方でなければ undefined */
export function profileVersionParts(version: string): [number, number, number] | undefined {
  const match = PROFILE_VERSION_PATTERN.exec(version);
  return match === null ? undefined : [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** プロファイルの版を比べる（a が古ければ負、同じなら 0、新しければ正）。どちらも版の書き方であること */
export function compareProfileVersions(a: string, b: string): number {
  const [pa, pb] = [profileVersionParts(a), profileVersionParts(b)];
  if (pa === undefined || pb === undefined) throw new Error(`プロファイルの版の書き方ではありません: ${a}, ${b}`);
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
}

/** 公開したプロファイルの JSON Schema の 1 つ */
export interface PublishedProfileSchema {
  /** プロファイルの id */
  readonly id: string;
  /** プロファイルの版 */
  readonly version: string;
  /** published/ の中のファイル */
  readonly file: string;
}

/**
 * 公開したプロファイルの JSON Schema の一覧（id の順、同じ id では版の順）。
 * dir の下の <id>/<版>.json のうち、版の書き方のもの。
 */
export function publishedProfileSchemas(
  dir: string = join(PUBLISHED_ROOT, PROFILE_SCHEMAS_DIR),
): PublishedProfileSchema[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .flatMap((id) =>
      readdirSync(join(dir, id))
        .filter((name) => name.endsWith(".json") && profileVersionParts(name.slice(0, -".json".length)) !== undefined)
        .map((name) => name.slice(0, -".json".length))
        .sort(compareProfileVersions)
        .map((version) => ({ id, version, file: join(dir, id, `${version}.json`) })),
    );
}

/**
 * git diff --name-status --no-renames の出力から、公開した版のファイルへの追加でない変更を取り出す。
 * 公開した版のファイルは、published/<ルール>/<版>/ の下のものと、published/schemas/<id>/ の下のもの
 * （プロファイルの JSON Schema）。追加（A）だけを許し、変更（M）、削除（D）、型の変更（T）などはすべて返す。
 */
export function forbiddenPublishedChanges(nameStatus: string): string[] {
  return nameStatus
    .split("\n")
    .filter((line) => line.trim() !== "")
    .filter((line) => {
      const [status = "", ...paths] = line.split("\t");
      const touchesPublished = paths.some((path) => {
        const [top, rule, version, ...rest] = path.split("/");
        if (top !== "published" || rule === undefined || version === undefined) return false;
        // published/schemas/<id>/ の下のファイル。published/schemas/ の直下のファイル（説明など）は除く
        if (rule === PROFILE_SCHEMAS_DIR) return rest.length > 0;
        return versionNumber(version) !== undefined;
      });
      return touchesPublished && status !== "A";
    });
}

/**
 * 公開する URL を、site/ の中の置き場所（パスの区切りごとの並び）にする。
 * GitHub Pages のプロジェクトのサイト（https://<組織>.github.io/<リポジトリ>/）では、パスの 1 つ目が
 * リポジトリ名で、site/ のルートは /<リポジトリ>/ に当たる。独自のドメインでは、site/ のルートは / に当たる。
 * そのため、公開先は RULE_BASE_URL（src/rule.ts）の 1 か所を変えれば切り替わる。
 */
export function sitePathSegments(url: string): string[] {
  const { hostname, pathname } = new URL(url);
  const segments = pathname.split("/").slice(1);
  return hostname.endsWith(".github.io") ? segments.slice(1) : segments;
}
