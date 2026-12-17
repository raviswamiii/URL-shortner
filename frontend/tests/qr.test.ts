/**
 * Unit tests for the QR helpers (ADR-019). Real scanning of the downloaded files is checked
 * separately with a QR decoder (see PROJECT_STATUS.md, Phase 8).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  createQrMatrix,
  DEFAULT_QR_STYLE,
  qrDarkRuns,
  qrFileName,
  qrPathData,
  qrPixelsPerModule,
  qrSideModules,
  qrSvg,
  QrEncodeError,
  type QrMatrix,
} from "../src/lib/qr.ts";

/** A URL of exactly `length` characters. */
function urlOfLength(length: number): string {
  return `https://x.co/${"a".repeat(length - "https://x.co/".length)}`;
}

/** True when the 7×7 finder pattern (dark ring, light ring, dark 3×3 centre) starts at (left, top). */
function hasFinder(matrix: QrMatrix, left: number, top: number): boolean {
  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
      const dark = ring !== 2;
      if (matrix.modules[top + y][left + x] !== dark) return false;
    }
  }
  return true;
}

function darkCount(matrix: QrMatrix): number {
  return matrix.modules.flat().filter(Boolean).length;
}

describe("createQrMatrix", () => {
  test("encodes the exact text with error correction M and the standard symbol layout", () => {
    const text = "http://localhost:8000/abc1234";
    const matrix = createQrMatrix(text);
    assert.equal(matrix.text, text);
    assert.equal(matrix.errorCorrection, "M");
    assert.equal(matrix.size, 17 + 4 * matrix.version);
    assert.equal(matrix.modules.length, matrix.size);
    assert.ok(matrix.modules.every((row) => row.length === matrix.size));
    const far = matrix.size - 7;
    assert.ok(hasFinder(matrix, 0, 0) && hasFinder(matrix, far, 0) && hasFinder(matrix, 0, far));
    // Timing patterns alternate between the finders on row 6 and column 6.
    for (let i = 8; i < far - 1; i += 1) {
      assert.equal(matrix.modules[6][i], i % 2 === 0);
      assert.equal(matrix.modules[i][6], i % 2 === 0);
    }
  });

  test("uses the smallest version that fits, at the standard's level-M byte capacities", () => {
    const cases: [number, number][] = [
      [14, 1],
      [15, 2],
      [26, 2],
      [27, 3],
      [62, 4],
      [63, 5],
      [331, 13],
      [332, 14],
      [2331, 40],
    ];
    for (const [length, version] of cases) {
      assert.equal(createQrMatrix(urlOfLength(length)).version, version, `${length} characters`);
    }
  });

  test("fits the longest possible branded short link (253-character host, 64-character alias)", () => {
    const labels = ["a".repeat(63), "b".repeat(63), "c".repeat(63), "d".repeat(61)];
    const host = `${labels.join(".")}`;
    assert.equal(host.length, 253);
    const shortUrl = `https://${host}/${"z".repeat(64)}`;
    const matrix = createQrMatrix(shortUrl);
    assert.equal(matrix.text, shortUrl);
    assert.equal(matrix.version, 13);
    assert.equal(matrix.size, 69);
  });

  test("encodes branded and international (xn--) hosts unchanged", () => {
    for (const shortUrl of ["https://go.example.com/p7-launch", "https://xn--mnchen-3ya.de/Sale_2026"]) {
      assert.equal(createQrMatrix(shortUrl).text, shortUrl);
    }
  });

  test("honours another error correction level, for later customization", () => {
    const text = "https://go.example.com/p7-launch";
    assert.ok(createQrMatrix(text, "H").version > createQrMatrix(text, "L").version);
    assert.equal(createQrMatrix(text, "H").errorCorrection, "H");
  });

  test("refuses empty and too long text with a readable error", () => {
    assert.throws(() => createQrMatrix(""), QrEncodeError);
    assert.throws(() => createQrMatrix(urlOfLength(2332)), /too long for a QR code/);
  });
});

describe("drawing", () => {
  const matrix = createQrMatrix("https://go.example.com/p7-launch?a=1&b=<2>");

  test("dark runs cover exactly the dark modules", () => {
    const covered = qrDarkRuns(matrix).reduce((total, run) => total + run.length, 0);
    assert.equal(covered, darkCount(matrix));
    for (const run of qrDarkRuns(matrix)) {
      for (let x = run.x; x < run.x + run.length; x += 1) assert.equal(matrix.modules[run.y][x], true);
      assert.notEqual(matrix.modules[run.y][run.x + run.length], true);
    }
  });

  test("the SVG has the quiet zone, the colours and a path that matches the symbol", () => {
    const svg = qrSvg(matrix);
    const side = matrix.size + 8;
    assert.match(svg, new RegExp(`viewBox="0 0 ${side} ${side}"`));
    assert.match(svg, /width="1024" height="1024"/);
    assert.match(svg, /<rect width="\d+" height="\d+" fill="#ffffff"\/>/);
    assert.match(svg, /<path fill="#000000" d="M/);
    assert.match(svg, /<title>QR code for https:\/\/go\.example\.com\/p7-launch\?a=1&amp;b=&lt;2&gt;<\/title>/);
    // Rebuild the symbol from the path and compare it module by module.
    const rebuilt = Array.from({ length: matrix.size }, () => Array<boolean>(matrix.size).fill(false));
    const d = /<path fill="#000000" d="([^"]+)"/.exec(svg)?.[1] ?? "";
    for (const [, x, y, length] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let i = 0; i < Number(length); i += 1) rebuilt[Number(y) - 4][Number(x) - 4 + i] = true;
    }
    assert.deepEqual(rebuilt, matrix.modules);
  });

  test("a custom style changes only the look", () => {
    const style = { ...DEFAULT_QR_STYLE, foreground: "#1d1b4b", background: "#fef9c3", quietZone: 6 };
    const svg = qrSvg(matrix, style, 512);
    assert.match(svg, /fill="#1d1b4b"/);
    assert.match(svg, /fill="#fef9c3"/);
    assert.match(svg, new RegExp(`viewBox="0 0 ${matrix.size + 12} ${matrix.size + 12}"`));
    assert.ok(qrPathData(matrix, style).startsWith(`M${qrDarkRuns(matrix)[0].x + 6} 6`));
  });

  test("PNG modules are whole pixels and the image is at most 1024 pixels", () => {
    for (const length of [14, 29, 80, 326, 2331]) {
      const symbol = createQrMatrix(urlOfLength(length));
      const scale = qrPixelsPerModule(symbol, DEFAULT_QR_STYLE);
      assert.ok(Number.isInteger(scale) && scale >= 1);
      assert.ok(qrSideModules(symbol, DEFAULT_QR_STYLE) * scale <= 1024, `${length} characters`);
    }
    assert.equal(qrPixelsPerModule(createQrMatrix(urlOfLength(326)), DEFAULT_QR_STYLE), 13);
  });
});

describe("qrFileName", () => {
  test("names the file after the host and code", () => {
    assert.equal(qrFileName("http://localhost:8000/abc1234", "png"), "localhost-abc1234-qr.png");
    assert.equal(qrFileName("https://go.example.com/p7-launch", "svg"), "go.example.com-p7-launch-qr.svg");
    assert.equal(qrFileName("https://go.example.com/Sale_2026", "png"), "go.example.com-Sale_2026-qr.png");
  });

  test("keeps names safe and short", () => {
    assert.equal(qrFileName("not a url", "png"), "short-link-qr.png");
    assert.equal(qrFileName("https://x.co/a%20b", "png"), "x.co-a-20b-qr.png");
    assert.ok(qrFileName(`https://${"a".repeat(63)}.com/${"z".repeat(64)}`, "png").length <= 127);
  });
});
