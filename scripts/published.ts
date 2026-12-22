// 公開した版のファイル（published/）と、その置き場所の決まり（docs/releasing.md）。
//
// published/<ルール>/<版>/ に、その版で公開したファイル（RULE_FILES）を固定して置く。
// このディレクトリがある版を「公開した版」とする。公開した版のファイルは書き換えない。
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

/**
 * git diff --name-status --no-renames の出力から、公開した版のファイルへの追加でない変更を取り出す。
 * 公開した版のファイルは published/<ルール>/<版>/ の下のもの。追加（A）だけを許し、
 * 変更（M）、削除（D）、型の変更（T）などはすべて返す。
 */
export function forbiddenPublishedChanges(nameStatus: string): string[] {
  return nameStatus
    .split("\n")
    .filter((line) => line.trim() !== "")
    .filter((line) => {
      const [status = "", ...paths] = line.split("\t");
      const touchesPublished = paths.some((path) => {
        const [top, rule, version] = path.split("/");
        return top === "published" && rule !== undefined && version !== undefined && versionNumber(version) !== undefined;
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
