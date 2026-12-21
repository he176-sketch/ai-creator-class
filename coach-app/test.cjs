'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { parseMathNumber, isCloseNumber, fieldAcceptsPercent } = require('./core/math.cjs');
const { DEMO_CASES } = require('./core/demo-data.cjs');
const { createApp } = require('./core/server.cjs');

async function reqJson(baseUrl, method, urlPath, body) {
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json, headers: res.headers };
}

function listenTemp(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => server.close(resolve));
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const f = path.join(src, e.name);
    const t = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(f, t);
    else fs.copyFileSync(f, t);
  }
}

async function runUnitTests() {
  // 1. parseMathNumber tests
  assert.equal(parseMathNumber('42'), 42);
  assert.equal(parseMathNumber('−3.5'), -3.5);
  assert.equal(parseMathNumber('－０.５'), -0.5);
  assert.ok(isCloseNumber(parseMathNumber('36/5'), 7.2));
  assert.ok(isCloseNumber(parseMathNumber('7 1/5'), 7.2));
  assert.ok(isCloseNumber(parseMathNumber('7又1/5'), 7.2));
  assert.ok(isCloseNumber(parseMathNumber('-2又1/4'), -2.25));
  assert.ok(isCloseNumber(parseMathNumber('-2 1/4'), -2.25));
  assert.equal(parseMathNumber('90%', { isPercent: true }), 90);
  assert.ok(Number.isNaN(parseMathNumber('90%', { isPercent: false })));
  assert.ok(Number.isNaN(parseMathNumber('1/0')));
  assert.ok(Number.isNaN(parseMathNumber('abc')));
  assert.ok(Number.isNaN(parseMathNumber('')));
  assert.ok(fieldAcceptsPercent({ label: '成活率（%）', unit_hint: '' }));
  assert.ok(!fieldAcceptsPercent({ label: 'x 的值', unit_hint: '填整数' }));

  // 2. Demo bank sanity + cross-check answers & hints
  assert.equal(DEMO_CASES.length, 4);
  for (const c of DEMO_CASES) {
    assert.ok(c.questions.length >= 4, `${c.id} should have >=4 questions`);
    for (const q of c.questions) {
      assert.ok(q.question && q.hint && q.solution && q.fields.length >= 1);
      for (const f of q.fields) {
        assert.ok(Number.isFinite(f.answer), `${c.id} invalid answer`);
      }
    }
  }
  // 回归检查：确保修复旧版提示词数字串题 Bug
  assert.ok(DEMO_CASES[0].questions[1].hint.includes('6') && !DEMO_CASES[0].questions[1].hint.includes('四倍'));
  assert.ok(DEMO_CASES[3].questions[1].hint.includes('x² + 3x − 4'));
  console.log('[PASS] 单元测试：数学解析器（含带分数/全角/百分数）与 4 年级题库完整性');
}

async function runIntegrationTests() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coach-test-'));
  const themeDir = path.join(tmp, 'theme');
  const dataDir = path.join(tmp, 'data');
  copyDir(path.join(__dirname, 'theme'), themeDir);

  const server = createApp({ themeDir, dataDir, engine: 'auto' });
  const baseUrl = await listenTemp(server);

  try {
    // 1. Status endpoint
    const st = await reqJson(baseUrl, 'GET', '/api/status');
    assert.equal(st.status, 200);
    assert.ok(['codex', 'api', 'demo'].includes(st.json.activeEngine));
    console.log(`[PASS] 状态探测：activeEngine=${st.json.activeEngine}, codexFound=${st.json.codexFound}, codexLoggedIn=${st.json.codexLoggedIn}`);

    // 2. Path traversal / data isolation
    for (const bad of ['/data/records.json', '/core/../data/records.json', '/theme/../data/records.json', '/core/server.cjs']) {
      const r = await fetch(baseUrl + bad);
      assert.ok([400, 403, 404].includes(r.status), `expected blocked for ${bad}, got ${r.status}`);
    }
    const rawTraversal = await new Promise((resolve, reject) => {
      const req = http.request(baseUrl + '/theme/%2e%2e/data/records.json', (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      req.end();
    });
    assert.ok([400, 403, 404].includes(rawTraversal));
    console.log('[PASS] 安全隔离：/data/* 与路径穿越请求已全部拦截');

    // 3. Theme read + corruption resilience + reset
    const t0 = await reqJson(baseUrl, 'GET', '/api/theme');
    assert.equal(t0.status, 200);
    assert.equal(t0.json.personaValid, true);
    assert.equal(t0.json.persona.heroName, '零翼');

    fs.writeFileSync(path.join(themeDir, 'persona.json'), '{broken json!!!', 'utf8');
    const tBad = await reqJson(baseUrl, 'GET', '/api/theme');
    assert.equal(tBad.status, 200);
    assert.equal(tBad.json.personaValid, false);
    assert.equal(tBad.json.persona.heroName, '零翼');

    const tReset = await reqJson(baseUrl, 'POST', '/api/theme/reset');
    assert.equal(tReset.status, 200);
    assert.equal(tReset.json.personaValid, true);
    console.log('[PASS] 皮肤保护：损坏 persona.json 自动回退默认，一键还原正常');

    // 4. Demo end-to-end loop: diagnose -> hint (no streak) -> 2 independent -> mastered -> repeat alert -> clear
    const d1 = await reqJson(baseUrl, 'POST', '/api/diagnose', { demoId: 'demo-7' });
    assert.equal(d1.status, 200);
    assert.equal(d1.json.sourceEngine, 'demo');
    const sId = d1.json.session.id;

    // Q0: used hint -> should NOT count as independent streak
    const a0 = await reqJson(baseUrl, 'POST', '/api/attempt', {
      sessionId: sId, questionIndex: 0, question: 'Q0',
      attemptsCount: 1, usedHint: true, viewedSolution: false, correct: true
    });
    assert.equal(a0.status, 200);
    assert.equal(a0.json.session.independentStreak, 0);
    assert.equal(a0.json.session.mastered, false);

    // Q1: independent correct -> streak = 1
    const n1 = await reqJson(baseUrl, 'POST', '/api/next-question', { sessionId: sId });
    assert.equal(n1.status, 200);
    assert.equal(n1.json.questionIndex, 1);
    const a1 = await reqJson(baseUrl, 'POST', '/api/attempt', {
      sessionId: sId, questionIndex: 1, question: n1.json.question.question,
      attemptsCount: 1, usedHint: false, viewedSolution: false, correct: true
    });
    assert.equal(a1.json.session.independentStreak, 1);
    assert.equal(a1.json.session.mastered, false);

    // Q2: independent correct -> streak = 2 -> MASTERED!
    const n2 = await reqJson(baseUrl, 'POST', '/api/next-question', { sessionId: sId });
    assert.equal(n2.json.questionIndex, 2);
    const a2 = await reqJson(baseUrl, 'POST', '/api/attempt', {
      sessionId: sId, questionIndex: 2, question: n2.json.question.question,
      attemptsCount: 1, usedHint: false, viewedSolution: false, correct: true
    });
    assert.equal(a2.json.session.independentStreak, 2);
    assert.equal(a2.json.session.mastered, true);

    // Second diagnosis on same topic -> repeatCount >= 2, isRepeated === true
    const d2 = await reqJson(baseUrl, 'POST', '/api/diagnose', { demoId: 'demo-7' });
    assert.equal(d2.json.session.isRepeated, true);
    assert.ok(d2.json.session.repeatCount >= 2);

    const rec = await reqJson(baseUrl, 'GET', '/api/records');
    assert.equal(rec.json.totalSessions, 2);
    assert.equal(rec.json.masteredCount, 1);
    assert.ok(rec.json.repeatedTopics.length >= 1);

    // Clear records
    const clr = await reqJson(baseUrl, 'DELETE', '/api/records');
    assert.equal(clr.status, 200);
    const rec2 = await reqJson(baseUrl, 'GET', '/api/records');
    assert.equal(rec2.json.totalSessions, 0);
    console.log('[PASS] 完整闭环：提示不计入掌握、连对 2 题过关、二次诊断自动聚合重复错因、记录清空成功');

    // 5. Real Codex E2E test: pure-image diagnosis (NO grade, NO text) + photo work grading
    if (st.json.activeEngine === 'codex' && process.env.SKIP_CODEX_E2E !== '1') {
      console.log('[INFO] 开始真实 Codex CLI 订阅端到端验证（纯图片错卷诊断 + 拍照批改过程）...');
      const mockPngPath = path.resolve(__dirname, '..', '..', '模拟数学错卷.png');
      let diagPayload;
      if (fs.existsSync(mockPngPath)) {
        const b64 = fs.readFileSync(mockPngPath).toString('base64');
        diagPayload = {
          images: [{ name: '模拟数学错卷.png', dataUrl: `data:image/png;base64,${b64}` }]
        };
      } else {
        diagPayload = {
          text: '第一题：解方程 2 - 3(x - 2) = -4，我写的第一步是 2 - 3x - 6 = -4。\n第二题：化简 7a - (3a - 5)，我写的是 7a - 3a - 5 = 4a - 5。'
        };
      }

      const t0 = Date.now();
      const liveDiag = await reqJson(baseUrl, 'POST', '/api/diagnose', diagPayload);
      const dt1 = ((Date.now() - t0) / 1000).toFixed(1);
      assert.equal(liveDiag.status, 200, liveDiag.text);
      assert.equal(liveDiag.json.sourceEngine, 'codex');
      assert.equal(liveDiag.json.needClarify, undefined, JSON.stringify(liveDiag.json));
      const ls = liveDiag.json.session;
      assert.equal(ls.isRepeated, true, '两道题同类符号错误应标记 isRepeated=true');
      assert.ok(ls.questions[0].fields.length >= 1 && ls.questions[0].fields.length <= 3);
      console.log(`[PASS] Codex 纯图片错卷诊断（${dt1}s）：topic=${ls.topic}, tag=${ls.errorTag}, isRepeated=${ls.isRepeated}, extracted=${ls.extractedProblems.length}, firstQ=${ls.questions[0].question}`);

      // Test POST /api/grade-work with demo error image (should return need_clarify or is_correct=false, never crash)
      const t2 = Date.now();
      const gradeRes = await reqJson(baseUrl, 'POST', '/api/grade-work', {
        sessionId: ls.id,
        questionIndex: 0,
        images: diagPayload.images || [],
        usedHint: false,
        attemptsCount: 1
      });
      const dt3 = ((Date.now() - t2) / 1000).toFixed(1);
      if (diagPayload.images) {
        assert.equal(gradeRes.status, 200, gradeRes.text);
        assert.equal(gradeRes.json.sourceEngine, 'codex');
        assert.ok(
          gradeRes.json.needClarify === true ||
          (gradeRes.json.gradeResult && gradeRes.json.gradeResult.is_correct === false),
          `unexpected grade response: ${gradeRes.text}`
        );
        console.log(`[PASS] Codex 拍照批改过程校验（${dt3}s）：needClarify=${Boolean(gradeRes.json.needClarify)}, isCorrect=${gradeRes.json.gradeResult?.is_correct}`);
      }
    } else {
      console.log('[SKIP] 未启用真实 Codex E2E（engine=' + st.json.activeEngine + '）');
    }
  } finally {
    await closeServer(server);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

(async () => {
  try {
    await runUnitTests();
    await runIntegrationTests();
    console.log('=== coach-app 全部测试通过 ===');
  } catch (err) {
    console.error('测试失败：', err);
    process.exitCode = 1;
  }
})();
