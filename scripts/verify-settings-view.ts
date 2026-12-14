import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchVerificationServer } from "./control-seira.ts";
import { CHROME_PATH, openHeadlessChrome, type HeadlessPage } from "./testing/headless-chrome.ts";
import { fixtureApi } from "./testing/preview-fixture.ts";

const dist = resolve(import.meta.dirname, "../dist");
const output = resolve(process.argv[2] ?? ".seira-scratch/verify-evidence/settings-view");
assert(existsSync(join(dist, "index.html")), "Run pnpm build before this check.");
assert(existsSync(CHROME_PATH), "Set SEIRA_CDP_CHROME to the Chrome executable.");
mkdirSync(output, { recursive: true });

async function checkView(page: HeadlessPage, url: string, skin: string, narrow: boolean) {
  const viewport = (width: number, height: number) =>
    page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await viewport(1280, 800);
  const preferences = {
    "seira-advanced-mode": "panel", "seira-skin": skin, "seira-analytics-opt-out": "1", "seira-email-gate": "skipped",
    "seira-simple-mode-prompt": "1", "teams-2026-11": "1", "grok-move-2026-11": "1", "whats-new-2026-11": "1",
    "github-star-dismissed": "1",
  };
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "Object.assign(localStorage, " + JSON.stringify(preferences) + ")",
  });
  const navigation = await page.send("Page.navigate", { url });
  assert(!navigation.errorText, navigation.errorText);
  await page.until("document.documentElement.dataset.skin === " + JSON.stringify(skin));
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  for (const target of ["sidebar.account", "sidebar.settings"]) {
    const item = `document.querySelector('[data-ui="${target}"]')`;
    await page.until(item + "?.getClientRects().length");
    await page.evaluate(item + ".click()");
  }
  await page.until("document.querySelector('[data-settings-sheet] nav [data-settings-view-link]')");
  if (narrow) await viewport(390, 844);
  await page.until(`!!document.querySelector('[data-settings-content]') === ${!narrow}`);
  await page.evaluate("document.fonts.ready.then(() => true)");
  const bounds = await page.evaluate(`(() => {
    const link = document.querySelector('[data-settings-sheet] nav button[data-settings-view-link]');
    const label = [...link.querySelectorAll('span')].find(span => span.textContent === 'Panel');
    if (!label) return null;
    const range = document.createRange();
    range.selectNodeContents(label);
    const button = link.getBoundingClientRect();
    const column = link.closest('nav').getBoundingClientRect();
    const text = range.getBoundingClientRect();
    const contains = (outer, inner) => inner.width > 0 && inner.height > 0 &&
      outer.left <= inner.left && inner.right <= outer.right && outer.top <= inner.top && inner.bottom <= outer.bottom;
    const x = button.right - 2, y = button.top + button.height / 2;
    return {
      x, y, column: column.toJSON(), button: button.toJSON(), text: text.toJSON(),
      inside: contains(column, button) && contains(button, text) && contains(label.getBoundingClientRect(), text),
      visible: label.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && label.scrollWidth <= label.clientWidth,
      hit: link.contains(document.elementFromPoint(x, y)) && link.contains(document.elementFromPoint(text.right - 1, y)),
    };
  })()`);
  const name = skin + (narrow ? "-narrow" : "-wide");
  writeFileSync(join(output, name + "-nav.png"), await page.capture());
  assert(bounds, name + ": Missing Panel label");
  assert(bounds.inside && bounds.visible && bounds.hit, name + ": " + JSON.stringify(bounds));
  const { x, y } = bounds;
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  for (const type of ["mousePressed", "mouseReleased"]) {
    await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  }
  await page.until(`document.activeElement?.matches(
    '[data-settings-page-body="appearance"] [data-settings-block="view"] [data-settings-mode="panel"][aria-checked="true"]'
  )`);
  writeFileSync(join(output, name + "-view.png"), await page.capture());
  console.log("PASS", name, JSON.stringify(bounds));
}

const fixture = await launchVerificationServer({}, undefined, undefined, undefined, undefined, undefined, [], dist);
let page: HeadlessPage | undefined;
try {
  const { url, dataDir } = fixture.info;
  const api = fixtureApi(url, { headers: { origin: url } });
  await api("PATCH", "/api/config", { language: "en" });
  for (const bot of (await api("GET", "/api/bots")).bots) {
    if (bot.defaultBot) await api("PATCH", "/api/bots/" + bot.id, { welcomed: true });
  }
  const profile = join(dataDir, "chrome");
  mkdirSync(profile);
  page = await openHeadlessChrome(profile, true);
  await page.send("Page.enable");
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  for (const narrow of [false, true]) {
    for (const skin of ["midnight", "daylight"]) await checkView(page, url, skin, narrow);
  }
} finally {
  page?.close();
  await fixture.close();
}
