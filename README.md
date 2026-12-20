# AI 创作课 · 教师交接

**[下载完整资料包](https://github.com/he176-sketch/ai-creator-class/archive/refs/heads/main.zip)**　解压一次，双击最外层的 **index.html**。在「试教」先看小澈的 81 秒示范，再照着下方三步做。三位老师只需这一个入口。浏览器用新版 Chrome 或 Edge。

## 备课和投屏

| 什么时候用 | 打开哪一份 | 怎么用 |
| --- | --- | --- |
| 课前准备 | [一页注意事项](materials/AI创作课_课前使用注意事项.pdf) · [微信图片版](materials/AI创作课_课前使用注意事项.png) | 备好真实错题，安排三位老师试教和五台电脑联测。 |
| 练习带课 | [教师逐页带课指南 · 13 页](materials/教师逐页带课指南.pdf) · [先看第 7、8 页示例](materials/教师带课示例_第7和8页.png) | 左边看学生画面，右边练开场和追问。末页有错卷和发布台操作。 |
| 正式上课 | [下载 PowerPoint · 22 页含教师备注](https://github.com/he176-sketch/ai-creator-class/raw/refs/heads/main/materials/AI创作课_课堂投屏与教师备注.pptx) · [预览课堂画面](materials/课堂投屏选页.jpg) | 使用演讲者视图，把备注留在教师机。需要十种画风、样片和分步揭晓时，解压后打开「正式上课」里的「打开课堂投屏」。 |

**试教请另备一份获准使用的真实数学作业或错卷。** 尽量选同一学生在同一考点的两次作答，拍清原题、手写步骤和答案，遮住姓名、学校和考号。先用包内虚构题熟悉操作，再用真题核对识别、错因和新题。真实材料留在个人设备，不提交到这个公开仓库。

## 让 Codex 帮你准备这台电脑

在解压后的项目目录打开 Codex。选下面一句发给它。老师在各自的电脑上先练，现场共用一台教师机，再逐台准备四台学生机。

> 这是教师机。读 README.md，按教师机流程检查文件，打开 index.html，带我用小澈的虚构案例跑完一次。请一步一步来，等我做完一步再说下一步。

> 这是学生机。读 README.md，按学生机流程在当前用户下部署学习伙伴和本地页面，不要覆盖已有作品或技能。验收后告诉我桌面入口、空游戏文件夹和还需人工验证的项目。

## 三个人怎么练

先各自试玩、带零翼纠错、导出一部发布片。再对照逐页指南，轮流扮演学生、老师和旁听家长。点「正式上课」，打印一页流程和分工表。课堂先听孩子说想玩的那一局，建议把样片留到第 19 页。

**选玩法 → 构思世界和主角 → 口述生成游戏 → 试玩 → 精绘角色 → 同名伙伴纠错 → 制作发布片 → 四人分别登台**

## 给接手的 Codex

1. **教师机**。在项目根目录执行 `node tools/setup.cjs check`，用系统浏览器打开 `index.html`。无需网站服务器、npm 安装或模型密钥。示范依次用 `materials/demo.mp4`、两场游戏、学习伙伴、发布台。演练素材都在 `materials`。试教时打开 `materials/教师逐页带课指南.pdf` 对照练习。课堂优先用 `studio/class.html`，方向键翻页，M 选页，F 全屏。用 PowerPoint 时另开 `materials/demo.mp4` 播放样片。需要在教师机使用错题技能时，按下方表格第一行仅复制技能。可选执行 `node tools/selftest.cjs`，用临时目录验证学生机部署和发布稿检查。
2. **学生机**。在项目根目录执行 `node tools/setup.cjs student`。脚本将 `skills/study-coach` 整体复制到当前用户的 `.codex/skills` 与 `.workbuddy/skills`，不改平台设置、不下载软件、不覆盖不同版本。选用单一平台可在命令末尾加 `codex` 或 `workbuddy`。不用把教师示例游戏拷给学生。桌面出现「AI创作课」，若已有作品会另建带序号的目录。按脚本输出的路径打开「我的游戏」，确认文件夹为空。孩子决定创意并亲自口述，按平台适龄要求由教师协助操作和提交。沿用同一个 Codex 对话、看角色初稿、至多再调两轮、确认规则后生成和试玩。学习和发布环节再双击「双击开始.html」。
3. **找不到 node 时**。先查 Codex 自带运行环境。也可用 `tools/student-mac.command` 或 `tools/student-windows.cmd`。没有运行时就由 Codex 按下列对应关系复制，免安装其他工具。已有同名文件夹请先核对，用全新桌面目录保护作品。教师机直接打开首页，并逐个检查其中的样片、投屏和两个工具。
4. **技能验收**。重启宿主，在 Codex 里查找 `$study-coach`，或在 WorkBuddy 本地技能中选 `study-coach`。未列出时从技能管理导入 `skills/study-coach` 文件夹，仍未列出可把其中的 SKILL.md 及 references/example.json 指给 Codex 按本地文件执行。只需一个宿主成功。用首页「电脑准备」里的虚构错题试一次。从对话回到学习伙伴导入 `练习单.json`，核算一道新题。用照片时，点「我的错题」选年级，文字留空，只点一次「复制请求」。在技能对话中粘贴并附照片，生成练习单后回原网页导入。文件复制成功、软件已加载、真实手写题已识别要分开报告。
5. **发布验收**。按首页「试教」演练七段发布稿。回到孩子原来的游戏对话，使用发布台的「复制采访指令」，口述补充玩法和练习结果。把生成的 `release.json` 导入发布台。缺少关键事实先追问，禁止编造名字、成本、未实现玩法和提分效果。只使用创作昵称。实机、角色图、Flow 片段、获准使用的旁白按需加入。孩子与老师核实后投屏或导出。每位孩子的个人文件留在本机，不提交到本公开仓库。

| 无 Node 时从这里复制 | 复制到 |
| --- | --- |
| `skills/study-coach/` 整个目录，含 LICENSE 和 NOTICE | 用户主目录 `.codex/skills/study-coach/` 和／或 `.workbuddy/skills/study-coach/` |
| `studio/student.html` | 桌面 AI创作课／双击开始.html |
| `studio/coach.html`、`studio/release.html`、`skills/study-coach/references/example.json` | 同一桌面目录的「课堂工具」内，保留文件名 |
| 新建两个空目录 | 同一桌面目录的「我的游戏」和「我的作品」 |

## 交付范围

- 投屏、内置虚构练习和字幕发布台可离线用。实际生成游戏、读新题照片、生成练习单及视频转场取决于所用宿主、登录状态和网络。技能本身无需另填 API 密钥。网页不会自动把照片发到聊天软件，文件由使用者导入。数值核对不代替对推理过程的检查。
- 公开示范片使用原创配乐、画面文字和虚构作答。两人五日的开发预算是示范假设，不能套给学生作品。真实课堂的照片、账号、语音、答卷与访问令牌不随包分发。
- 学习伙伴改编自 [K12 Smart Teacher 1.2.0](https://github.com/shellery1988/k12-smart-teacher/tree/fb01eecb0d64c566ff8606802c9e586420708a7f)，保留 [MIT 原文](skills/study-coach/LICENSE) 和 [修改说明](skills/study-coach/NOTICE)。仅移植开源技能，不含腾讯客户端、账号或模型。课堂游戏示范所用 [Three.js](materials/Three-LICENSE.txt) 与 [Noto Sans SC](materials/NotoSansSC-OFL.txt) 声明随包附上。
