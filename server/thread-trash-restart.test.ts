import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DATA_DIR } from "./config.ts";
import type { ModelSelection } from "./contracts.ts";
import { createDeleteLeftovers } from "./host/delete-leftovers.ts";
import { Store } from "./store.ts";
import { createThreadTrash } from "./thread-trash.ts";

const selection = (): ModelSelection => ({ instanceId: "claude", model: "default" });
const DAY = 24 * 60 * 60 * 1000;
const UPLOAD = "00000001-0000-4000-8000-000000000000.png";

function wireLeftovers(store: Store): void {
  createDeleteLeftovers({
    dataDir: DATA_DIR,
    store,
    threadsReferencing: () => [],
    keptAttachments: () => new Set(),
    deleteAttachment: (name) => rmSync(join(DATA_DIR, "attachments", name)),
    engineFolders: () => ({ claude: [], codex: [], pi: [] }),
    layers: { journalFile: (layer) => join(DATA_DIR, "memory-journal", `${layer}.ndjson`), forget: () => {} },
    defer: (flush) => flush(),
  });
}

describe("a removal that a restart stops", () => {
  beforeEach(() => rmSync(DATA_DIR, { recursive: true, force: true }));

  it("still removes the uploads of a bot thread when a new process finishes it", () => {
    const store = new Store(selection);
    const bot = store.createBot({}, { seedMessages: false });
    const task = store.createTask(bot.id, "Half")!;
    store.appendMessage(task.threadId, { role: "user", kind: "text", text: `![photo](/api/attachments/${UPLOAD})` });
    const file = join(DATA_DIR, "attachments", UPLOAD);
    mkdirSync(join(DATA_DIR, "attachments"), { recursive: true });
    writeFileSync(file, "x");
    const start = 1_000_000;
    store.trashTasks(bot.id, [task.threadId], start);
    vi.spyOn(store as unknown as { deleteThreadRecord(): void }, "deleteThreadRecord").mockImplementationOnce(() => { throw new Error("stopped"); });
    expect(createThreadTrash({ store, now: () => start + 31 * DAY, log: vi.fn() }).sweep()).toBe(0);
    expect(store.messagesFor(task.threadId)).toEqual([]);
    expect(existsSync(file)).toBe(true);

    const fresh = new Store(selection);
    expect(fresh.trashedTaskByThread(bot.id, task.threadId)?.purgeUploads).toEqual([UPLOAD]);
    wireLeftovers(fresh);
    expect(createThreadTrash({ store: fresh, now: () => start + 32 * DAY }).sweep()).toBe(1);
    expect(existsSync(file)).toBe(false);
    expect(fresh.trashedTaskByThread(bot.id, task.threadId)).toBeUndefined();
  });

  it("does the same for a channel thread", () => {
    const store = new Store(selection);
    const bot = store.createBot({}, { seedMessages: false });
    const other = store.createBot({}, { seedMessages: false });
    const group = store.createGroup("Room", [bot.id, other.id])!;
    const task = store.createGroupTask(group.id, "Half", false)!;
    store.appendMessage(task.threadId, { role: "user", kind: "text", text: `![photo](/api/attachments/${UPLOAD})` });
    const file = join(DATA_DIR, "attachments", UPLOAD);
    mkdirSync(join(DATA_DIR, "attachments"), { recursive: true });
    writeFileSync(file, "x");
    const start = 1_000_000;
    store.trashGroupTasks(group.id, [task.threadId], start);
    vi.spyOn(store as unknown as { deleteThreadRecord(): void }, "deleteThreadRecord").mockImplementationOnce(() => { throw new Error("stopped"); });
    expect(createThreadTrash({ store, now: () => start + 31 * DAY, log: vi.fn() }).sweep()).toBe(0);
    expect(existsSync(file)).toBe(true);

    const fresh = new Store(selection);
    wireLeftovers(fresh);
    expect(createThreadTrash({ store: fresh, now: () => start + 32 * DAY }).sweep()).toBe(1);
    expect(existsSync(file)).toBe(false);
  });
});
