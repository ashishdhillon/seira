// @vitest-environment happy-dom
import { act, createElement, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot, InstanceInfo } from "@/state/store";
import type { ModelPicker } from "./ModelPicker";

const fixture = vi.hoisted(() => ({ advanced: true, panel: false, canWrite: true, dispatch: vi.fn() }));
vi.mock("@/state/store", async (original) => {
  const store = await original<typeof import("@/state/store")>();
  return { ...store, useStore: () => ({
    state: { ...store.initialState, config: { features: {} },
      instances: [{ instanceId: "test", driverKind: "claudeAgent", displayName: "Test" } as InstanceInfo] },
    dispatch: fixture.dispatch,
  }) };
});
vi.mock("./DesktopCapabilities", async (original) => ({
  ...await original<typeof import("./DesktopCapabilities")>(),
  useDesktopCapabilities: () => ({ capabilities: {
    dictation: { available: false }, host: { packaged: true, platform: "other" }, localComputer: { available: false },
  }, ready: true }),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced, setAdvancedMode: vi.fn() }));
vi.mock("@/lib/panel-layout", () => ({ usePanelLayout: () => fixture.panel }));
vi.mock("@/lib/cloud-guest", () => ({ useCanWriteIn: () => fixture.canWrite, useReactor: () => "user" }));
vi.mock("./SidebarPopoverMenu", async (original) => ({
  ...await original<typeof import("./SidebarPopoverMenu")>(),
  SidebarPopoverMenu: (props: { renderTrigger: (state: { open: boolean }) => unknown }) => props.renderTrigger({ open: false }),
}));
vi.mock("./CitationUI", async (original) => ({
  ...await original<typeof import("./CitationUI")>(),
  CitationSelectionToolbar: () => null,
}));
vi.mock("./ApprovalModeSelector", () => ({ ApprovalModeSelector: () => null }));
vi.mock("./ModelPicker", () => ({
  ModelPicker: ({ bot, threadId, chip }: ComponentProps<typeof ModelPicker>) => createElement("button", {
    "data-model-thread": threadId, "data-chip": String(chip), "data-active-model": bot.modelSelection.model,
  }),
}));

const { ChatView } = await import("./ChatView");
const bot: Bot = {
  id: "bot", threadId: "selected", name: "Pepper", title: "", description: "", color: "green",
  notifications: true, unread: false, busy: false, messages: [],
  modelSelection: { instanceId: "test", model: "profile-default" },
  tasks: [{ threadId: "selected", title: "Selected", createdAt: 1, busy: false, activity: "idle",
    modelSelection: { instanceId: "test", model: "thread-model" }, approvalMode: "ask" }],
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("the active thread's model picker", () => {
  it.each([
    { mode: "Panel", writable: true, composer: true },
    { mode: "Panel", writable: false, composer: false },
    { mode: "Advanced", writable: true, composer: false },
    { mode: "Simple", writable: true, composer: false },
  ])("shows one picker in $mode (writable $writable)", async ({ mode, writable, composer }) => {
    fixture.panel = mode === "Panel";
    fixture.advanced = mode !== "Simple";
    fixture.canWrite = writable;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => root.render(createElement(ChatView, { bot })));
      expect(host.querySelectorAll("[data-model-thread]")).toHaveLength(1);
      expect(host.querySelectorAll("[data-chathead-row] [data-model-thread]")).toHaveLength(composer ? 0 : 1);
      expect(host.querySelectorAll("[data-composer-row] [data-model-thread]")).toHaveLength(composer ? 1 : 0);
      const picker = host.querySelector<HTMLElement>("[data-model-thread]")!;
      expect(picker.dataset.modelThread).toBe("selected");
      expect(picker.dataset.activeModel).toBe("thread-model");
      expect(picker.dataset.chip).toBe(String(composer));
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
});
