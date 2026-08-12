import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import type { TriageConfig, TriageKind } from "./types.js";

const defaultLabels: Record<TriageKind, string> = {
  bug: "type: bug",
  feature: "type: feature",
  docs: "type: docs",
  question: "type: question",
  security: "type: security",
  maintenance: "type: maintenance"
};

export const defaultConfig: TriageConfig = {
  locale: "zh-CN",
  autoLabel: true,
  autoComment: true,
  labels: defaultLabels,
  missingInfoLabel: "needs: info",
  maintainerTone: "friendly"
};

export async function loadConfig(path: string): Promise<TriageConfig> {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = parse(raw) as Partial<TriageConfig> | null;

    return {
      ...defaultConfig,
      ...parsed,
      labels: {
        ...defaultConfig.labels,
        ...(parsed?.labels ?? {})
      }
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return defaultConfig;
    }

    throw error;
  }
}
