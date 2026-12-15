import assert from "node:assert/strict";
import test from "node:test";
import { getAnalyticsSubjectColor } from "../modules/analytics.js";

test("provides 30 distinct colors with a spread of hues", () => {
  const colors = Array.from({ length: 30 }, (_, index) => getAnalyticsSubjectColor(index));
  const hues = colors.slice(0, 15).map((color) => Number(color.match(/^hsl\((\d+)/)[1]));
  const sortedHues = [...hues].sort((a, b) => a - b);
  const smallestHueGap = Math.min(
    ...sortedHues.slice(1).map((hue, index) => hue - sortedHues[index]),
    360 - sortedHues.at(-1) + sortedHues[0],
  );

  assert.equal(new Set(colors).size, 30);
  assert.ok(smallestHueGap >= 18);
  assert.ok(hues.some((hue) => hue >= 190 && hue <= 235));
  assert.ok(hues.some((hue) => hue < 180 || hue > 235));
});

test("assigns stable colors to subjects beyond the 30-color palette", () => {
  const color = getAnalyticsSubjectColor(30);

  assert.match(color, /^hsl\(\d+ 54% \d+%\)$/);
  assert.equal(getAnalyticsSubjectColor(30), color);
});
