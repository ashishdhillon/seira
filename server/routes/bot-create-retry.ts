export interface BotCreateRetryRecord {
  scope: string;
  at: number;
}

export interface RetryableBot {
  id: string;
  createRetry?: BotCreateRetryRecord;
}

/**
 * Resolves an active retry record from in-memory cache or persisted bot records
 * so retried POST /api/bots requests survive a server crash and restart.
 */
export function findReplayedBot<T extends RetryableBot>(
  retryScope: string | null,
  retries: Map<string, { botId: string; at: number }>,
  bots: readonly T[],
  getBot: (id: string) => T | undefined,
  windowMs: number,
  now = Date.now(),
): T | undefined {
  if (retryScope === null) return undefined;
  const cached = retries.get(retryScope);
  if (cached && now - cached.at < windowMs) {
    return getBot(cached.botId);
  }
  const persisted = bots.find(
    (bot) => bot.createRetry?.scope === retryScope && now - bot.createRetry.at < windowMs,
  );
  if (persisted?.createRetry) {
    retries.set(retryScope, { botId: persisted.id, at: persisted.createRetry.at });
    return persisted;
  }
  return undefined;
}
