# Praise the Fool

这个仓库收录了面向 AI 辅助开发的 Skills 和插件，也托管了个人网站与网页小游戏。

| 内容 | 简介 |
|---|---|
| [Vibe Coding Skills](#vibe-coding-skills) | 7 个 Claude Code Skills，覆盖 PRD、项目规划、技术选型、工程审查、设计规范、提示词和文档维护。 |
| [Adaptive Superpowers](#adaptive-superpowers) | 基于 Superpowers 6.1.0 的 Codex 插件，包含 14 个开发流程 Skills。 |
| [Afterglow Records](#afterglow-records) | 音乐主题个人网站，包含专辑、照片和歌单。 |
| [修仙地牢 · 炼道斩妖录](#修仙地牢--炼道斩妖录) | 纯前端修仙题材 Roguelike 小游戏。 |

## Vibe Coding Skills

这组 Skills 面向使用 AI 编码的个人和小团队，帮助在实现前明确产品需求、文档结构、技术栈和设计规范，并在后续开发中保持文档一致。

| Skill | 用途 | 什么时候自动触发 |
|---|---|---|
| [vibe-coding-prd](vibe-coding-prd/SKILL.md) | Vibe Coding PRD 撰写规范——给 AI 看的代码生成指令书 | 用户说"帮我写个 PRD"、要把传统 PRD 改造成 vibe coding 版本时 |
| [project-planning](project-planning/SKILL.md) | 项目文档与项目规划——判断需要写哪些文档、不需要哪些文档 | 用户问"这个项目需要写哪些文档/还缺什么文档"，或文档太乱要重新梳理时 |
| [tech-stack-advisor](tech-stack-advisor/SKILL.md) | 技术栈选型顾问——根据项目特征推荐最小可用技术栈 | 用户问"这个项目用什么技术做"、"帮我选一个技术栈"时 |
| [engineering-review](engineering-review/SKILL.md) | 基于系统论、控制论和信息论做工程完备性审查 | 技术方案完成后进入编码前、上线前完备性检查、系统反复故障复盘时 |
| [design-token-extractor](design-token-extractor/SKILL.md) | 从设计参考素材中提取设计 token、组件规范和代码实现建议 | 用户提供设计参考说"按这个风格做"、视觉改版后更新规范时 |
| [prompt-researcher](prompt-researcher/SKILL.md) | 角色提示词研究员——基于真实资料生成有深度的 system_prompt | 用户要求写/优化 Agent 提示词、新增角色、说"Agent 输出太平淡"时 |
| [doc-sync](doc-sync/SKILL.md) | 文档一致性巡检员——检测交叉引用、版本号、术语、待办标记的一致性 | 用户修改 PRD 后说"同步一下其他文档"、新增/删除 .md 文件时 |

每个目录里的 `SKILL.md` 都包含触发条件和工作流程。

### 安装

克隆仓库，将这 7 个目录复制到 Claude Code 的用户级 Skills 目录。

**macOS、Linux 或 Windows Git Bash**

```bash
git clone https://github.com/s2447920817-qiujiale/praise-the-fool.git
cd praise-the-fool
mkdir -p "$HOME/.claude/skills"
cp -R vibe-coding-prd project-planning tech-stack-advisor engineering-review design-token-extractor prompt-researcher doc-sync "$HOME/.claude/skills/"
```

**Windows PowerShell**

```powershell
git clone https://github.com/s2447920817-qiujiale/praise-the-fool.git
Set-Location praise-the-fool
$skillsDir = Join-Path $HOME '.claude/skills'
New-Item -ItemType Directory -Path $skillsDir -Force | Out-Null
$skills = @('vibe-coding-prd', 'project-planning', 'tech-stack-advisor',
            'engineering-review', 'design-token-extractor', 'prompt-researcher', 'doc-sync')
Copy-Item -Path $skills -Destination $skillsDir -Recurse -Force
```

安装后可在 Claude Code 里输入 `/vibe-coding-prd`、`/project-planning` 等命令。Claude Code 也会根据各 Skill 的描述选择合适的工作流。

## Adaptive Superpowers

[Adaptive Superpowers](adaptive-superpowers/) 基于 [obra/superpowers](https://github.com/obra/superpowers) 6.1.0，包含 14 个 Skills 和独立的 [Codex 插件清单](adaptive-superpowers/.codex-plugin/plugin.json)。

[using-superpowers](adaptive-superpowers/skills/using-superpowers/SKILL.md) 会根据任务范围、风险和不确定性选择流程。

- **轻量**：直接完成明确且容易验证的小改动。
- **标准**：先明确目标、范围和验证方式，再按需使用调试或测试驱动开发等 Skills。
- **完整**：用于范围较大或风险较高的任务，可结合需求澄清、计划、实现、代码审查和交付前验证。

## Afterglow Records

音乐主题个人网站。`personal-website/` 保存供 GitHub Pages 使用的静态页面、构建后的 JavaScript 和 CSS，以及照片与专辑封面。

[打开网站](https://s2447920817-qiujiale.github.io/praise-the-fool/personal-website/) · [查看目录](personal-website/)

## 修仙地牢 · 炼道斩妖录

使用 Canvas 2D 的浏览器小游戏。移动时会自动攻击，清房后可以选择强化，第 6 间是 Boss 房。`xiuxian-dungeon/` 中包含游戏入口、JavaScript 逻辑和美术提示词。

[在线试玩](https://s2447920817-qiujiale.github.io/praise-the-fool/xiuxian-dungeon/) · [玩法与文件说明](xiuxian-dungeon/README.md)

## 许可证

本仓库采用 [MIT 许可证](LICENSE)。Adaptive Superpowers 的许可证见 [adaptive-superpowers/LICENSE](adaptive-superpowers/LICENSE)。

## 作者

Praise the fool · [GitHub](https://github.com/s2447920817-qiujiale)
