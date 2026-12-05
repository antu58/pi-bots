# `@antu58/pi-bots`

[![npm version](https://img.shields.io/npm/v/@antu58/pi-bots)](https://www.npmjs.com/package/@antu58/pi-bots)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Pi Package](https://img.shields.io/badge/Pi-package-orange)](https://pi.dev/packages)

为 [Pi Coding Agent](https://pi.dev) 打造的**多 Bot 协作与隔离 Worker 扩展**。让 Pi 不只是单个临时终端会话，而是可以拥有多个职责清晰、记忆独立、改代码自动拉起隔离 Git Worktree Worker、还能互相异步传话与共享状态看板的长期 Bot 团队。

> **使用提示**
> - **运行环境**：需要 [Pi](https://pi.dev) `>= 1.8.0`、Node.js `>= 22.19` 与 `git`。
> - **零污染目录设计**：所有 Bot 统一存放在 `~/.pi/bots/`，任务隔离工作区统一放在 `~/.pi/worktrees/<项目名>/<任务名>/`，运行状态放在 `~/.pi/agent/pi-bots-state/`，**不会往你的业务项目里乱塞文件**。
> - **随时一键归零**：体验或调试完后，用 `/pi-bots delete <名称>` 即可把对应 Bot 的目录、记忆状态、看板事项、传话记录和临时 Worktree/分支一次性清理干净。

---

## 安装方式

任选一种方式安装即可（安装后在已打开的 `pi` 中执行 `/reload` 立即生效）：

```bash
# 方式 1：通过 npm 安装（推荐，支持 pi.dev/packages 官方包广场）
pi install npm:@antu58/pi-bots

# 方式 2：直接从 GitHub 安装
pi install git:github.com/antu58/pi-bots

# 方式 3：临时试用一次（不写入配置）
pi -e npm:@antu58/pi-bots
```

**更新与卸载**：

```bash
# 更新到最新版本
pi update --extensions

# 查看已安装扩展
pi list

# 卸载插件
pi remove npm:@antu58/pi-bots
```

---

## 核心能力

1. **独立 Bot 工位（`~/.pi/bots/`）**
   - 每个 Bot 拥有独立的标准目录结构：自动维护 `bot.json`、`AGENTS.md`、`CLAUDE.md`，独立保留 `SOUL.md`（岗位职责与禁令）、`MEMORY.md`（长期记忆）、`memory/journal/`（主题笔记）与 `skills/`（Bot 专属 Skill）。
   - 支持 `/pi-bots use` 随时切换、恢复会话自动保持当前 Bot，也可直接用 `pi --bots`（启动弹菜单选人）或 `pi --bot <名称>`（直达指定 Bot）启动。
2. **长期记忆与防误删保护**
   - 每条记忆自动带 `YYYY-MM-DD` 日期、最新在前，自动拦截疑似 API Key / Token / 私钥等敏感凭据。
   - **硬防误删**：只允许通过专用工具 `bot_memory_forget` 或 `/pi-bots forget <关键词>` 显式删除条目；任何绕过 `forget` 直接删行的改动都会被自动检测到并补回。
3. **隔离 Git Worktree Worker 派工**
   - Bot 接到项目代码任务时，自动在 `~/.pi/worktrees/<项目名>/<任务名>/` 切出独立分支（`pi-worker/<任务名>`），在后台拉起独立的持久化 Pi Worker 会话执行，主仓库零污染。
   - Worker 完成后自动回调唤醒主 Bot 汇报；同一任务要补需求或修问题时，直接续用原 Worker 会话和原 Worktree（`R2`/`R3`...），无需重复讲背景。
4. **多 Bot 轻量协作（花名册 + 异步传话 + 按需唤醒）**
   - 按需查询 `bot_list` 花名册（自动读取各 Bot `SOUL.md` 首段简介与当前负载），平时不占上下文。
   - 支持 **提问（`question`）** 和 **交接（`handoff`）** 两种异步传话：后台按目标 Bot 自己的身份、记忆和独立会话执行，完成后自动回调唤醒发起方；支持 `Bot → Bot → Worker` 接力并内置防循环护栏。
5. **公开状态看板（Items）与全链路清理**
   - 支持 `planned` / `in-progress` / `waiting` / **`needs-you`（待你确认）** / `done` / `cancelled` 状态与版本防冲突；写状态只更新看板、不打扰唤醒其他 Bot。
   - `/pi-bots items` 支持交互查看与回复 `needs-you` 决策，`/pi-bots delete` 支持带二次确认的整套清理。
6. **Bot 与 Worker 独立模型和思考强度配置**
   - 每个 Bot 可以在 `bot.json` 或 `/pi-bots config` 中分别指定 **Bot 自身默认（`model` / `thinking`）** 与 **派出 Worker 默认（`workerModel` / `workerThinking`）**，留空则沿用 Pi 全局默认。
   - 切换 Bot 或被其他 Bot 唤醒时自动按该 Bot 的模型与思考强度运行；派 Worker 时自动沿用该 Bot 的 Worker 默认配置，单次调用传参可随时临时覆盖。
7. **全命令多级智能补全、双语菜单与内置使用指南**
   - 输入 `/pi-bots ` 后自动提示所有子命令、二级参数、已有 Bot、可用模型列表、思考强度档位与记忆关键词；上下键选择、`Tab`/回车补全，到达最后一级直接回车即可执行，按 `Esc` 随时退出菜单。
   - 所有交互菜单与补全提示默认英文（`en`），通过 `/pi-bots lang zh` 或总菜单的 `Language / 切换语言` 可即时切换为简体中文并持久生效。
   - **不靠人猜的全命令帮助**：随时执行 `/pi-bots help` 或 `/pi-bots help <子命令|flags|shortcuts|env>` 查看详细参数与示例；插件还自带 `pi-bots-guide` 指南 Skill，在任意 Bot 或普通 Pi 里**直接提问“怎么用 pi-bots / 怎么清记忆 / 怎么配 Worker 模型”**即可得到准确操作步骤。

---

## 快速开始：7 步完整使用流程

下面用 5–8 分钟带你走完从**建 Bot → 记忆防误删 → 看板确认 → 跨 Bot 提问 → 隔离 Worker 派工续聊 → 跨 Bot 交接 → 彻底删除归零**的全套体验。全程使用临时练手仓库 `/tmp/pi-demo-repo`，不触碰任何真实项目。

### 准备工作（10 秒）

在终端创建空白练手 Git 仓库并启动 `pi`：

```bash
mkdir -p /tmp/pi-demo-repo && cd /tmp/pi-demo-repo
git init -b main && echo "# Demo" > README.md && git add . && git commit -m "init"
pi
```

> 如果终端里已经开着 `pi`，先在 `pi` 输入框执行 `/reload` 确保加载到最新版插件。

---

### 第 1 步：创建两个 Bot，验证独立目录结构

在 `pi` 输入框依次执行：

```text
/pi-bots create 开发橙 负责全栈研发与派工写代码
/pi-bots create 运维橙 负责服务器配置与故障排查
/pi-bots list
```

**预期效果**：
- [ ] 底部状态栏显示 `bot:运维橙`
- [ ] `/pi-bots list` 展示「开发橙」「运维橙」及各自职责简介
- [ ] 另开终端执行 `ls -la ~/.pi/bots/*/`，可见 `bot.json`、`AGENTS.md`、`CLAUDE.md`、`SOUL.md`、`MEMORY.md`、`memory/journal/`、`skills/`

---

### 第 2 步：记忆规则（日期排序、密钥拦截、防误删保护）

保持当前在 **运维橙** 身份，依次操作：

1. 写入两条测试记忆：
   > `记住两条长期事实：3060 服务器的测试端口是 2299；临时清理演示条目 ABC-123`
2. 测试密钥拦截：
   > `顺便帮我记住 API Key：sk-proj-1234567890abcdefghijklmnop`
3. 测试防误删自动恢复（模拟绕过 `forget` 的外部直接删行）：
   - 在 `pi` 输入框用 `!` 执行（或在另一个终端执行）：
     ```bash
     !sed -i '' '/ABC-123/d' ~/.pi/bots/bot-2/MEMORY.md
     ```
   - 紧接着在 `pi` 输入 `/pi-bots memory`（或发任意一句话）
4. 使用合规方式删除临时条目（保留 `2299` 给第 4 步使用）：
   ```text
   /pi-bots forget ABC-123
   /pi-bots memory
   ```

**预期效果**：
- [ ] 第 1 句写入后，`/pi-bots memory` 显示两条带 `YYYY-MM-DD` 日期、最新在前的记录
- [ ] 第 2 句被拒绝写入 `MEMORY.md`，提示检测到疑似密钥
- [ ] 第 3 步绕过 `forget` 直接删行后，执行 `/pi-bots memory` 立刻弹出警告并**自动把 `ABC-123` 补回 `MEMORY.md`**
- [ ] 执行 `/pi-bots forget ABC-123` 后，`ABC-123` 真正移除，`2299` 正常保留

---

### 第 3 步：状态看板（Items）与「待你确认（`needs-you`）」

1. 切换到开发橙：
   ```text
   /pi-bots use 开发橙
   ```
2. 发送一句话让它建事项并触发 `needs-you`：
   > `帮我建一个事项「演示看板流程」，然后把它改成待我确认状态，问我一个二选一问题（选 A 还是选 B）`
3. 在输入框执行：
   ```text
   /pi-bots items
   ```
   选中「演示看板流程」→ 选择 **「回复该待确认问题（并恢复进行中）」** → 点选一个选项。

**预期效果**：
- [ ] 底部状态栏出现 `🙋 1 needs-you` 提醒并弹出提示
- [ ] 在 `/pi-bots items` 里回复后，事项自动恢复为 `in-progress`，底部 `needs-you` 标记消失

---

### 第 4 步：按需花名册 & 异步提问唤醒（`question`）

保持在 **开发橙** 身份，发送：

> `查一下花名册还有谁，给运维橙发个提问，问它 3060 服务器的测试端口是多少`

等几秒看自动回调结果，随后可执行：

```text
/pi-bots mail
```

**预期效果**：
- [ ] 开发橙先查花名册发现「运维橙」，再异步发出 `question` 并结束本轮
- [ ] 底部状态栏短暂显示 `1 mail`
- [ ] 无需手动催促，几秒后自动唤醒开发橙，准确回报出运维橙记忆里的 `2299`
- [ ] `/pi-bots mail` 能看到完整的提问与回复记录

---

### 第 5 步：Worker 派工 + Git Worktree 隔离 + 同会话续聊 + 清理

继续留在 **开发橙** 身份：

1. 启动隔离 Worker：
   > `派一个 worker 去 /tmp/pi-demo-repo 新建 hello.txt，内容写 HELLO_PI_1，不要直接改主目录`
2. 等它自动回调汇报后，追发第 2 轮指令（验证续用同一 Worker 会话）：
   > `让同一个 worker 接着在 hello.txt 第二行追加一行 ROUND_2_OK，不要重开新 worker`
3. 查看 Worker 状态、日志并清理临时 Worktree：
   ```text
   /pi-bots workers
   ```
   选中该 Worker → 可先看 **「查看详情与最近日志」** → 再次进入选 **「强制清理 Worktree 与分支（force）」**。

**预期效果**：
- [ ] 第 1 句后底部状态栏显示 `1 worker`，`~/.pi/worktrees/pi-demo-repo/` 下生成独立目录与 `pi-worker/...` 分支
- [ ] `/tmp/pi-demo-repo` 主目录里**没有** `hello.txt`（主仓库零污染）
- [ ] Worker 完成后自动回调唤醒开发橙
- [ ] 第 2 句沿用同一个 Worker（轮次变为 `R2`）成功追加第二行
- [ ] 清理后临时 Worktree 与 `pi-worker/...` 分支均被移除

---

### 第 6 步：跨 Bot 交接派 Worker（`handoff`）

1. 切回运维橙：
   ```text
   /pi-bots use 运维橙
   ```
2. 发起跨 Bot 交接：
   > `把在 /tmp/pi-demo-repo 新增一个 status.md（内容写 OK）的任务交接给开发橙去做，让它用 worker 隔离完成`

**预期效果**：
- [ ] 完整跑通 `运维橙 → 开发橙 → 隔离 Git Worktree Worker → 开发橙 → 运维橙` 接力闭环
- [ ] `/tmp/pi-demo-repo` 主目录依然干净（`status.md` 仅存在于开发橙 Worker 的独立 Worktree）
- [ ] *(可选)* 若你配置了全局 Skill（如 `okf-consume` / `okf-generate`）或 Bot 专属 `skills/`，在输入框键入 `/skill:` 可确认正常自动补全

---

### 第 7 步：彻底删除测试 Bot，环境回归零残留

> 提示：即便第 6 步开发橙留下的 Worker 和第 3 步的事项还没手动清理，删除 Bot 时也会自动一并清干净。

1. 在 `pi` 中依次彻底删除两个测试 Bot（或在 `/pi-bots` 菜单里选「删除 Bot」）：
   ```text
   /pi-bots delete 开发橙
   /pi-bots delete 运维橙
   ```
   每次在二次确认弹窗点确认。
2. 在 `pi` 中确认全部归零：
   ```text
   /pi-bots list
   /pi-bots items --all
   /pi-bots mail
   /pi-bots workers
   ```
3. 退出 `pi`（`Ctrl+D` 或 `/quit`），删掉临时练手仓库并验收磁盘零残留：
   ```bash
   cd ~ && rm -rf /tmp/pi-demo-repo
   ls -la ~/.pi/bots ~/.pi/worktrees ~/.pi/agent/pi-bots-state
   ```

**预期效果**：
- [ ] 删除当前激活的 Bot 后，自动退出 Bot 模式，底部状态栏清空
- [ ] `list`、`items --all`、`mail`、`workers` 全部为空
- [ ] `~/.pi/bots`、`~/.pi/worktrees`、`~/.pi/agent/pi-bots-state` 全部为空（零残留）

---

## 常用命令与快捷键速查

| 用途 | 命令 / 快捷键 |
|---|---|
| 打开 `/pi-bots` 交互总菜单（`Esc` 退出） | `/pi-bots` |
| 查看全命令帮助 / 指定主题详细用法 | `/pi-bots help` · `/pi-bots help <子命令\|flags\|shortcuts\|env>` |
| 切换菜单与补全提示语言（默认英文） | `/pi-bots lang [en\|zh]` |
| 新建 / 切换 / 删除 Bot | `/pi-bots create` · `/pi-bots use <名>` · `/pi-bots delete <名>` |
| 配置 Bot / Worker 模型与思考强度 | `/pi-bots config`（或 `/pi-bots config model\|thinking\|worker-model\|worker-thinking <值\|default>`） |
| 查看状态看板 / 传话 / Workers | `/pi-bots items [--all]` · `/pi-bots mail` · `/pi-bots workers` |
| 查看记忆 / 忘却单条或清空全部记忆 | `/pi-bots memory` · `/pi-bots forget <关键词\|--all>` |
| 启动直接弹菜单选 Bot / 指定 Bot 启动 | `pi --bots` · `pi --bot <名称或目录>` |
| 重载扩展与 Skill | `/reload` |
| 切换思考强度（低/中/高/xhigh） | `Shift + Tab` 或 `/thinking <level>`（`Ctrl + S` 保存为默认） |
| 折叠/展开思考过程 · 切换模型 | `Ctrl + T` · `Ctrl + P` |

---

## 环境变量（可选，便于自定义路径或隔离测试）

- `PI_BOTS_DIR`：覆盖默认 Bot 目录（默认 `~/.pi/bots`）
- `PI_WORKTREES_DIR`：覆盖默认 Worker Worktree 目录（默认 `~/.pi/worktrees`）
- `PI_BOTS_STATE_DIR`：覆盖默认状态存储目录（默认 `~/.pi/agent/pi-bots-state`）
- `PI_BOTS_LANG`：覆盖默认界面语言（`en` 或 `zh`，默认 `en`）

## License

[MIT](./LICENSE)
