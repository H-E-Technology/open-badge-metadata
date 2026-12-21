/**
 * 配信中のファイルを、時間の上限を付けて取りに行く（scripts/check-upstream.ts が使う）。
 * 取りに行く先が応答を返さないまま接続を保っても、上限の時間で失敗にする。
 */

/** 1 つの URL を取りに行くときの時間の上限（ミリ秒）。応答の本文を読み終えるまでを含む */
export const FETCH_TIMEOUT_MS = 30_000;

export type Fetched =
  | { ok: true; bytes: Uint8Array; headers: Headers }
  | { ok: false; reason: string };

/**
 * url を取りに行き、本文のバイト列を返す。
 * 取得できないとき（HTTP のエラー、時間切れ、接続の失敗）は、その理由を返す。
 */
export async function fetchUpstream(url: string, timeoutMs: number = FETCH_TIMEOUT_MS): Promise<Fetched> {
  try {
    const response = await fetch(url, {
      headers: { accept: "application/ld+json, application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { ok: false, reason: `HTTP ${response.status}` };
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { ok: true, bytes, headers: response.headers };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return { ok: false, reason: `${timeoutMs / 1000} 秒で時間切れ` };
    }
    const cause = error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : "";
    return { ok: false, reason: `${error instanceof Error ? error.message : String(error)}${cause}` };
  }
}
