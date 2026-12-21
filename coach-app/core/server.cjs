'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');

const { buildDiagnosePrompt, buildPracticePrompt, buildGradeWorkPrompt } = require('./prompts.cjs');
const { listDemos, getDemoCase, matchDemoByGrade } = require('./demo-data.cjs');
const {
  MASTERY_STREAK,
  getHistorySummary,
  recordDiagnosis,
  getSession,
  appendQuestion,
  recordAttempt,
  getRecordsSnapshot,
  clearRecords
} = require('./store.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const CORE_DIR = path.join(APP_ROOT, 'core');
const SCHEMAS_DIR = path.join(CORE_DIR, 'schemas');
const DEFAULT_THEME_DIR = path.join(APP_ROOT, 'theme');
const DEFAULT_DATA_DIR = path.join(APP_ROOT, 'data');

const MAX_BODY_BYTES = 26 * 1024 * 1024; // 26 MB
const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_IMAGES = 3;
const DEFAULT_TIMEOUT_MS = 90 * 1000;

const HERO_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

const CORE_ALLOWLIST = new Set(['app.css', 'app.js', 'math.cjs']);
const THEME_TEXT_ALLOWLIST = new Set(['theme.css', 'persona.json']);

function findCodexBinary() {
  const candidates = [];
  if (process.env.CODEX_BIN) candidates.push(process.env.CODEX_BIN);

  const home = os.homedir();
  if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex',
      '/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex',
      '/Applications/Codex.app/Contents/Resources/codex',
      '/opt/homebrew/bin/codex',
      '/usr/local/bin/codex',
      path.join(home, '.local', 'bin', 'codex')
    );
  } else if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    candidates.push(
      path.join(localApp, 'Programs', 'Codex', 'resources', 'codex-cli', 'bin', 'codex.exe'),
      path.join(localApp, 'Programs', 'Codex', 'resources', 'codex.exe'),
      path.join(localApp, 'Programs', 'ChatGPT', 'resources', 'codex-cli', 'bin', 'codex.exe'),
      path.join(home, '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'bin', 'codex.exe'),
      path.join(appData, 'npm', 'codex.cmd')
    );
  } else {
    candidates.push(
      '/usr/local/bin/codex',
      path.join(home, '.local', 'bin', 'codex')
    );
  }

  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {}
  }

  // Fallback: PATH lookup
  try {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    const out = cp.execFileSync(cmd, ['codex'], { encoding: 'utf8', timeout: 3000, windowsHide: true }).trim();
    const first = out.split(/\r?\n/)[0];
    if (first && fs.existsSync(first)) return first;
  } catch {}

  return null;
}

function checkCodexLogin(bin) {
  if (!bin) return { found: false, loggedIn: false, statusText: '未检测到 Codex CLI' };
  try {
    const isCmd = process.platform === 'win32' && /\.cmd$/i.test(bin);
    const res = isCmd
      ? cp.spawnSync('cmd.exe', ['/d', '/s', '/c', bin, 'login', 'status'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
      : cp.spawnSync(bin, ['login', 'status'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    const text = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
    const loggedIn = /logged in/i.test(text) && !/not logged in/i.test(text);
    return { found: true, loggedIn, statusText: text.slice(0, 120) || (loggedIn ? '已登录' : '未登录') };
  } catch (err) {
    const msg = String((err && (err.stdout || err.stderr || err.message)) || '').trim();
    const loggedIn = /logged in/i.test(msg) && !/not logged in/i.test(msg);
    return { found: true, loggedIn, statusText: msg.slice(0, 120) || '未登录或检测超时' };
  }
}

function loadApiConfig(dataDir) {
  const envKey = (process.env.COACH_API_KEY || '').trim();
  if (envKey) {
    return {
      apiKey: envKey,
      baseUrl: (process.env.COACH_API_BASE || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      model: (process.env.COACH_API_MODEL || 'gpt-4o-mini').trim()
    };
  }
  const cfgPath = path.join(dataDir, 'api.local.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const apiKey = String(parsed.apiKey || '').trim();
    if (!apiKey) return null;
    return {
      apiKey,
      baseUrl: String(parsed.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      model: String(parsed.model || 'gpt-4o-mini').trim()
    };
  } catch {
    return null;
  }
}

function findHeroFile(dir) {
  for (const ext of HERO_EXTS) {
    const p = path.join(dir, 'hero' + ext);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return { name: 'hero' + ext, path: p, ext };
    }
  }
  return null;
}

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const obj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : fallback;
  } catch {
    return fallback;
  }
}

const HARD_FALLBACK_PERSONA = {
  author: '小澈',
  heroName: '零翼',
  appTitle: '零翼 · 数学错题教练',
  subtitle: '拍下错题，一起找出反复卡住的那一步',
  energyLabel: '能量充能',
  styleTone: '干脆、友好、爱启发思考，像值得信赖的冒险伙伴，绝不直接剧透答案',
  greetings: '把你做错的题拍给我，我们一起找找最早出错的那一步！',
  encourageCorrect: '漂亮！这一步你自己稳稳拿下了！',
  encourageRetry: '差一点点，别慌！再检查一下刚刚卡住的那一步。',
  celebrateMastery: '连续两题独立过关！能量充满，明天再抽一题稳固一下！',
  hintLead: '给你一条小线索：',
  themeHint: '把你的主角精绘艺术照交给 Codex 作底图和配色参考，这里 2 秒内自动换上同色系皮肤。'
};

function getThemeInfo(themeDir) {
  const defaultsDir = path.join(themeDir, 'defaults');
  const defaultPersona = {
    ...HARD_FALLBACK_PERSONA,
    ...safeReadJson(path.join(defaultsDir, 'persona.json'), {})
  };
  const customRaw = safeReadJson(path.join(themeDir, 'persona.json'), null);
  const personaValid = customRaw !== null;
  const merged = { ...defaultPersona };
  if (customRaw) {
    for (const key of Object.keys(HARD_FALLBACK_PERSONA)) {
      if (typeof customRaw[key] === 'string' && customRaw[key].trim()) {
        merged[key] = customRaw[key].trim().slice(0, 120);
      }
    }
  }

  const hero = findHeroFile(themeDir) || findHeroFile(defaultsDir);
  const heroUrl = hero ? `/theme/${hero.name}` : null;

  const h = crypto.createHash('sha1');
  for (const f of ['persona.json', 'theme.css']) {
    const p = path.join(themeDir, f);
    try {
      const st = fs.statSync(p);
      h.update(`${f}:${st.mtimeMs}:${st.size};`);
    } catch {
      h.update(`${f}:missing;`);
    }
  }
  if (hero) {
    try {
      const st = fs.statSync(hero.path);
      h.update(`${hero.name}:${st.mtimeMs}:${st.size};`);
    } catch {}
  }

  return {
    persona: merged,
    personaValid,
    heroUrl,
    heroNameFile: hero ? hero.name : null,
    version: h.digest('hex').slice(0, 12)
  };
}

function resetTheme(themeDir) {
  const defaultsDir = path.join(themeDir, 'defaults');
  if (!fs.existsSync(defaultsDir)) {
    throw new Error('缺少出厂默认皮肤目录 theme/defaults');
  }
  for (const f of ['persona.json', 'theme.css']) {
    const src = path.join(defaultsDir, f);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(themeDir, f));
    }
  }
  // 删除当前 themeDir 中的所有 hero.*，避免残留不同扩展名图片
  for (const ext of HERO_EXTS) {
    const p = path.join(themeDir, 'hero' + ext);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  const defHero = findHeroFile(defaultsDir);
  if (defHero) {
    fs.copyFileSync(defHero.path, path.join(themeDir, defHero.name));
  }
  return getThemeInfo(themeDir);
}

function decodeDataUrls(images = []) {
  if (!Array.isArray(images)) return [];
  if (images.length > MAX_IMAGES) {
    throw new Error(`最多一次上传 ${MAX_IMAGES} 张图片`);
  }
  const results = [];
  for (let i = 0; i < images.length; i++) {
    const item = images[i];
    const dataUrl = String((item && item.dataUrl) || '');
    const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/);
    if (!m) {
      throw new Error('仅支持 PNG、JPG 或 WebP 格式的图片');
    }
    const mime = m[1];
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
      throw new Error('单张图片需在 12 MB 以内');
    }
    const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    results.push({ mime, ext, buf, dataUrl });
  }
  return results;
}

function validateQuestionItem(q) {
  if (!q || typeof q !== 'object') return false;
  if (typeof q.question !== 'string' || !q.question.trim()) return false;
  if (!Array.isArray(q.fields) || q.fields.length < 1 || q.fields.length > 3) return false;
  for (const f of q.fields) {
    if (!f || typeof f.label !== 'string' || !f.label.trim()) return false;
    if (typeof f.answer !== 'number' || !Number.isFinite(f.answer) || Math.abs(f.answer) > 1e12) return false;
  }
  return true;
}

function runCodexStructured({
  bin,
  prompt,
  decodedImages = [],
  schemaPath,
  reasoningEffort = process.env.COACH_REASONING_EFFORT || 'medium',
  timeoutMs = DEFAULT_TIMEOUT_MS
}) {
  return new Promise((resolve, reject) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'study-coach-'));
    const outFile = path.join(tmpDir, 'out.json');
    let settled = false;
    let killTimer = null;

    const cleanup = () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      cleanup();
      reject(err);
    };

    const succeed = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      cleanup();
      resolve(data);
    };

    const imgArgs = [];
    try {
      decodedImages.forEach((img, i) => {
        const imgPath = path.join(tmpDir, `upload-${i + 1}${img.ext}`);
        fs.writeFileSync(imgPath, img.buf);
        imgArgs.push('-i', imgPath);
      });
    } catch (e) {
      fail(new Error('写入临时图片失败：' + e.message));
      return;
    }

    const args = [
      'exec',
      '--skip-git-repo-check',
      '--ephemeral',
      '--no-subagents',
      '-s', 'read-only',
      '-C', tmpDir,
      '-c', `model_reasoning_effort="${reasoningEffort}"`,
      ...imgArgs,
      '--output-schema', schemaPath,
      '-o', outFile,
      '-'
    ];

    const isCmd = process.platform === 'win32' && /\.cmd$/i.test(bin);
    const proc = isCmd
      ? cp.spawn('cmd.exe', ['/d', '/s', '/c', bin, ...args], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
      : cp.spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });

    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      if (stderr.length < 4000) stderr += chunk.toString('utf8');
    });
    proc.stdout.resume();

    const timer = setTimeout(() => {
      try { proc.kill('SIGTERM'); } catch {}
      killTimer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch {}
      }, 2000);
      fail(new Error(`Codex 响应超时（超过 ${Math.round(timeoutMs / 1000)} 秒），请重试或改用示范题。`));
    }, timeoutMs);

    proc.on('error', (err) => {
      fail(new Error('启动 Codex 失败：' + err.message));
    });

    proc.on('close', (code) => {
      if (settled) return;
      if (code !== 0) {
        fail(new Error(`Codex 返回错误（代码 ${code}）：${stderr.slice(-260).trim() || '请检查登录状态或网络'}`));
        return;
      }
      if (!fs.existsSync(outFile)) {
        fail(new Error('Codex 未生成结果文件，请重试。'));
        return;
      }
      try {
        const parsed = JSON.parse(fs.readFileSync(outFile, 'utf8'));
        succeed(parsed);
      } catch (e) {
        fail(new Error('Codex 返回的 JSON 无法解析：' + e.message));
      }
    });

    try {
      proc.stdin.end(prompt, 'utf8');
    } catch (e) {
      fail(new Error('向 Codex 发送问题失败：' + e.message));
    }
  });
}

async function runApiStructured({
  apiCfg,
  prompt,
  decodedImages = [],
  schemaObj,
  schemaName,
  timeoutMs = DEFAULT_TIMEOUT_MS
}) {
  const userContent = [{ type: 'text', text: prompt }];
  for (const img of decodedImages) {
    userContent.push({
      type: 'image_url',
      image_url: { url: img.dataUrl }
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiCfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiCfg.apiKey}`
      },
      body: JSON.stringify({
        model: apiCfg.model,
        messages: [
          { role: 'system', content: '你是严谨的小初数学错题诊断与专项训练教练，只输出符合 JSON Schema 的 JSON。' },
          { role: 'user', content: userContent }
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: schemaName,
            strict: true,
            schema: schemaObj
          }
        }
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`API 返回 ${res.status}：${errBody.slice(0, 200)}`);
    }
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new Error('API 未返回有效文本内容');
    }
    return JSON.parse(content);
  } finally {
    clearTimeout(timer);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求内容太大（上限 26 MB）'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('请求 JSON 格式无效'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendFile(res, filePath, cacheControl = 'no-store') {
  try {
    const data = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': cacheControl
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

function createApp(options = {}) {
  const themeDir = path.resolve(options.themeDir || DEFAULT_THEME_DIR);
  const dataDir = path.resolve(options.dataDir || DEFAULT_DATA_DIR);
  const enginePref = (options.engine || process.env.COACH_ENGINE || 'auto').toLowerCase();

  const diagnoseSchemaPath = path.join(SCHEMAS_DIR, 'diagnose.schema.json');
  const practiceSchemaPath = path.join(SCHEMAS_DIR, 'practice.schema.json');
  const gradeSchemaPath = path.join(SCHEMAS_DIR, 'grade.schema.json');
  const diagnoseSchemaObj = JSON.parse(fs.readFileSync(diagnoseSchemaPath, 'utf8'));
  const practiceSchemaObj = JSON.parse(fs.readFileSync(practiceSchemaPath, 'utf8'));
  const gradeSchemaObj = JSON.parse(fs.readFileSync(gradeSchemaPath, 'utf8'));

  fs.mkdirSync(dataDir, { recursive: true });

  let cachedCodex = null;
  let busy = false;

  function detectEngines(forceRefresh = false) {
    if (!cachedCodex || forceRefresh) {
      const bin = options.codexBin !== undefined ? options.codexBin : findCodexBinary();
      const status = bin ? checkCodexLogin(bin) : { found: false, loggedIn: false, statusText: '未检测到 Codex CLI' };
      cachedCodex = { bin, ...status };
    }
    const apiCfg = loadApiConfig(dataDir);
    let activeEngine = 'demo';
    if (enginePref === 'demo') {
      activeEngine = 'demo';
    } else if (enginePref === 'codex') {
      activeEngine = cachedCodex.found && cachedCodex.loggedIn ? 'codex' : 'demo';
    } else if (enginePref === 'api') {
      activeEngine = apiCfg ? 'api' : 'demo';
    } else {
      if (cachedCodex.found && cachedCodex.loggedIn) activeEngine = 'codex';
      else if (apiCfg) activeEngine = 'api';
      else activeEngine = 'demo';
    }
    return {
      activeEngine,
      enginePref,
      codexFound: cachedCodex.found,
      codexLoggedIn: cachedCodex.loggedIn,
      codexStatus: cachedCodex.statusText,
      codexBin: cachedCodex.bin,
      apiConfigured: Boolean(apiCfg),
      apiModel: apiCfg ? apiCfg.model : null,
      apiCfg,
      busy,
      masteryTarget: MASTERY_STREAK
    };
  }

  async function callAiStructured({ prompt, decodedImages, schemaPath, schemaObj, schemaName }) {
    const info = detectEngines(false);
    if (info.activeEngine === 'codex') {
      return {
        engine: 'codex',
        data: await runCodexStructured({
          bin: info.codexBin,
          prompt,
          decodedImages,
          schemaPath
        })
      };
    }
    if (info.activeEngine === 'api') {
      return {
        engine: 'api',
        data: await runApiStructured({
          apiCfg: info.apiCfg,
          prompt,
          decodedImages,
          schemaObj,
          schemaName
        })
      };
    }
    return { engine: 'demo', data: null };
  }

  function handleStatic(pathname, res) {
    if (pathname === '/' || pathname === '/index.html') {
      sendFile(res, path.join(CORE_DIR, 'app.html'));
      return true;
    }
    if (pathname.startsWith('/core/')) {
      const name = pathname.slice('/core/'.length);
      if (!CORE_ALLOWLIST.has(name) || name.includes('/') || name.includes('..')) {
        res.writeHead(403);
        res.end('Forbidden');
        return true;
      }
      sendFile(res, path.join(CORE_DIR, name));
      return true;
    }
    if (pathname.startsWith('/theme/')) {
      const name = pathname.slice('/theme/'.length);
      if (name.includes('/') || name.includes('\\') || name.includes('..')) {
        res.writeHead(403);
        res.end('Forbidden');
        return true;
      }
      if (THEME_TEXT_ALLOWLIST.has(name)) {
        const custom = path.join(themeDir, name);
        const fallback = path.join(themeDir, 'defaults', name);
        sendFile(res, fs.existsSync(custom) ? custom : fallback);
        return true;
      }
      if (/^hero\.(jpg|jpeg|png|webp)$/i.test(name)) {
        const custom = path.join(themeDir, name);
        const fallback = path.join(themeDir, 'defaults', name);
        if (fs.existsSync(custom)) {
          sendFile(res, custom);
          return true;
        }
        if (fs.existsSync(fallback)) {
          sendFile(res, fallback);
          return true;
        }
      }
      res.writeHead(404);
      res.end('Not Found');
      return true;
    }
    if (pathname.startsWith('/data/') || pathname === '/data' || pathname.includes('..')) {
      res.writeHead(403);
      res.end('Forbidden');
      return true;
    }
    return false;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname;
      try {
        pathname = decodeURIComponent(reqUrl.pathname);
      } catch {
        sendJson(res, 400, { error: '路径编码错误' });
        return;
      }

      if (pathname.includes('\0') || pathname.includes('..') || pathname.startsWith('/data')) {
        sendJson(res, 403, { error: '禁止访问该路径' });
        return;
      }

      if (req.method === 'GET' && handleStatic(pathname, res)) return;

      if (req.method === 'GET' && pathname === '/api/status') {
        const refresh = reqUrl.searchParams.get('refresh') === '1';
        const st = detectEngines(refresh);
        sendJson(res, 200, {
          activeEngine: st.activeEngine,
          enginePref: st.enginePref,
          codexFound: st.codexFound,
          codexLoggedIn: st.codexLoggedIn,
          codexStatus: st.codexStatus,
          apiConfigured: st.apiConfigured,
          apiModel: st.apiModel,
          busy: st.busy,
          masteryTarget: st.masteryTarget
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/theme') {
        sendJson(res, 200, getThemeInfo(themeDir));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/theme/reset') {
        sendJson(res, 200, resetTheme(themeDir));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/demos') {
        sendJson(res, 200, { demos: listDemos() });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/records') {
        sendJson(res, 200, getRecordsSnapshot(dataDir));
        return;
      }

      if (req.method === 'DELETE' && pathname === '/api/records') {
        sendJson(res, 200, clearRecords(dataDir));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/api/session/')) {
        const id = pathname.slice('/api/session/'.length).trim();
        const session = getSession(dataDir, id);
        if (!session) {
          sendJson(res, 404, { error: '未找到该练习会话' });
          return;
        }
        sendJson(res, 200, { session, masteryTarget: MASTERY_STREAK });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/diagnose') {
        if (busy) {
          sendJson(res, 409, { error: '学习伙伴正在思考上一道题，请稍候几秒再点。' });
          return;
        }
        const body = await readJsonBody(req);
        const demoId = body.demoId ? String(body.demoId).trim() : null;
        const grade = String(body.grade || '').trim();
        const text = String(body.text || body.clarifyText || '').trim();

        const useDemo = Boolean(demoId) || detectEngines(false).activeEngine === 'demo';
        if (useDemo) {
          const demo = demoId ? getDemoCase(demoId) : matchDemoByGrade(grade);
          if (!demo) {
            sendJson(res, 400, { error: '未找到指定的示范题包' });
            return;
          }
          const diagResult = {
            status: 'ok',
            clarify_message: '',
            grade: demo.grade,
            topic: demo.topic,
            error_tag: demo.error_tag,
            unit_note: demo.unit_note,
            extracted_problems: demo.extracted_problems,
            cause: demo.cause,
            is_repeated: demo.is_repeated,
            repeated_summary: demo.repeated_summary,
            coach_opening: demo.coach_opening,
            parent_tip: demo.parent_tip,
            first_question: demo.questions[0]
          };
          const session = recordDiagnosis(dataDir, diagResult, { demoId: demo.id, sourceEngine: 'demo' });
          sendJson(res, 200, {
            session,
            history: getRecordsSnapshot(dataDir),
            sourceEngine: 'demo'
          });
          return;
        }

        const decodedImages = decodeDataUrls(body.images || []);
        if (decodedImages.length === 0 && !text) {
          sendJson(res, 400, { error: '请至少上传一张错题照片，或输入题目与你的作答步骤。' });
          return;
        }

        busy = true;
        try {
          const themeInfo = getThemeInfo(themeDir);
          const historySummary = getHistorySummary(dataDir);
          const prompt = buildDiagnosePrompt({
            grade,
            text,
            hasImages: decodedImages.length > 0,
            historySummary,
            persona: themeInfo.persona
          });
          const aiRes = await callAiStructured({
            prompt,
            decodedImages,
            schemaPath: diagnoseSchemaPath,
            schemaObj: diagnoseSchemaObj,
            schemaName: 'math_diagnose'
          });
          const diagResult = aiRes.data;
          if (!diagResult || !['ok', 'need_clarify'].includes(diagResult.status)) {
            throw new Error('诊断结果格式不完整，请重试');
          }
          if (diagResult.status === 'need_clarify') {
            sendJson(res, 200, {
              needClarify: true,
              clarifyMessage: diagResult.clarify_message || '题目或步骤有一处看不清，请再补清晰一点或补打那一行。',
              sourceEngine: aiRes.engine
            });
            return;
          }
          if (!validateQuestionItem(diagResult.first_question)) {
            throw new Error('生成的第一道训练题格式无效，请重试');
          }
          const session = recordDiagnosis(dataDir, diagResult, { sourceEngine: aiRes.engine });
          sendJson(res, 200, {
            session,
            history: getRecordsSnapshot(dataDir),
            sourceEngine: aiRes.engine
          });
          return;
        } finally {
          busy = false;
        }
      }

      if (req.method === 'POST' && pathname === '/api/grade-work') {
        if (busy) {
          sendJson(res, 409, { error: '学习伙伴正在批改上一张照片，请稍候几秒。' });
          return;
        }
        const body = await readJsonBody(req);
        const sessionId = String(body.sessionId || '').trim();
        const session = getSession(dataDir, sessionId);
        if (!session) {
          sendJson(res, 404, { error: '未找到该练习会话' });
          return;
        }
        const qIdx = Number.isInteger(body.questionIndex) ? body.questionIndex : 0;
        const q = (session.questions || [])[qIdx];
        if (!q) {
          sendJson(res, 404, { error: '未找到对应题目' });
          return;
        }
        const decodedImages = decodeDataUrls(body.images || []);
        if (decodedImages.length === 0) {
          sendJson(res, 400, { error: '请先拍照上传你的解题过程。' });
          return;
        }
        const info = detectEngines(false);
        if (info.activeEngine === 'demo') {
          sendJson(res, 400, { error: '当前为离线示范模式，拍照批改解题过程需要本机已登录 Codex 或配置 API，请切到「直接填结果」体验。' });
          return;
        }

        busy = true;
        try {
          const themeInfo = getThemeInfo(themeDir);
          const prompt = buildGradeWorkPrompt({
            grade: session.grade,
            topic: session.topic,
            errorTag: session.errorTag,
            cause: session.cause,
            question: q.question,
            expectedSolution: q.solution,
            expectedFields: q.fields,
            persona: themeInfo.persona
          });
          const aiRes = await callAiStructured({
            prompt,
            decodedImages,
            schemaPath: gradeSchemaPath,
            schemaObj: gradeSchemaObj,
            schemaName: 'math_grade_work'
          });
          const gradeResult = aiRes.data;
          if (!gradeResult || !['ok', 'need_clarify'].includes(gradeResult.status)) {
            throw new Error('批改结果格式不完整，请重试');
          }
          if (gradeResult.status === 'need_clarify') {
            sendJson(res, 200, {
              needClarify: true,
              clarifyMessage: gradeResult.clarify_message || '照片有一处没看清，请拍清晰一些再上传。',
              sourceEngine: aiRes.engine
            });
            return;
          }

          if (gradeResult.is_correct) {
            const updated = recordAttempt(dataDir, sessionId, {
              questionIndex: qIdx,
              question: q.question,
              attemptsCount: body.attemptsCount,
              usedHint: body.usedHint,
              viewedSolution: false,
              correct: true
            });
            sendJson(res, 200, {
              gradeResult,
              session: updated.session,
              latestAttempt: updated.latestAttempt,
              history: getRecordsSnapshot(dataDir),
              sourceEngine: aiRes.engine
            });
            return;
          }

          sendJson(res, 200, {
            gradeResult,
            session,
            sourceEngine: aiRes.engine
          });
          return;
        } finally {
          busy = false;
        }
      }

      if (req.method === 'POST' && pathname === '/api/attempt') {
        const body = await readJsonBody(req);
        const sessionId = String(body.sessionId || '').trim();
        if (!sessionId) {
          sendJson(res, 400, { error: '缺少 sessionId' });
          return;
        }
        const updated = recordAttempt(dataDir, sessionId, body);
        if (!updated) {
          sendJson(res, 404, { error: '未找到该练习会话' });
          return;
        }
        sendJson(res, 200, {
          ...updated,
          history: getRecordsSnapshot(dataDir)
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/next-question') {
        if (busy) {
          sendJson(res, 409, { error: '学习伙伴正在准备新题目，请稍候。' });
          return;
        }
        const body = await readJsonBody(req);
        const sessionId = String(body.sessionId || '').trim();
        const session = getSession(dataDir, sessionId);
        if (!session) {
          sendJson(res, 404, { error: '未找到该练习会话' });
          return;
        }

        const lastAttempt = [...(session.attempts || [])].sort((a, b) => a.questionIndex - b.questionIndex).pop();
        let difficulty = String(body.mode || '').trim();
        if (!['scaffold', 'standard', 'transfer'].includes(difficulty)) {
          if (!lastAttempt || lastAttempt.viewedSolution || !lastAttempt.correct) {
            difficulty = 'scaffold';
          } else if (lastAttempt.usedHint || !lastAttempt.independent) {
            difficulty = 'standard';
          } else {
            difficulty = 'transfer';
          }
        }

        const info = detectEngines(false);
        if (session.sourceEngine === 'demo' || session.demoId || info.activeEngine === 'demo') {
          const demo = getDemoCase(session.demoId) || matchDemoByGrade(session.grade);
          const nextIdx = session.questions.length % demo.questions.length;
          const baseQ = demo.questions[nextIdx];
          const questionObj = session.questions.length < demo.questions.length
            ? baseQ
            : {
                ...baseQ,
                coach_prompt: `再来一轮巩固！这是第 ${session.questions.length + 1} 题，这次不看提示试试看。`
              };
          const updatedSession = appendQuestion(dataDir, sessionId, questionObj);
          sendJson(res, 200, {
            question: questionObj,
            questionIndex: updatedSession.questions.length - 1,
            session: updatedSession,
            sourceEngine: 'demo'
          });
          return;
        }

        busy = true;
        try {
          const themeInfo = getThemeInfo(themeDir);
          const lastOutcome = lastAttempt
            ? (lastAttempt.independent
                ? '上一题一次独立答对（未用提示、未看讲解）'
                : lastAttempt.viewedSolution
                  ? '上一题看了讲解，需要重新换题巩固'
                  : lastAttempt.usedHint
                    ? '上一题用了提示后答对，需要再独立做一道新题'
                    : '上一题尝试了多次才答对，需要换题稳固')
            : '开始新一题';

          const prompt = buildPracticePrompt({
            grade: session.grade,
            topic: session.topic,
            errorTag: session.errorTag,
            cause: session.cause,
            difficulty,
            previousQuestions: (session.questions || []).map((q) => q.question),
            lastOutcome,
            persona: themeInfo.persona
          });
          const aiRes = await callAiStructured({
            prompt,
            decodedImages: [],
            schemaPath: practiceSchemaPath,
            schemaObj: practiceSchemaObj,
            schemaName: 'math_practice_question'
          });
          if (!validateQuestionItem(aiRes.data)) {
            throw new Error('生成的新题目格式无效，请重试');
          }
          const updatedSession = appendQuestion(dataDir, sessionId, aiRes.data);
          sendJson(res, 200, {
            question: aiRes.data,
            questionIndex: updatedSession.questions.length - 1,
            session: updatedSession,
            sourceEngine: aiRes.engine
          });
          return;
        } finally {
          busy = false;
        }
      }

      sendJson(res, 404, { error: '接口不存在' });
    } catch (err) {
      const code = err && err.statusCode ? err.statusCode : 500;
      sendJson(res, code, { error: (err && err.message) || '服务器内部错误' });
    }
  });

  return server;
}

function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  try {
    if (process.platform === 'darwin') {
      cp.spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'win32') {
      cp.spawn('cmd.exe', ['/d', '/s', '/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else {
      cp.spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {}
}

function listenWithFallback(server, startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    let tries = 0;
    const tryListen = () => {
      const onErr = (err) => {
        if (err && err.code === 'EADDRINUSE' && startPort !== 0 && tries < maxTries) {
          tries += 1;
          port += 1;
          server.once('error', onErr);
          server.listen(port, '127.0.0.1');
        } else {
          reject(err);
        }
      };
      server.once('error', onErr);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onErr);
        const addr = server.address();
        resolve(addr.port);
      });
    };
    tryListen();
  });
}

if (require.main === module) {
  const startPort = process.env.PORT !== undefined ? Number(process.env.PORT) : 4318;
  const server = createApp();
  listenWithFallback(server, Number.isFinite(startPort) ? startPort : 4318)
    .then((port) => {
      const url = `http://127.0.0.1:${port}/`;
      console.log('==============================================');
      console.log('  数学学习伙伴 已启动（本地安全模式）');
      console.log('  打开地址：' + url);
      console.log('  关闭本窗口即可停止服务。');
      console.log('==============================================');
      openBrowser(url);
    })
    .catch((err) => {
      console.error('启动失败：', err.message);
      process.exitCode = 1;
    });
}

module.exports = {
  createApp,
  findCodexBinary,
  checkCodexLogin,
  getThemeInfo,
  resetTheme
};
