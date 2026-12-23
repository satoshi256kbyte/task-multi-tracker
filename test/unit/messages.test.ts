import { describe, expect, it } from "vitest";
import { parseWebviewMessage } from "../../src/core/messages";

describe("parseWebviewMessage", () => {
  it("知っている種類を受け取る", () => {
    expect(parseWebviewMessage({ type: "ready" })).toEqual({ type: "ready" });
    expect(parseWebviewMessage({ type: "refresh" })).toEqual({ type: "refresh" });
    expect(parseWebviewMessage({ type: "openTask", id: "github:x#1" })).toEqual({
      type: "openTask",
      id: "github:x#1",
    });
  });

  it("知らない種類と形の違うメッセージは捨てる", () => {
    for (const value of [
      null,
      "ready",
      42,
      [],
      {},
      { type: "unknown" },
      { type: "openTask" },
      { type: "openTask", id: 3 },
    ]) {
      expect(parseWebviewMessage(value)).toBeNull();
    }
  });

  it("余計な項目(url など)は持ち越さない", () => {
    expect(parseWebviewMessage({ type: "openTask", id: "a", url: "https://evil" })).toEqual({
      type: "openTask",
      id: "a",
    });
  });
});
