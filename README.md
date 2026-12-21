# AI 创作课 · 教师交接

**[下载完整资料包](https://github.com/he176-sketch/ai-creator-class/archive/refs/heads/main.zip)**　解压一次，双击最外层的 **index.html**。备课与离线演示免账号；**学生机实战造游戏、拍错卷诊断与拍照批改过程，需提前备好已登录的 Codex（吃本机订阅额度，免另填 API Key）及网络。**

> **新手老师阅读顺序**：打开 `index.html` 后，严格按顶部编号走即可：**① 先看懂课**（约 15 分钟）→ **② 准备电脑**（约 20 分钟）→ **③ 正式上课**（打印分工表 + 打开课堂投屏），卡壳随时查 **④ 现场急救**。

## 新版 4 小时教学路线（网页版已同步）

| 时段 | 投屏页 | 环节 | 关键变化 |
| --- | --- | --- | --- |
| 13:30–13:55 | 01–06 | 破冰与立项 | 选玩法、画风、主角剪影特征，压缩双案例重复讲解。 |
| 13:55–15:10 | 07–12 | 作品①：高自由度做游戏 | 同对话出定稿并打磨试玩；**14:15 助教收主角图，15:00 收实机短录**。 |
| 15:10–15:20 | 13 | 中场休息 | 助教确认可重开，**优先出好 4 张主角精绘艺术照**并拷回学生机（三合一视觉母版）。 |
| 15:20–15:30 | 14–15 | 三合一亮相 + 跨龄 3 分钟引入 | 发回精绘艺术照；砍掉初一方程集体讲题，五年级到初三都能秒懂闭环。 |
| 15:30–16:25 | 16–18 | 作品②：艺术照换皮 + 实测学习伙伴 | 15m 用精绘艺术照作底图取色改 `theme/`（2 秒热刷新）+ 40m 纯拍照诊错卷、拍过程批改；**助教用同图后台跑 Flow 与合短片**。 |
| 16:25–16:45 | 19–21 | 试讲彩排 + 脱敏打包 | 第 19 页放样片、同桌 30 秒盲听；助教用 `export-student.cjs` 脱敏导出（不再让学生填 14 项表）。 |
| 16:45–17:30 | 22 | 个人发布会 + Git 链接带走 | 短片镇场（未完课后补发）+ 现场实机演示；发 Git/扫码链接 + 离线脱敏包双保险。 |

## 备课和投屏

| 什么时候用 | 打开哪一份 | 怎么用 |
| --- | --- | --- |
| 课堂主控 | [教师工作台 `index.html`](index.html) · [新版交互投屏 `studio/class.html`](studio/class.html) | 方向键翻页、M 选页、F 全屏；第 1 页已移除剧透样片按钮，留到第 19 页。 |
| 新版学习伙伴 | [`coach-app/INSTALL.md`](coach-app/INSTALL.md) | 固定内核 + IP 皮肤层；Mac 双击 `启动学习伙伴-Mac.command`，Windows 双击 `.cmd`。 |
| 助教后台出片 | [`studio/release.html`](studio/release.html) | 教师/助教后台用固定规则提示词合片，16:40 止损；校验失败不会误清已载素材。 |
| 打印与离线投屏 | [课前注意事项](materials/AI创作课_课前使用注意事项.pdf) · [微信图片版](materials/AI创作课_课前使用注意事项.png) · [逐页指南 13 页](materials/教师逐页带课指南.pdf) · [PowerPoint 22 页](materials/AI创作课_课堂投屏与教师备注.pptx) | 均已与新版网页路线和教师备注完全同步。 |

**隐私红线**：试教和上课用到的真实数学作业/错卷须遮住姓名、学校和考号，只留在学生机本地，**绝不提交到公开仓库**。

## 让 Codex 帮你准备这台电脑

在解压后的项目目录打开 Codex，复制对应的一句话发给它：

> 这是教师机。读 README.md，按教师机流程检查文件，打开 index.html，带我用小澈的虚构案例跑完一次。请一步一步来，等我做完一步再说下一步。

> 这是学生机。读 README.md，按学生机流程部署纯数学 study-coach 技能、空「我的游戏」目录和「我的学习伙伴」GUI，不要覆盖已有作品或技能。验收后告诉我启动方式、空游戏目录和未实测项。

## 给接手的 Codex

1. **教师机**：在项目根目录执行 `node tools/setup.cjs check`，用系统浏览器打开 `index.html`。需要提前试体验新版学习伙伴时，双击 `coach-app/启动学习伙伴-Mac.command`（或 Windows `.cmd`）。可选运行 `node tools/selftest.cjs` 与 `node coach-app/test.cjs` 做全量自检。
2. **学生机**：在项目根目录执行 `node tools/setup.cjs student`。脚本会将纯数学版 `skills/study-coach` 复制到 `.codex/skills` 和/或 `.workbuddy/skills`（末尾可加 `codex` 或 `workbuddy`），把 `tools/student-agents.md` 同步进 `~/.codex/AGENTS.md`（及/或 `~/.workbuddy/AGENTS.md`）与桌面 `AI创作课/AGENTS.md`（防止 Codex 做游戏开场扫描目录或暴露课程文件，仅在 `AI创作课 / 我的游戏 / 我的学习伙伴` 内生效），并把完整 `coach-app/`（排除 `data/` 隐私数据）部署到桌面 `AI创作课/我的学习伙伴/`，同时新建空的 `我的游戏/` 和 `我的作品/`，不覆盖已有作品或不同版本技能。**部署完彻底重启一次 Codex**，上半场做游戏时务必指向**空的 `桌面/AI创作课/我的游戏/`**。
3. **找不到 Node 时**：启动脚本会自动探测 Codex 自带 Node 运行环境；也可用 `tools/student-mac.command` 或 `tools/student-windows.cmd`，或按下方对应表手工复制。
4. **验收清单**：
   - 双击启动 `我的学习伙伴`，右上角显示绿色 **「Codex 订阅直连」**（Mac 如遇 Gatekeeper 拦截，右键 → 打开）。若暂无 Codex 订阅，也可在 `我的学习伙伴/data/api.local.json` 配置兼容 OpenAI Vision + JSON Schema 的 API Key，或体验内置示范题。
   - **纯拍照诊断 + 拍照批改**：直接拖入匿名错卷照片（无需选年级/打字），确认能识别原题、标出重复错因；进入专项训练后在纸上写一题拍照上传批改。
   - **2 秒自动换皮肤（三合一视觉统一）**：把主角精绘艺术照附给 Codex 作底图和配色参考（技能铁律：**仅修改 `theme/`，禁改 `core/` 与 `data/`**），确认浏览器 2 秒内自动换上同色系皮肤。
5. **助教后台出片与课末脱敏 Git 导出**：
   - 短片由创作助教在教师机 `studio/release.html` 后台并行制作，不卡学生主线；配音时长已放宽为 20–120 秒，16:40 未完成直接转现场实机演示。
   - 课末技术助教逐台运行一键白名单脱敏导出脚本：
     ```bash
     node tools/export-student.cjs --source "<桌面/AI创作课>" --out "<新的空导出目录>" --nick "<创作昵称>" --game "<游戏名>"
     ```
     脚本**物理排除**所有 `data/records.json`、`data/uploads/*`、`data/api.local.json`、`*.sqlite*` 与作答文件，并生成带作品主页 `index.html`（开启 GitHub Pages 后扫码即可玩游戏）和 `study-coach/INSTALL.md`（回家发给家里 AI 即可启动学习伙伴）。
6. **重新生成校验清单**：如修改了仓库内任何文件，运行 `node tools/gen-manifest.cjs` 即可更新 `tools/files.json`。

| 无 Node 时从这里复制 | 复制到 |
| --- | --- |
| `skills/study-coach/` 整个目录 | 用户主目录 `.codex/skills/study-coach/` 和/或 `.workbuddy/skills/study-coach/` |
| `tools/student-agents.md` | 用户主目录 `.codex/AGENTS.md`（和/或 `.workbuddy/AGENTS.md`）以及桌面 `AI创作课/AGENTS.md` |
| `coach-app/`（排除 `data/` 内隐私文件，保留 `data/.gitignore`） | 桌面 `AI创作课/我的学习伙伴/` |
| `studio/student.html` | 桌面 `AI创作课/双击开始.html` |
| `studio/coach.html`、`studio/release.html`、`skills/study-coach/references/example.json` | 同一桌面目录 `课堂工具/`（备用） |
| 新建两个空目录 | 同一桌面目录 `我的游戏/` 和 `我的作品/` |

## 交付范围与许可

- 新版纯数学学习伙伴 `coach-app/` 为零 npm 依赖本地服务，默认仅监听 `127.0.0.1`；支持 `codex exec` 本机订阅直连、OpenAI 兼容 API 及离线 4 组示范题三种模式。
- 公开示范片使用原创配乐、画面文字和虚构作答，两人五日开发预算仅为课堂估算假设。真实课堂照片、账号、答卷、语音与 API 密钥均不入库。
- 本仓库原创课程文档与工具按根目录 [MIT LICENSE](LICENSE) 发布。`skills/study-coach/` 改编自 [K12 Smart Teacher 1.2.0](https://github.com/shellery1988/k12-smart-teacher/tree/fb01eecb0d64c566ff8606802c9e586420708a7f)（保留 [MIT LICENSE](skills/study-coach/LICENSE) 与 [修改说明](skills/study-coach/NOTICE)），已精简为纯数学课堂版。示范游戏所用 [Three.js](materials/Three-LICENSE.txt) 与 [Noto Sans SC](materials/NotoSansSC-OFL.txt) 声明随包附上。
