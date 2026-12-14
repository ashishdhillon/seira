// @vitest-environment happy-dom
// The composer paints a fade band above its own box, so the transcript has to reserve that reach: the last row of a
// scrolled transcript must come to rest clear of the band, not inside it. This renders the composer, measures where the
// band sits and where the last row lands, and checks the two do not overlap.
import { createElement, useRef } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Bot } from "@/state/store";
import { useComposerDockPad } from "@/lib/composer-dock";

const fixture = vi.hoisted(() => ({
  advanced: false,
  admin: true,
  agentsMcp: true,
  dispatch: vi.fn(),
  call: null as Record<string, unknown> | null,
  groupCall: null as Record<string, unknown> | null,
  liveCall: null as unknown,
  config: undefined as unknown,
  board: vi.fn(async (_threadId: string) => ({ id: "wb1" })),
}));
const ENGINE = "claude-3f0c2b1e-9d1a-4c55-8a51-0a3a27e2b7c";
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({
    state: { ...original.initialState, config: fixture.config ?? original.initialState.config, bots: [bot], liveCall: fixture.liveCall, instances: [{
      instanceId: ENGINE, driverKind: "claudeAgent", displayName: "Claude", capabilities: { agentsMcp: fixture.agentsMcp },
    }] },
    dispatch: fixture.dispatch,
  }) };
});
vi.mock("@/state/whiteboard-boards", () => ({ createAndOpenWhiteboard: (threadId: string) => fixture.board(threadId) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/cloud-guest", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/cloud-guest")>(), useReactor: () => "user" }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => fixture.admin }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced, setAdvancedMode: vi.fn() }));
vi.mock("./CallView", () => ({ CallButton: (props: Record<string, unknown>) => {
  fixture.call = props;
  return null;
} }));
vi.mock("./GroupCallView", () => ({ GroupCallButton: (props: Record<string, unknown>) => {
  fixture.groupCall = props;
  return null;
} }));

import { Composer } from "./Composer";

const bot: Bot = {
  id: "atlas", threadId: "atlas-thread", name: "Atlas", title: "", description: "",
  color: "purple", notifications: false, unread: false, busy: false, messages: [], approvalMode: "ask",
  modelSelection: { instanceId: ENGINE, model: "fake" },
};

const FRAME_BOTTOM = 600;
const BAND_HEIGHT = 32;
const ROW_HEIGHT = 40;
const GAP = 24;

function box(top: number, bottom: number): DOMRect {
  return { top, bottom, height: bottom - top, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

/** The reserved space in pixels: the measured composer, the band's reach, and the gap the transcript keeps. */
function reservedPx(value: string): number {
  const px = [...value.matchAll(/([\d.]+)px/g)].reduce((sum, match) => sum + Number(match[1]), 0);
  const rem = [...value.matchAll(/([\d.]+)rem/g)].reduce((sum, match) => sum + Number(match[1]) * 16, 0);
  return px + rem;
}

let root: Root;
let container: HTMLDivElement;

/** The chat frame: the transcript above, the composer dock pinned to the bottom of it. */
function Frame({ runCard = false }: { runCard?: boolean }) {
  const dockRef = useRef<HTMLDivElement>(null);
  const dock = useComposerDockPad(dockRef);
  return createElement(
    "div",
    null,
    createElement(
      "div",
      { "data-transcript": "", "data-pad": dock.pad, style: { paddingBottom: dock.pad } },
      createElement("div", { "data-row": "" }, "thinking text"),
    ),
    createElement(
      "div",
      { "data-dock": "", ref: dockRef },
      runCard ? createElement("div", { "data-run-card": "" }) : null,
      createElement(Composer, { bot }),
    ),
  );
}

/** The layout a browser would give: the dock at the bottom of the frame, the band where the composer paints it. */
function stubLayout(dockTop: number, bandTop: number) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.hasAttribute("data-dock")) return box(dockTop, FRAME_BOTTOM);
    if (this.matches("[data-composer-fade]")) return box(bandTop, bandTop + BAND_HEIGHT);
    if (this.matches("[data-look=composer]")) return box(dockTop, FRAME_BOTTOM);
    if (this.hasAttribute("data-transcript")) return box(0, FRAME_BOTTOM);
    if (this.hasAttribute("data-row")) {
      const transcript = this.closest("[data-transcript]") as HTMLElement;
      const rest = reservedPx(transcript.getAttribute("data-pad") ?? "");
      return box(FRAME_BOTTOM - rest - ROW_HEIGHT, FRAME_BOTTOM - rest);
    }
    return box(0, 0);
  });
}

const render = (runCard = false) => flushSync(() => root.render(createElement(Frame, { runCard })));
const bandRect = () => container.querySelector("[data-composer-fade]")!.getBoundingClientRect();
const rowRect = () => container.querySelector("[data-row]")!.getBoundingClientRect();
const reserved = () => (container.querySelector("[data-transcript]") as HTMLElement).style.paddingBottom;

beforeEach(() => {
  fixture.advanced = false;
  fixture.admin = true;
  fixture.agentsMcp = true;
  fixture.liveCall = null;
  fixture.config = undefined;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  flushSync(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the transcript and the composer's fade band", () => {
  it("rests the last row clear of the band, so the last line of a message is never under it", () => {
    stubLayout(FRAME_BOTTOM - 60, FRAME_BOTTOM - 60 - BAND_HEIGHT);
    render();
    expect(container.querySelector("[data-composer-fade]")).not.toBeNull();
    expect(reservedPx(reserved())).toBe(60 + BAND_HEIGHT + GAP);
    expect(rowRect().bottom).toBeLessThanOrEqual(bandRect().top);
  });

  it("keeps the row clear in Advanced mode when no run card sits above the composer", () => {
    fixture.advanced = true;
    stubLayout(FRAME_BOTTOM - 60, FRAME_BOTTOM - 60 - BAND_HEIGHT);
    render();
    expect(reservedPx(reserved())).toBe(60 + BAND_HEIGHT + GAP);
    expect(rowRect().bottom).toBeLessThanOrEqual(bandRect().top);
  });

  it("reserves nothing extra when the run card above the composer already covers the band", () => {
    fixture.advanced = true;
    stubLayout(FRAME_BOTTOM - 120, FRAME_BOTTOM - 60 - BAND_HEIGHT);
    render(true);
    expect(reservedPx(reserved())).toBe(120 + GAP);
    expect(rowRect().bottom).toBeLessThanOrEqual(bandRect().top);
  });
});
