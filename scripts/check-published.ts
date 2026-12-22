// 公開した版のファイル（published/<ルール>/<版>/ の下）が、変更・削除されていないかを確かめる。
// 追加だけを許す。CI が、PR の基のコミット（push のときは push の前のコミット）と比べて動かす。
//
//   node scripts/check-published.ts <比べる基のコミット>
import { execFileSync } from "node:child_process";
import { forbiddenPublishedChanges } from "./published.ts";

const [base] = process.argv.slice(2);
if (base === undefined) {
  console.error("使い方: node scripts/check-published.ts <比べる基のコミット>");
  process.exit(1);
}

const nameStatus = execFileSync(
  "git",
  ["diff", "--name-status", "--no-renames", `${base}...HEAD`, "--", "published"],
  { encoding: "utf8" },
);
const forbidden = forbiddenPublishedChanges(nameStatus);
if (forbidden.length > 0) {
  console.error("公開した版のファイルは書き換えられません。直すときは、次の版として出してください（docs/releasing.md）:");
  for (const line of forbidden) console.error(`  ${line}`);
  process.exit(1);
}
console.log("公開した版のファイルの変更・削除はありません");
