export type TriageKind =
  | "bug"
  | "feature"
  | "docs"
  | "question"
  | "security"
  | "maintenance";

export type TargetKind = "issue" | "pull_request";

export interface TriageConfig {
  locale: string;
  autoLabel: boolean;
  autoComment: boolean;
  labels: Record<TriageKind, string>;
  missingInfoLabel: string;
  maintainerTone: "friendly" | "direct";
}

export interface TriageInput {
  targetKind: TargetKind;
  title: string;
  body: string;
  author: string;
  changedFiles?: string[];
}

export interface TriageResult {
  kind: TriageKind;
  confidence: number;
  labels: string[];
  missingInfo: string[];
  comment: string;
}
