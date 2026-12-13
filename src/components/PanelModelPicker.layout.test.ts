import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const chatViewSource = readFileSync(new URL("./ChatView.tsx", import.meta.url), "utf8");
const composerSource = readFileSync(new URL("./Composer.tsx", import.meta.url), "utf8");
const modelPickerSource = readFileSync(new URL("./ModelPicker.tsx", import.meta.url), "utf8");

describe("Panel mode model picker placement (#1367)", () => {
  it("hides the header ModelPicker in ChatView when Panel layout renders it in the composer", () => {
    expect(chatViewSource).toContain('import { usePanelLayout } from "@/lib/panel-layout";');
    expect(chatViewSource).toContain("const modelInComposer = panelLayout && canWrite !== false;");
    expect(chatViewSource).toContain("{!phone && !modelInComposer && <ModelPicker key={bot.threadId} bot={bot} threadId={bot.threadId} />}");
  });

  it("renders ModelPicker as a composer chip in Composer when Panel layout is active", () => {
    expect(composerSource).toContain('import { usePanelLayout } from "@/lib/panel-layout";');
    expect(composerSource).toContain('import { ModelPicker } from "./ModelPicker";');
    expect(composerSource).toContain("{panelLayout && bot && !group && <ModelPicker key={bot.threadId} bot={bot} threadId={bot.threadId} chip />}");
  });

  it("styles ModelPicker with COMPOSER_CHIP and positions the thread-models notice above the composer when chip is set", () => {
    expect(modelPickerSource).toContain('import { COMPOSER_CHIP } from "./composer-simple";');
    expect(modelPickerSource).toContain("const headerFloating = !contained && !chip;");
    expect(modelPickerSource).toContain("chip\n          ? cn(COMPOSER_CHIP,");
    expect(modelPickerSource).toContain('chip ? "bottom-full left-0 mb-1" : "right-0 top-full mt-1"');
  });
});
