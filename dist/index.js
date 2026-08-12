import fs from "node:fs";

const defaultConfig = {
  autoLabel: true,
  autoComment: true,
  labels: {
    bug: "type: bug",
    feature: "type: feature",
    docs: "type: docs",
    question: "type: question",
    security: "type: security",
    maintenance: "type: maintenance"
  },
  missingInfoLabel: "needs: info",
  maintainerTone: "friendly"
};

const kindKeywords = {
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
  docs: [{ label: "文档位置", keywords: ["readme", "docs", "文档", "链接", "位置"] }],
  question: [{ label: "已尝试的方法", keywords: ["尝试", "试过", "搜索", "文档"] }],
  security: [{ label: "影响范围", keywords: ["影响", "范围", "版本", "风险"] }],
  maintenance: [{ label: "维护动机", keywords: ["原因", "动机", "为了", "升级", "依赖"] }]
};

const prRequirements = [
  { label: "变更动机", keywords: ["动机", "原因", "why", "fixes", "close"] },
  { label: "测试方式", keywords: ["测试", "test", "验证"] },
  { label: "影响范围", keywords: ["影响", "breaking", "兼容", "风险"] }
];

async function main() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const token = getInput("github-token", true);
  const openaiApiKey = getInput("openai-api-key", false);
  const model = getInput("openai-model", false) || "gpt-4o-mini";
  const dryRun = getInput("dry-run", false).toLowerCase() === "true";
  const config = loadConfig(getInput("config-path", false) || ".github/zh-oss-triage.yml");

  if (!eventPath) {
    throw new Error("GITHUB_EVENT_PATH is missing.");
  }

  const payload = JSON.parse(fs.readFileSync(eventPath, "utf8"));
  const input = getTriageInput(payload);
  const fallback = ruleBasedTriage(input, config);
  const result = openaiApiKey ? await aiTriage(input, config, fallback, openaiApiKey, model) : fallback;

  console.log(`Triage result: ${result.kind}, confidence ${result.confidence}`);
  await applyTriage(payload, token, result, dryRun, config);
}

function getInput(name, required) {
  const key = `INPUT_${name.replace(/ /g, "_").replace(/-/g, "_").toUpperCase()}`;
  const value = process.env[key] || "";
  if (required && !value) {
    throw new Error(`Input required and not supplied: ${name}`);
  }
  return value;
}

function loadConfig(path) {
  if (!fs.existsSync(path)) {
    return defaultConfig;
  }

  const raw = fs.readFileSync(path, "utf8");
  return {
    ...defaultConfig,
    autoLabel: readBoolean(raw, "autoLabel", defaultConfig.autoLabel),
    autoComment: readBoolean(raw, "autoComment", defaultConfig.autoComment),
    missingInfoLabel: readString(raw, "missingInfoLabel", defaultConfig.missingInfoLabel),
    maintainerTone: readString(raw, "maintainerTone", defaultConfig.maintainerTone),
    labels: {
      ...defaultConfig.labels,
      ...readLabels(raw)
    }
  };
}

function readBoolean(raw, key, fallback) {
  const match = raw.match(new RegExp(`^${key}:\\s*(true|false)\\s*$`, "m"));
  return match ? match[1] === "true" : fallback;
}

function readString(raw, key, fallback) {
  const match = raw.match(new RegExp(`^${key}:\\s*"?([^"\\n]+)"?\\s*$`, "m"));
  return match ? match[1].trim() : fallback;
}

function readLabels(raw) {
  const labels = {};
  for (const kind of Object.keys(defaultConfig.labels)) {
    const match = raw.match(new RegExp(`^\\s+${kind}:\\s*"?([^"\\n]+)"?\\s*$`, "m"));
    if (match) {
      labels[kind] = match[1].trim();
    }
  }
  return labels;
}

function getTriageInput(payload) {
  const target = payload.issue || payload.pull_request;
  if (!target) {
    throw new Error("Unsupported event. Expected issue or pull_request payload.");
  }

  return {
    targetKind: payload.pull_request ? "pull_request" : "issue",
    title: target.title || "",
    body: target.body || "",
    author: target.user?.login || "contributor"
  };
}

function ruleBasedTriage(input, config) {
  const text = `${input.title}\n${input.body}`.toLowerCase();
  const scores = Object.entries(kindKeywords)
    .map(([kind, keywords]) => ({
      kind,
      score: keywords.reduce((sum, keyword) => sum + (text.includes(keyword.toLowerCase()) ? 1 : 0), 0)
    }))
    .sort((a, b) => b.score - a.score);

  const kind = scores[0]?.score ? scores[0].kind : input.targetKind === "pull_request" ? "maintenance" : "question";
  const missingInfo = findMissingInfo(input, kind);
  const labels = [config.labels[kind]];

  if (missingInfo.length > 0) {
    labels.push(config.missingInfoLabel);
  }

  return {
    kind,
    confidence: Math.min(0.9, 0.45 + (scores[0]?.score || 0) * 0.12),
    labels,
    missingInfo,
    comment: buildComment(input, kind, missingInfo, config)
  };
}

function findMissingInfo(input, kind) {
  const text = `${input.title}\n${input.body}`.toLowerCase();
  const requirements = input.targetKind === "pull_request" ? prRequirements : issueRequirements[kind];

  return requirements
    .filter((requirement) => !requirement.keywords.some((keyword) => text.includes(keyword.toLowerCase())))
    .map((requirement) => requirement.label);
}

function buildComment(input, kind, missingInfo, config) {
  const greeting =
    config.maintainerTone === "direct"
      ? "感谢提交。"
      : `感谢 @${input.author} 提交这个${input.targetKind === "pull_request" ? " PR" : " issue"}。`;
  const typeLine = `我先把它归类为 **${kind}**，方便维护者后续处理。`;

  if (missingInfo.length === 0) {
    return `${greeting}\n\n${typeLine}\n\n目前信息比较完整，维护者可以直接进入确认、复现或代码审查。`;
  }

  const missingLines = missingInfo.map((item) => `- ${item}`).join("\n");
  return `${greeting}\n\n${typeLine}\n\n为了让维护者更快处理，请补充以下信息：\n\n${missingLines}\n\n补充后这个条目会更容易被复现、评估和合并。`;
}

async function aiTriage(input, config, fallback, apiKey, model) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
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
            allowedKinds: Object.keys(kindKeywords),
            target: input,
            fallback,
            instructions: {
              language: "zh-CN",
              comment: "Write a helpful maintainer-facing Chinese comment. Do not overpromise."
            }
          })
        }
      ]
    })
  });

  if (!response.ok) {
    console.log(`OpenAI request failed with ${response.status}; using rule-based result.`);
    return fallback;
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(content);
    return {
      kind: kindKeywords[parsed.kind] ? parsed.kind : fallback.kind,
      confidence: clampConfidence(parsed.confidence),
      labels: Array.isArray(parsed.labels) && parsed.labels.length > 0 ? parsed.labels.map(String) : fallback.labels,
      missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo.map(String) : fallback.missingInfo,
      comment: typeof parsed.comment === "string" && parsed.comment.trim() ? parsed.comment : fallback.comment
    };
  } catch {
    return fallback;
  }
}

function clampConfidence(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.7;
}

async function applyTriage(payload, token, result, dryRun, config) {
  const issueNumber = payload.issue?.number || payload.pull_request?.number;
  const repoFullName = process.env.GITHUB_REPOSITORY || "";
  const [owner, repo] = repoFullName.split("/");

  if (!issueNumber || !owner || !repo) {
    throw new Error("Missing GitHub issue/PR or repository context.");
  }

  if (dryRun) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (config.autoLabel && result.labels.length > 0) {
    await githubRequest(token, "POST", `/repos/${owner}/${repo}/issues/${issueNumber}/labels`, {
      labels: result.labels
    });
  }

  if (config.autoComment && result.comment.trim()) {
    await githubRequest(token, "POST", `/repos/${owner}/${repo}/issues/${issueNumber}/comments`, {
      body: result.comment
    });
  }
}

async function githubRequest(token, method, path, body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "content-type": "application/json",
      "x-github-api-version": "2022-11-28"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub API request failed with ${response.status}: ${text}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
