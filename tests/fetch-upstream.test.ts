import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fetchUpstream } from "../scripts/fetch-upstream.ts";

/**
 * scripts/check-upstream.ts が配信中のファイルを取りに行く処理（scripts/fetch-upstream.ts）が、
 * 取りに行く先が応答しないときに上限の時間で失敗し、時間切れと分かる理由を返すかを確かめる。
 * 手元に立てた HTTP サーバーに向けるので、外のネットワークは使わない。
 */
let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer((request, response) => {
    switch (request.url) {
      case "/ok":
        response.writeHead(200, { "content-type": "application/json", etag: '"x"' });
        response.end('{"a":1}');
        return;
      case "/missing":
        response.writeHead(404);
        response.end();
        return;
      case "/stall-body":
        // ヘッダーだけ返し、本文を送らないまま接続を保つ
        response.writeHead(200, { "content-type": "application/json" });
        response.write("{");
        return;
      default:
        // 何も返さないまま接続を保つ（/no-response）
        return;
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("fetchUpstream", () => {
  it("応答があれば本文のバイト列とヘッダーを返す", async () => {
    const fetched = await fetchUpstream(`${base}/ok`, 1000);
    expect(fetched.ok).toBe(true);
    if (!fetched.ok) return;
    expect(new TextDecoder().decode(fetched.bytes)).toBe('{"a":1}');
    expect(fetched.headers.get("etag")).toBe('"x"');
  });

  it("HTTP のエラーは状態コードを理由にする", async () => {
    expect(await fetchUpstream(`${base}/missing`, 1000)).toEqual({ ok: false, reason: "HTTP 404" });
  });

  it("応答を返さないときは上限の時間で時間切れになる", async () => {
    const started = Date.now();
    expect(await fetchUpstream(`${base}/no-response`, 200)).toEqual({ ok: false, reason: "0.2 秒で時間切れ" });
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("本文を送り終えないときも上限の時間で時間切れになる", async () => {
    const started = Date.now();
    expect(await fetchUpstream(`${base}/stall-body`, 200)).toEqual({ ok: false, reason: "0.2 秒で時間切れ" });
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("接続できないときは時間切れとは別の理由を返す", async () => {
    // 閉じたポートに向ける
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));
    const fetched = await fetchUpstream(`http://127.0.0.1:${port}/`, 1000);
    expect(fetched.ok).toBe(false);
    if (fetched.ok) return;
    expect(fetched.reason).not.toContain("時間切れ");
    expect(fetched.reason).toContain("ECONNREFUSED");
  });
});
