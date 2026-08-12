import * as core from "@actions/core";
import * as github from "@actions/github";
import { loadConfig } from "./config.js";
import { applyTriage } from "./github.js";
import { aiTriage } from "./openai-triage.js";
import { ruleBasedTriage } from "./rules.js";
import type { TargetKind, TriageInput } from "./types.js";

async function run(): Promise<void> {
  const token = core.getInput("github-token", { required: true });
  const apiKey = core.getInput("openai-api-key");
  const model = core.getInput("openai-model") || "gpt-4o-mini";
  const configPath = core.getInput("config-path") || ".github/zh-oss-triage.yml";
  const dryRun = core.getBooleanInput("dry-run");
  const config = await loadConfig(configPath);
  const input = getTriageInput();
  const result = apiKey
    ? await aiTriage(input, config, apiKey, model)
    : ruleBasedTriage(input, config);

  core.info(`Triage result: ${result.kind}, confidence ${result.confidence}`);
  await applyTriage(token, result, dryRun, {
    autoLabel: config.autoLabel,
    autoComment: config.autoComment
  });
}

function getTriageInput(): TriageInput {
  const payload = github.context.payload;
  const target = payload.issue ?? payload.pull_request;

  if (!target) {
    throw new Error("Unsupported event. Expected an issue or pull_request payload.");
  }

  const targetKind: TargetKind = payload.pull_request ? "pull_request" : "issue";
  return {
    targetKind,
    title: target.title ?? "",
    body: target.body ?? "",
    author: target.user?.login ?? "contributor"
  };
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
