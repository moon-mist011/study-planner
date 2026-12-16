import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  APP_VERSION,
  decideVersionAction,
  isVersionMismatch,
} from "../modules/app-version.js";

test("detects version mismatch only when both versions are present", () => {
  assert.equal(isVersionMismatch(APP_VERSION), false);
  assert.equal(isVersionMismatch("0"), true);
  assert.equal(isVersionMismatch(""), false);
  assert.equal(isVersionMismatch(null), false);
  assert.equal(isVersionMismatch(undefined), false);
});

test("reloads once on mismatch, then falls back to a banner", () => {
  assert.equal(decideVersionAction({ pageVersion: APP_VERSION }), "none");
  assert.equal(decideVersionAction({ pageVersion: "0", reloadAttempts: 0 }), "reload");
  assert.equal(decideVersionAction({ pageVersion: "0", reloadAttempts: 1 }), "banner");
  assert.equal(decideVersionAction({ pageVersion: "0", reloadAttempts: 5 }), "banner");
});

test("never force-reloads while a dialog is open or the user is editing", () => {
  assert.equal(
    decideVersionAction({ pageVersion: "0", reloadAttempts: 0, hasOpenDialog: true }),
    "banner",
  );
  assert.equal(
    decideVersionAction({ pageVersion: "0", reloadAttempts: 0, isEditing: true }),
    "banner",
  );
});

test("keeps every version marker in sync", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const indexSource = read("../index.html");
  const adminSource = read("../admin.html");
  const appSource = read("../app.js");
  const adminJsSource = read("../admin.js");
  const stateModelSource = read("../modules/state-model.js");
  const swSource = read("../sw.js");

  for (const html of [indexSource, adminSource]) {
    assert.match(html, new RegExp(`<meta name="app-version" content="${APP_VERSION}" />`));
    assert.match(html, new RegExp(`styles\\.css\\?v=${APP_VERSION}`));
  }
  assert.match(indexSource, new RegExp(`app\\.js\\?v=${APP_VERSION}`));
  assert.match(adminSource, new RegExp(`admin\\.js\\?v=${APP_VERSION}`));
  assert.match(swSource, new RegExp(`study-agile-v${APP_VERSION}`));
  assert.match(swSource, /modules\/app-version\.js/);

  // ローカルモジュール参照はすべて同じ ?v= を付け、古いモジュールを掴まない。
  for (const source of [appSource, adminJsSource, stateModelSource]) {
    const imports = [...source.matchAll(/from "(\.{1,2}\/[^"]+\.js)(?:\?v=(\d+))?"/g)];
    assert.ok(imports.length > 0);
    for (const [, , version] of imports) {
      assert.equal(version, APP_VERSION);
    }
  }
});
