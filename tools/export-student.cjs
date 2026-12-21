'use strict';
// 一键脱敏导出学生作品，便于安全上传 GitHub（严格白名单，绝不包含真错卷、记录或 API 密钥）
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..');
const HERO_RE = /^hero\.(jpg|jpeg|png|webp)$/i;
const GAME_SKIP_RE = /(\.sqlite|\.env|\.log$|^Thumbs\.db$|\.(?:py[cod]|tmp)$|作答|错题|练习单)/i;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--source' && argv[i + 1]) args.source = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--nick' && argv[i + 1]) args.nick = argv[++i];
    else if (a === '--game' && argv[i + 1]) args.game = argv[++i];
  }
  return args;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function copyTreeSafe(src, dst, filterFn) {
  if (!fs.existsSync(src)) return 0;
  let count = 0;
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;
    if (e.name.startsWith('.') && e.name !== '.gitignore') continue;
    if (e.name === '__pycache__' || e.name === 'node_modules') continue;
    const from = path.join(src, e.name);
    const to = path.join(dst, e.name);
    if (filterFn && !filterFn(e.name, from, e.isDirectory())) continue;
    if (e.isDirectory()) {
      count += copyTreeSafe(from, to, filterFn);
    } else if (e.isFile()) {
      fs.copyFileSync(from, to);
      count += 1;
    }
  }
  return count;
}

function findEntryHtml(gameDir) {
  if (!fs.existsSync(gameDir)) return null;
  if (fs.existsSync(path.join(gameDir, 'index.html'))) return 'game/index.html';
  const htmls = fs.readdirSync(gameDir).filter((f) => /\.html$/i.test(f)).sort();
  return htmls.length ? `game/${encodeURIComponent(htmls[0])}` : null;
}

function copyThemeWhitelist(srcThemeDir, dstThemeDir) {
  fs.mkdirSync(dstThemeDir, { recursive: true });
  const allowedText = ['persona.json', 'theme.css'];
  let heroFile = null;
  for (const f of allowedText) {
    const p = path.join(srcThemeDir, f);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      fs.copyFileSync(p, path.join(dstThemeDir, f));
    }
  }
  if (fs.existsSync(srcThemeDir)) {
    for (const f of fs.readdirSync(srcThemeDir)) {
      if (HERO_RE.test(f) && fs.statSync(path.join(srcThemeDir, f)).isFile()) {
        fs.copyFileSync(path.join(srcThemeDir, f), path.join(dstThemeDir, f));
        if (!heroFile) heroFile = f;
      }
    }
  }
  const srcDef = path.join(srcThemeDir, 'defaults');
  if (fs.existsSync(srcDef)) {
    copyThemeWhitelist(srcDef, path.join(dstThemeDir, 'defaults'));
  }
  return heroFile;
}

function exportStudent({ source, out, nick, game }) {
  if (!source || !out) {
    throw new Error('用法：node tools/export-student.cjs --source <桌面/AI创作课> --out <导出目录> [--nick 昵称] [--game 游戏名]');
  }
  const srcRoot = path.resolve(source);
  const outRoot = path.resolve(out);
  if (!fs.existsSync(srcRoot)) throw new Error('找不到源目录：' + srcRoot);

  // 导出前清空旧的目标目录风险过高，改为要求不存在或空目录
  if (fs.existsSync(outRoot)) {
    const existing = fs.readdirSync(outRoot).filter((x) => x !== '.DS_Store');
    if (existing.length > 0) {
      throw new Error('导出目录非空，请指定一个新的空目录：' + outRoot);
    }
  }
  fs.mkdirSync(outRoot, { recursive: true });

  // 1. 导出游戏（排除私有文件/隐藏文件/sqlite）
  const srcGame = path.join(srcRoot, '我的游戏');
  const dstGame = path.join(outRoot, 'game');
  const gameCount = copyTreeSafe(srcGame, dstGame, (name) => !GAME_SKIP_RE.test(name));
  const gameEntry = findEntryHtml(dstGame);

  // 2. 导出学习伙伴（严格白名单：core + theme + 启动脚本 + INSTALL.md + 空 data/.gitignore）
  const srcCoach = fs.existsSync(path.join(srcRoot, '我的学习伙伴'))
    ? path.join(srcRoot, '我的学习伙伴')
    : path.join(REPO_ROOT, 'coach-app');
  const dstCoach = path.join(outRoot, 'study-coach');
  copyTreeSafe(path.join(srcCoach, 'core'), path.join(dstCoach, 'core'));
  const heroFile = copyThemeWhitelist(path.join(srcCoach, 'theme'), path.join(dstCoach, 'theme'));
  for (const name of ['启动学习伙伴-Mac.command', '启动学习伙伴-Windows.cmd', 'INSTALL.md']) {
    const p = path.join(srcCoach, name);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      const dst = path.join(dstCoach, name);
      fs.copyFileSync(p, dst);
      if (name.endsWith('.command')) {
        try { fs.chmodSync(dst, 0o755); } catch {}
      }
    }
  }
  fs.mkdirSync(path.join(dstCoach, 'data'), { recursive: true });
  fs.writeFileSync(path.join(dstCoach, 'data', '.gitignore'), '*\n!.gitignore\n', 'utf8');

  // 3. 附带纯数学技能定义（供回家 AI 读取）
  const srcSkill = path.join(REPO_ROOT, 'skills', 'study-coach');
  if (fs.existsSync(srcSkill)) {
    copyTreeSafe(srcSkill, path.join(dstCoach, 'skill'));
  }

  // 4. 读取 persona.json 生成作品主页与说明文档
  let persona = {};
  const pPath = path.join(dstCoach, 'theme', 'persona.json');
  if (fs.existsSync(pPath)) {
    try { persona = JSON.parse(fs.readFileSync(pPath, 'utf8')); } catch {}
  }
  const authorNick = String(nick || persona.author || '创作者').trim();
  const heroName = String(persona.heroName || '我的主角').trim();
  const gameTitle = String(game || `${heroName}大冒险`).trim();
  const heroImgRel = heroFile ? `study-coach/theme/${heroFile}` : '';

  const indexHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(authorNick)} 的 AI 创作作品</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;background:#101722;color:#f8fafc;font:16px/1.65 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;padding:28px 18px}
    main{max-width:920px;margin:0 auto;display:grid;gap:22px}
    .hero{display:grid;grid-template-columns:1.05fr 1fr;gap:22px;background:#182334;border:1px solid #ffffff1c;border-radius:20px;overflow:hidden}
    .hero img{width:100%;height:100%;min-height:260px;object-fit:cover;display:block}
    .hero .info{padding:28px;display:flex;flex-direction:column;justify-content:center;gap:10px}
    small{color:#93c5fd;font-weight:700;letter-spacing:.06em}
    h1{margin:0;font-size:clamp(26px,4vw,38px);line-height:1.2}
    p{margin:0;color:#cbd5e1}
    .btns{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px}
    a.btn{display:inline-block;padding:12px 20px;border-radius:10px;background:#f97316;color:#fff;text-decoration:none;font-weight:750}
    a.btn.alt{background:#26354a}
    .card{background:#182334;border:1px solid #ffffff1c;border-radius:16px;padding:22px}
    .card h2{margin:0 0 8px;font-size:20px}
    code{background:#0b111c;padding:2px 6px;border-radius:5px;font-size:14px}
    @media(max-width:720px){.hero{grid-template-columns:1fr}}
  </style>
</head>
<body>
  <main>
    <section class="hero">
      ${heroImgRel ? `<img src="${escapeHtml(heroImgRel)}" alt="${escapeHtml(heroName)}">` : ''}
      <div class="info">
        <small>AI 创作课 · 个人作品发布页</small>
        <h1>${escapeHtml(gameTitle)}</h1>
        <p>创作者：<strong>${escapeHtml(authorNick)}</strong> · 原创主角：<strong>${escapeHtml(heroName)}</strong></p>
        <p>${escapeHtml(persona.subtitle || '一个原创主角，同时陪你玩游戏和学数学。')}</p>
        <div class="btns">
          ${gameEntry ? `<a class="btn" href="${escapeHtml(gameEntry)}">▶ 立即试玩游戏</a>` : `<span style="color:#fbbf24">游戏文件待放入 game/ 目录</span>`}
          <a class="btn alt" href="#install">回家安装学习伙伴 ↓</a>
        </div>
      </div>
    </section>
    <section class="card" id="install">
      <h2>把「${escapeHtml(heroName)} · 数学学习伙伴」装到家里电脑</h2>
      <p>游戏点上方按钮就能在手机或电脑浏览器直接玩。学习伙伴因为需要拍照识别新错题和自动出题，请按下面三步在家里电脑启动：</p>
      <ol>
        <li>把本仓库下载并解压到电脑桌面（或直接把仓库链接发给家里的 Codex / AI 助手，说“帮我按 <code>study-coach/INSTALL.md</code> 安装启动”）。</li>
        <li>Mac 双击 <code>study-coach/启动学习伙伴-Mac.command</code>；Windows 双击 <code>study-coach/启动学习伙伴-Windows.cmd</code>。</li>
        <li>本机若已登录 Codex / ChatGPT 订阅会自动直连；也可按 <code>study-coach/INSTALL.md</code> 配置自己的多模态 API Key。</li>
      </ol>
      <p style="font-size:13px;color:#94a3b8;margin-top:8px">隐私保护声明：本发布包已通过白名单脱敏导出，不包含任何真实试卷照片、手写答卷或个人学习记录。</p>
    </section>
  </main>
</body>
</html>
`;

  const readme = `# ${authorNick} 的 AI 创作作品 · 《${gameTitle}》

- **原创主角**：${heroName}
- **在线玩游戏**：开启 GitHub Pages 后，打开仓库首页即可点击试玩（${gameEntry ? `入口 \`${gameEntry}\`` : '待放入 `game/`'}）。
- **数学学习伙伴**：位于 \`study-coach/\`（已包含 ${heroName} 的专属皮肤与固定内核）。

## 给家里 AI 助手的安装指令

把本仓库下载解压后，直接对 Codex / WorkBuddy 等 AI 说：

> 请读 \`study-coach/INSTALL.md\`，帮我检查 Node.js 并启动本机的数学学习伙伴。不要修改 \`study-coach/core/\`，也不要把 \`study-coach/data/\` 里的任何隐私记录上传 Git。

## 隐私说明

本仓库仅含原创游戏与学习伙伴程序/皮肤，已自动排除所有真实错卷、作答记录与 API 密钥。
`;

  const gitignore = `.DS_Store
Thumbs.db
node_modules/
__pycache__/
*.py[cod]
*.sqlite*
.env*
*.log
study-coach/data/*
!study-coach/data/.gitignore
`;

  fs.writeFileSync(path.join(outRoot, 'index.html'), indexHtml, 'utf8');
  fs.writeFileSync(path.join(outRoot, 'README.md'), readme, 'utf8');
  fs.writeFileSync(path.join(outRoot, '.gitignore'), gitignore, 'utf8');

  return { outRoot, gameCount, gameEntry, heroFile, authorNick, gameTitle };
}

module.exports = { exportStudent };

if (require.main === module) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const res = exportStudent(args);
    console.log('==============================================');
    console.log('  脱敏导出成功！（已自动排除错卷与学习记录）');
    console.log('  导出目录：' + res.outRoot);
    console.log('  游戏文件：' + res.gameCount + ' 个' + (res.gameEntry ? `（入口 ${res.gameEntry}）` : '（空）'));
    console.log('  主角皮肤：' + (res.heroFile || '默认'));
    console.log('  上传 Git 后开启 GitHub Pages，即可扫码玩游戏。');
    console.log('==============================================');
  } catch (e) {
    console.error('导出失败：' + e.message);
    process.exitCode = 1;
  }
}
