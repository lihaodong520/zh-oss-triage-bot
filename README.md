# zh-oss-triage-bot

GitHub Issue/PR Triage Bot for Chinese OSS Maintainers.

![CI](https://github.com/your-name/zh-oss-triage-bot/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)
![GitHub Action](https://img.shields.io/badge/GitHub%20Action-ready-blue)

> 给中文开源维护者用的 issue/PR 分诊助手：少问重复问题，多做真正的维护。

这个项目面向中文开源维护者：它会在 issue 和 pull request 创建或更新时，自动识别类型、补全维护者需要的信息、给出下一步建议，并可选择自动打标签和评论。

## 为什么做这个项目

中文开源项目经常遇到这些维护负担：

- issue 标题模糊，缺少复现步骤、版本号、系统环境。
- PR 没有说明动机、测试方式和影响范围。
- 维护者需要反复询问同样的信息。
- 新贡献者不知道怎样把问题描述清楚。

`zh-oss-triage-bot` 的目标不是替代维护者，而是把重复的分诊工作自动化，让维护者把时间留给真正的代码审查、设计讨论和版本发布。

## 功能

- 自动判断 issue/PR 类型：bug、feature、docs、question、security、maintenance。
- 自动识别缺失信息：复现步骤、期望结果、实际结果、环境、测试说明、关联 issue。
- 自动生成中文维护者评论。
- 自动添加标签。
- 没有 OpenAI API key 时可使用规则模式，方便开源项目低成本启用。
- 支持 dry-run，适合先在仓库中观察效果。

## Demo

当用户提交一个信息不完整的 bug issue：

```text
标题：启动时报错
内容：运行 npm start 失败，版本是 1.2.0。
```

Bot 会自动添加：

```text
type: bug
needs: info
```

并回复：

```text
感谢 @alice 提交这个 issue。

我先把它归类为 bug，方便维护者后续处理。

为了让维护者更快处理，请补充以下信息：

- 复现步骤
- 期望结果
```

## 快速开始

在你的仓库中创建 `.github/workflows/triage.yml`：

```yaml
name: Chinese OSS Triage

on:
  issues:
    types: [opened, edited, reopened]
  pull_request_target:
    types: [opened, edited, reopened, synchronize]

permissions:
  issues: write
  pull-requests: write
  contents: read

jobs:
  triage:
    runs-on: ubuntu-latest
    steps:
      - uses: your-name/zh-oss-triage-bot@v0.1.0
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          openai-api-key: ${{ secrets.OPENAI_API_KEY }}
```

如果暂时不想使用 OpenAI API，可以省略 `openai-api-key`。Bot 会自动使用规则模式。

## 配置

可选配置文件：`.github/zh-oss-triage.yml`

```yaml
locale: zh-CN
autoLabel: true
autoComment: true
labels:
  bug: "type: bug"
  feature: "type: feature"
  docs: "type: docs"
  question: "type: question"
  security: "type: security"
  maintenance: "type: maintenance"
missingInfoLabel: "needs: info"
maintainerTone: "friendly"
```

## 本地开发

```bash
npm install
npm run build
npm test
```

## 项目状态

这是一个早期版本，优先覆盖中文维护场景。欢迎提交 issue 描述你的仓库维护痛点，或者提交 PR 增加新的分诊规则。

## License

MIT
