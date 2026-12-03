import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalJson, sha256Hex } from "./sha256";

describe("sha256Hex", () => {
  it.each([
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    ["abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq", "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"],
  ])("matches the FIPS vector for %j", (input, expected) => expect(sha256Hex(input)).toBe(expected));

  it("agrees with Node's crypto for unicode and every length around the block boundaries", () => {
    const samples = ["Iron Mind \u{1F525}", "नमस्ते", "x".repeat(55), "x".repeat(56), "x".repeat(63), "x".repeat(64), "x".repeat(65), "y".repeat(10_000)];
    for (let n = 0; n < 200; n++) samples.push("a".repeat(n));
    for (const s of samples) expect(sha256Hex(s)).toBe(createHash("sha256").update(s).digest("hex"));
  });
});

describe("canonicalJson", () => {
  it("is independent of key order and skips undefined", () => {
    expect(canonicalJson({ b: 1, a: [{ d: 1, c: undefined }] })).toBe(canonicalJson({ a: [{ c: undefined, d: 1 }], b: 1 }));
    expect(canonicalJson({ a: undefined, b: 2 })).toBe('{"b":2}');
  });
  it("distinguishes different values", () => expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: "1" })));
});
