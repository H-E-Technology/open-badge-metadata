#!/bin/sh
# 記述子入りの署名付きのバッジを、1EdTech の検証ツール（digital-credentials-public-validator）のソースで確かめる。
# 使い方（pnpm build の後）: scripts/1edtech-validator/run.sh <作業用のディレクトリ>
#
# - 検証ツールは下の VALIDATOR_COMMIT のソースを取り、Docker の Maven でビルドする（依存の取得にネットワークを使う）
# - 検証はネットワークを切ったコンテナで動かす。バッジはどこにも送らない
# - このルールのコンテキストは、検証ツールの同梱表に 1 行足して手元の写しを読ませる。JSON Schema も手元の写しを読ませる
# - 鍵はその場で作って捨てる。発行者は did:key、大学と受取人は架空（scripts/sign-test-badge.ts）
# - Maven の取得物は MAVEN_REPO（既定は <作業用のディレクトリ>/m2）に置く
set -eu

VALIDATOR_REPO=https://github.com/1EdTech/digital-credentials-public-validator.git
VALIDATOR_COMMIT=7765e3192819c180df177bf18c8318c0514a558a
IMAGE=maven:3.9-eclipse-temurin-17

[ $# -eq 1 ] || { echo "使い方: $0 <作業用のディレクトリ>" >&2; exit 1; }
mkdir -p "$1"
WORK=$(cd "$1" && pwd)
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
MAVEN_REPO=${MAVEN_REPO:-$WORK/m2}
mkdir -p "$MAVEN_REPO"
SRC=$WORK/validator
BADGES=$WORK/badges

[ -f "$ROOT/dist/rule/microcredential/v1/context.json" ] || { echo "先に pnpm build を実行してください" >&2; exit 1; }
CONTEXT_URL=$(cd "$ROOT" && node --input-type=module -e 'import { CONTEXT_URL } from "./src/rule.ts"; console.log(CONTEXT_URL)')
SCHEMA_URL=$(cd "$ROOT" && node --input-type=module -e 'import { CREDENTIAL_SCHEMA_URL } from "./src/rule.ts"; console.log(CREDENTIAL_SCHEMA_URL)')

# 検証ツールのソース
if [ ! -d "$SRC/.git" ]; then
  git init -q "$SRC"
  git -C "$SRC" fetch -q --depth 1 "$VALIDATOR_REPO" "$VALIDATOR_COMMIT"
  git -C "$SRC" checkout -q FETCH_HEAD
fi
git -C "$SRC" checkout -q -- .
LOADER=$SRC/inspector-vc/src/main/java/org/oneedtech/inspect/vc/util/CachingDocumentLoader.java
cp "$ROOT/dist/rule/microcredential/v1/context.json" "$SRC/inspector-vc/src/main/resources/contexts/obm-context.json"
CONTEXT_URL=$CONTEXT_URL perl -0pi -e 's#(\.put\("https://purl\.imsglobal\.org/spec/ob/v3p0/extensions\.json",[^\n]*\n)#$1\t\t\t.put("$ENV{CONTEXT_URL}", Resources.getResource("contexts/obm-context.json"))\n#' "$LOADER"
grep -q obm-context.json "$LOADER" || { echo "検証ツールの同梱表に、コンテキストを足せませんでした" >&2; exit 1; }
mkdir -p "$SRC/inspector-vc/src/test/resources/obm" "$SRC/inspector-vc/src/test/java/org/oneedtech/inspect/vc/obm"
cp "$ROOT/dist/rule/microcredential/v1/schema.json" "$SRC/inspector-vc/src/test/resources/obm/schema.json"
cp "$ROOT/scripts/1edtech-validator/ObmBadgeTest.java" "$SRC/inspector-vc/src/test/java/org/oneedtech/inspect/vc/obm/"

# 署名付きのバッジ
rm -rf "$BADGES"
(cd "$ROOT" && node scripts/sign-test-badge.ts "$BADGES" http://localhost:8000/status/1)

# ビルド（依存の取得のためにネットワークを使う）。テストの実行に要る Maven のプラグインも、
# バッジの無いディレクトリを渡して 1 回動かして取得しておく（この実行は失敗する）
docker run --rm -v "$SRC":/src -v "$MAVEN_REPO":/root/.m2 -w /src "$IMAGE" \
  mvn -q -B -pl inspector-vc -am install -DskipTests
docker run --rm -v "$SRC":/src -v "$MAVEN_REPO":/root/.m2 -w /src "$IMAGE" \
  mvn -q -B -pl inspector-vc test -Dtest=ObmBadgeTest -Dsurefire.failIfNoSpecifiedTests=false \
  -Dobm.badges=/nonexistent -Dobm.files=none -Dobm.schemaUrl="$SCHEMA_URL" >/dev/null 2>&1 || true

# 検証（ネットワークなし）。失効リストのほかの、書き出したバッジすべて
FILES=$(cd "$BADGES" && ls *.json | grep -v '^status-list\.json$' | paste -sd, -)
docker run --rm --network none -v "$SRC":/src -v "$MAVEN_REPO":/root/.m2 -v "$BADGES":/badges:ro -w /src "$IMAGE" \
  mvn -o -q -B -pl inspector-vc test -Dtest=ObmBadgeTest -Dsurefire.failIfNoSpecifiedTests=false \
  -Dobm.badges=/badges -Dobm.files="$FILES" -Dobm.schemaUrl="$SCHEMA_URL" \
  > "$WORK/report.txt" 2>&1 || { tail -50 "$WORK/report.txt" >&2; exit 1; }

# 結果: VALID 以外の項目と、バッジごとの結果
grep -E '^	(WARNING|ERROR|FATAL|EXCEPTION):|^===== RESULT' "$WORK/report.txt"
echo "報告の全体: $WORK/report.txt"
if grep '^===== RESULT' "$WORK/report.txt" | grep -qvE ': (VALID|WARNING)$'; then exit 1; fi
