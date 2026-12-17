import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// app.js / admin.js / modules 配下から import されるローカルモジュールが、
// すべて sw.js の APP_FILES（プリキャッシュ対象）に含まれることを検証する。
// 新規モジュールを切り出したときに登録漏れが起きないようにするためのテスト。
test("precaches every imported local module in the service worker", () => {
  const swSource = read("../sw.js");
  const appFilesMatch = swSource.match(/const APP_FILES = \[([\s\S]*?)\];/);
  assert.ok(appFilesMatch, "APP_FILES not found in sw.js");
  const appFiles = new Set(
    [...appFilesMatch[1].matchAll(/"([^"]+)"/g)].map(([, entry]) => entry),
  );

  const imported = new Set();
  const collect = (source, baseDir) => {
    for (const [, specifier] of source.matchAll(/from "(\.{1,2}\/[^"]+\.js)(?:\?v=\d+)?"/g)) {
      // "./modules/x.js" -> "./modules/x.js"、modules内 "./x.js" -> "./modules/x.js"
      const normalized = specifier.startsWith("./modules/")
        ? specifier
        : `${baseDir}${specifier.slice(2)}`;
      imported.add(normalized);
    }
  };

  collect(read("../app.js"), "./");
  collect(read("../admin.js"), "./");
  for (const file of readdirSync(new URL("../modules/", import.meta.url))) {
    if (file.endsWith(".js")) collect(read(`../modules/${file}`), "./modules/");
  }

  assert.ok(imported.size > 0);
  for (const modulePath of imported) {
    assert.ok(
      appFiles.has(modulePath),
      `${modulePath} is imported but missing from APP_FILES in sw.js`,
    );
  }
});
