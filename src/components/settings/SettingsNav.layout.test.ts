import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("SettingsNav view switcher layout", () => {
  it("stacks the label above a full-width picker in the 220px desktop nav so the Panel pill does not overflow", () => {
    const navSrc = readFileSync(join(__dirname, "SettingsNav.tsx"), "utf8");
    const footerMatch = navSrc.match(/function AdvancedModeFooter[\s\S]*?\n\}/);
    expect(footerMatch).not.toBeNull();
    const footer = footerMatch![0];
    expect(footer).toContain("flex-col items-stretch");
    expect(footer).toContain('className={narrow ? undefined : "w-full"}');

    const pickerSrc = readFileSync(join(__dirname, "InterfaceModePicker.tsx"), "utf8");
    expect(pickerSrc).toContain("min-w-0 flex-1");
  });
});
