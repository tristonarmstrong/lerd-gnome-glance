import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Theme from "../lib/theme.js";

const css = readFileSync(new URL("../stylesheet.css", import.meta.url), "utf8");

// The colour the stylesheet gives a tone, on the dark or the light shell.
function color(tone, light = false) {
  const scope = light ? "\\.lerd-light " : "";
  const found = css.match(new RegExp(`^${scope}\\.lerd-tone-${tone} \\{ color: (#[0-9a-f]{6}); \\}`, "m"));
  assert.ok(found, `no ${light ? "light" : "dark"} colour for ${tone}`);
  return found[1];
}

// Relative luminance and contrast ratio, WCAG 2.1.
function luminance(hex) {
  const channel = (v) => {
    const c = parseInt(hex.slice(v, v + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(hex, backgroundHex) {
  const a = luminance(hex);
  const b = luminance(backgroundHex);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const tones = ["ok", "warn", "bad", "idle", "muted"].concat(Theme.WORKER_KIND_NAMES.map((k) => `worker-${k}`));

// A card on the popup: #414145 on the dark shell, #efeff0 on the light one.
test("every state colour clears 3:1 on a card of its own shell style", () => {
  for (const [light, background] of [[false, "#414145"], [true, "#efeff0"]]) {
    for (const tone of tones) {
      const c = color(tone, light);
      assert.ok(contrast(c, background) >= 3, `${tone} ${c} is ${contrast(c, background).toFixed(2)}:1 on ${background}`);
    }
  }
});

test("the light shell takes the darker set", () => {
  assert.equal(color("ok", true), "#047857");
  assert.equal(color("warn", true), "#a16207");
  assert.equal(color("bad", true), "#b91c1c");
});

test("levels map to tones", () => {
  assert.equal(Theme.levelTone("ok"), "ok");
  assert.equal(Theme.levelTone("warn"), "warn");
  assert.equal(Theme.levelTone("down"), "bad");
});

test("a service that is down but not broken is muted, not red", () => {
  assert.equal(Theme.serviceTone({ up: false, broken: false }), "muted");
  assert.equal(Theme.serviceTone({ up: false, broken: true }), "bad");
});

test("a stopped worker is muted", () => {
  assert.equal(Theme.workerTone("queue", false), "muted");
  assert.equal(Theme.workerTone("queue", true), "worker-queue");
});

test("an unknown worker kind falls back to the running colour", () => {
  assert.equal(Theme.workerTone("octane", true), "ok");
});

test("sites and flags read from the same set", () => {
  assert.equal(Theme.siteTone("suspended"), "idle");
  assert.equal(Theme.siteTone("paused"), "muted");
  assert.equal(Theme.flagTone(false), "bad");
});

test("a meter warns as it fills", () => {
  assert.equal(Theme.meterTone(10, "idle"), "idle");
  assert.equal(Theme.meterTone(60, "ok"), "warn");
  assert.equal(Theme.meterTone(85, "ok"), "bad");
});
