import assert from "node:assert/strict";
import test from "node:test";
import { defaultConfig } from "./config.js";
import { ruleBasedTriage } from "./rules.js";

test("detects bug reports and missing reproduction details", () => {
  const result = ruleBasedTriage(
    {
      targetKind: "issue",
      title: "启动时报错",
      body: "运行 npm start 失败，版本是 1.2.0。",
      author: "alice"
    },
    defaultConfig
  );

  assert.equal(result.kind, "bug");
  assert.ok(result.labels.includes("type: bug"));
  assert.ok(result.labels.includes("needs: info"));
  assert.ok(result.missingInfo.includes("复现步骤"));
});

test("detects pull request maintenance work", () => {
  const result = ruleBasedTriage(
    {
      targetKind: "pull_request",
      title: "升级 CI workflow",
      body: "为了支持 Node 20，已测试 npm test。",
      author: "bob"
    },
    defaultConfig
  );

  assert.equal(result.kind, "maintenance");
  assert.ok(result.comment.includes("PR"));
});
