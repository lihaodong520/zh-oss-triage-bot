import type { TriageConfig, TriageInput, TriageKind, TriageResult } from "./types.js";

const kindKeywords: Record<TriageKind, string[]> = {
  bug: ["bug", "报错", "错误", "异常", "崩溃", "失败", "复现", "不工作"],
  feature: ["feature", "功能", "建议", "希望", "支持", "新增", "增强"],
  docs: ["docs", "文档", "说明", "readme", "typo", "错别字", "示例"],
  question: ["question", "问题", "请问", "如何", "怎么", "咨询", "求助"],
  security: ["security", "漏洞", "安全", "xss", "csrf", "rce", "注入", "泄露"],
  maintenance: ["refactor", "重构", "依赖", "升级", "ci", "workflow", "release", "维护"]
};

const issueRequirements = {
  bug: [
    { label: "复现步骤", keywords: ["复现", "步骤", "step"] },
    { label: "期望结果", keywords: ["期望", "expected"] },
    { label: "实际结果", keywords: ["实际", "actual", "报错"] },
    { label: "环境信息", keywords: ["环境", "版本", "系统", "node", "python", "浏览器"] }
  ],
  feature: [
    { label: "使用场景", keywords: ["场景", "需求", "为什么", "use case"] },
    { label: "期望行为", keywords: ["期望", "希望", "应该"] }
  ],
  docs: [
    { label: "文档位置", keywords: ["readme", "docs", "文档", "链接", "位置"] }
  ],
  question: [
    { label: "已尝试的方法", keywords: ["尝试", "试过", "搜索", "文档"] }
  ],
  security: [
    { label: "影响范围", keywords: ["影响", "范围", "版本", "风险"] }
  ],
  maintenance: [
    { label: "维护动机", keywords: ["原因", "动机", "为了", "升级", "依赖"] }
  ]
} satisfies Record<TriageKind, Array<{ label: string; keywords: string[] }>>;

const prRequirements = [
  { label: "变更动机", keywords: ["动机", "原因", "why", "fixes", "close"] },
  { label: "测试方式", keywords: ["测试", "test", "验证"] },
  { label: "影响范围", keywords: ["影响", "breaking", "兼容", "风险"] }
];

export function ruleBasedTriage(input: TriageInput, config: TriageConfig): TriageResult {
  const text = `${input.title}\n${input.body}`.toLowerCase();
  const scores = Object.entries(kindKeywords).map(([kind, keywords]) => ({
    kind: kind as TriageKind,
    score: keywords.reduce((sum, keyword) => sum + (text.includes(keyword.toLowerCase()) ? 1 : 0), 0)
  }));

  scores.sort((a, b) => b.score - a.score);
  const kind = scores[0]?.score ? scores[0].kind : input.targetKind === "pull_request" ? "maintenance" : "question";
  const missingInfo = findMissingInfo(input, kind);
  const labels = [config.labels[kind]];

  if (missingInfo.length > 0) {
    labels.push(config.missingInfoLabel);
  }

  return {
    kind,
    confidence: Math.min(0.9, 0.45 + (scores[0]?.score ?? 0) * 0.12),
    labels,
    missingInfo,
    comment: buildComment(input, kind, missingInfo, config)
  };
}

function findMissingInfo(input: TriageInput, kind: TriageKind): string[] {
  const text = `${input.title}\n${input.body}`.toLowerCase();
  const requirements = input.targetKind === "pull_request" ? prRequirements : issueRequirements[kind];

  return requirements
    .filter((requirement) => !requirement.keywords.some((keyword) => text.includes(keyword.toLowerCase())))
    .map((requirement) => requirement.label);
}

function buildComment(
  input: TriageInput,
  kind: TriageKind,
  missingInfo: string[],
  config: TriageConfig
): string {
  const greeting = config.maintainerTone === "direct" ? "感谢提交。" : `感谢 @${input.author} 提交这个${input.targetKind === "pull_request" ? " PR" : " issue"}。`;
  const typeLine = `我先把它归类为 **${kind}**，方便维护者后续处理。`;

  if (missingInfo.length === 0) {
    return `${greeting}\n\n${typeLine}\n\n目前信息比较完整，维护者可以直接进入确认、复现或代码审查。`;
  }

  const missingLines = missingInfo.map((item) => `- ${item}`).join("\n");
  return `${greeting}\n\n${typeLine}\n\n为了让维护者更快处理，请补充以下信息：\n\n${missingLines}\n\n补充后这个条目会更容易被复现、评估和合并。`;
}
