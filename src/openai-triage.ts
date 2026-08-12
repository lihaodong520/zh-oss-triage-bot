import OpenAI from "openai";
import type { TriageConfig, TriageInput, TriageResult } from "./types.js";
import { ruleBasedTriage } from "./rules.js";

export async function aiTriage(
  input: TriageInput,
  config: TriageConfig,
  apiKey: string,
  model: string
): Promise<TriageResult> {
  const fallback = ruleBasedTriage(input, config);
  const client = new OpenAI({ apiKey });

  const response = await client.chat.completions.create({
    model,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You triage GitHub issues and pull requests for Chinese open-source maintainers. Return compact JSON only."
      },
      {
        role: "user",
        content: JSON.stringify({
          allowedKinds: ["bug", "feature", "docs", "question", "security", "maintenance"],
          target: input,
          fallback,
          instructions: {
            language: "zh-CN",
            comment: "Write a helpful maintainer-facing Chinese comment. Do not overpromise."
          }
        })
      }
    ]
  });

  const content = response.choices[0]?.message.content;
  if (!content) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(content) as Partial<TriageResult>;
    return {
      kind: parsed.kind ?? fallback.kind,
      confidence: clampConfidence(parsed.confidence),
      labels: normalizeLabels(parsed.labels, fallback.labels),
      missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo.map(String) : fallback.missingInfo,
      comment: typeof parsed.comment === "string" && parsed.comment.trim() ? parsed.comment : fallback.comment
    };
  } catch {
    return fallback;
  }
}

function clampConfidence(value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0.7;
  }

  return Math.max(0, Math.min(1, value));
}

function normalizeLabels(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const labels = value.map(String).filter(Boolean);
  return labels.length > 0 ? labels : fallback;
}
