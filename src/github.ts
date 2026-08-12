import * as github from "@actions/github";
import type { TriageResult } from "./types.js";

export async function applyTriage(
  token: string,
  result: TriageResult,
  dryRun: boolean,
  options: { autoLabel: boolean; autoComment: boolean }
): Promise<void> {
  const context = github.context;
  const issueNumber = context.payload.issue?.number ?? context.payload.pull_request?.number;

  if (!issueNumber) {
    throw new Error("This action only supports issue and pull_request events.");
  }

  if (dryRun) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const octokit = github.getOctokit(token);
  const base = {
    owner: context.repo.owner,
    repo: context.repo.repo,
    issue_number: issueNumber
  };

  if (options.autoLabel && result.labels.length > 0) {
    await octokit.rest.issues.addLabels({
      owner: base.owner,
      repo: base.repo,
      issue_number: base.issue_number,
      labels: result.labels
    });
  }

  if (options.autoComment && result.comment.trim()) {
    await octokit.rest.issues.createComment({
      ...base,
      body: result.comment
    });
  }
}
