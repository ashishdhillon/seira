import { describe, expect, it } from "vitest";
import { findReplayedBot, type RetryableBot } from "./bot-create-retry.ts";

describe("findReplayedBot", () => {
  const WINDOW = 10 * 60_000;

  it("recovers a persisted retryKey after restart when the in-memory cache is empty", () => {
    const retries = new Map<string, { botId: string; at: number }>();
    const bot: RetryableBot = {
      id: "bot-1",
      createRetry: { scope: "\u0000retry-key-0000001", at: 1_000 },
    };
    const found = findReplayedBot(
      "\u0000retry-key-0000001",
      retries,
      [bot],
      (id) => (id === bot.id ? bot : undefined),
      WINDOW,
      2_000,
    );
    expect(found).toBe(bot);
    expect(retries.get("\u0000retry-key-0000001")).toEqual({ botId: "bot-1", at: 1_000 });
  });

  it("ignores persisted retry records outside the retry window", () => {
    const retries = new Map<string, { botId: string; at: number }>();
    const bot: RetryableBot = {
      id: "bot-1",
      createRetry: { scope: "\u0000retry-key-0000001", at: 1_000 },
    };
    const found = findReplayedBot(
      "\u0000retry-key-0000001",
      retries,
      [bot],
      (id) => (id === bot.id ? bot : undefined),
      WINDOW,
      1_000 + WINDOW,
    );
    expect(found).toBeUndefined();
  });

  it("isolates retry scopes by creator email", () => {
    const retries = new Map<string, { botId: string; at: number }>();
    const bot: RetryableBot = {
      id: "bot-ada",
      createRetry: { scope: "ada@example.test\u0000retry-key-0000001", at: 1_000 },
    };
    const found = findReplayedBot(
      "bea@example.test\u0000retry-key-0000001",
      retries,
      [bot],
      (id) => (id === bot.id ? bot : undefined),
      WINDOW,
      2_000,
    );
    expect(found).toBeUndefined();
  });
});
