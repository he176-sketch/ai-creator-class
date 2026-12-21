'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const { parseMathNumber, isCloseNumber, fieldAcceptsPercent } = window.MathCheck;

  const SESSION_KEY = 'study_coach_active_state_v3';
  const DIFF_LABELS = {
    scaffold: '拆步巩固',
    standard: '同类变式',
    transfer: '独立验收'
  };

  let state = {
    view: 'capture',
    session: null,
    currentQIdx: 0,
    qLocal: {}, // { [idx]: { attemptsCount, usedHint, viewedSolution, done, correct, values, answerMode, workResult, workClarify } }
    masteryTarget: 2,
    engine: 'demo',
    persona: {},
    themeVersion: ''
  };

  let pendingImages = []; // capture page [{ name, dataUrl }]
  let workImages = []; // practice page [{ name, dataUrl }]
  let isBusy = false;
  let toastTimer = null;

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
  }

  function setBusy(on, title = '伙伴正在认真看题…', desc = '正在识别题目与手写步骤，通常需要 6～25 秒，请稍等。') {
    isBusy = on;
    $('busyTitle').textContent = title;
    $('busyDesc').textContent = desc;
    $('busyOverlay').hidden = !on;
  }

  function setBubble(text) {
    if (text) $('coachBubble').textContent = text;
  }

  function saveState() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        view: state.view,
        session: state.session,
        currentQIdx: state.currentQIdx,
        qLocal: state.qLocal
      }));
    } catch {}
  }

  function loadState() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        state.view = saved.view || 'capture';
        state.session = saved.session || null;
        state.currentQIdx = Number.isInteger(saved.currentQIdx) ? saved.currentQIdx : 0;
        state.qLocal = saved.qLocal || {};
      }
    } catch {}
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `请求失败（${res.status}）`);
    }
    return data;
  }

  function applyTheme(info) {
    if (!info) return;
    const p = info.persona || {};
    state.persona = p;
    document.title = p.appTitle || `${p.heroName || '零翼'} · 数学学习伙伴`;
    $('appTitle').textContent = p.appTitle || '数学学习伙伴';
    $('authorBadge').textContent = p.author ? `创作者 · ${p.author}` : '';
    $('heroName').textContent = p.heroName || '零翼';
    $('heroSubtitle').textContent = p.subtitle || '';
    $('energyLabel').textContent = p.energyLabel || '能量充能';
    $('themeHint').textContent = p.themeHint || '';
    $('themeWarn').hidden = info.personaValid !== false;

    if (info.version && info.version !== state.themeVersion) {
      const firstLoad = !state.themeVersion;
      state.themeVersion = info.version;
      $('themeCss').setAttribute('href', `/theme/theme.css?v=${encodeURIComponent(info.version)}`);
      if (info.heroUrl) {
        $('heroImg').src = `${info.heroUrl}?v=${encodeURIComponent(info.version)}`;
      }
      if (!firstLoad) {
        toast('已自动换上你的新皮肤！');
        if (state.view === 'capture') setBubble(p.greetings);
      } else if (state.view === 'capture') {
        setBubble(p.greetings);
      }
    }
  }

  async function pollTheme() {
    try {
      const info = await api('/api/theme');
      applyTheme(info);
    } catch {}
  }

  async function refreshStatus(force = false) {
    try {
      const st = await api('/api/status' + (force ? '?refresh=1' : ''));
      state.engine = st.activeEngine;
      state.masteryTarget = st.masteryTarget || 2;
      const badge = $('engineBadge');
      badge.className = 'engine-badge ' + st.activeEngine;
      if (st.activeEngine === 'codex') {
        badge.textContent = 'Codex 订阅直连';
        badge.title = '已连接本机已登录的 Codex CLI，免额外 API Key。点击可重新检测。';
      } else if (st.activeEngine === 'api') {
        badge.textContent = `API 直连 (${st.apiModel || '多模态'})`;
        badge.title = '已连接本机配置的 API 服务。点击可重新检测。';
      } else {
        badge.textContent = '离线示范模式';
        badge.title = '未检测到已登录的 Codex 或 API Key，当前可使用内置示范题。点击重新检测。';
      }
      if (force) toast(`连接状态已刷新：${badge.textContent}`);
    } catch {}
  }

  async function loadDemos() {
    try {
      const { demos } = await api('/api/demos');
      const wrap = $('demoList');
      wrap.replaceChildren();
      for (const d of demos) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'demo-card';
        const b = document.createElement('b');
        b.textContent = '内置示范';
        const strong = document.createElement('strong');
        strong.textContent = d.topic;
        const small = document.createElement('small');
        small.textContent = `典型错因：${d.error_tag}`;
        btn.append(b, strong, small);
        btn.onclick = () => startDiagnosis({ demoId: d.id });
        wrap.append(btn);
      }
    } catch {}
  }

  function updateEnergyUI() {
    const s = state.session;
    const target = state.masteryTarget || 2;
    const streak = s ? (s.independentStreak || 0) : 0;
    const shown = Math.min(streak, target);
    $('energyText').textContent = s && s.mastered ? `${target} / ${target} ✓` : `${shown} / ${target}`;
    $('energyFill').style.width = `${Math.min(100, (shown / target) * 100)}%`;
    $('energyNote').textContent = s && s.mastered
      ? '本轮已达成连续 2 题首次独立答对！建议隔天再抽一题复测。'
      : `连续 ${target} 道题首次独立答对（未用提示、未看讲解）即过关！`;
  }

  function switchView(name) {
    state.view = name;
    const views = {
      capture: $('viewCapture'),
      diagnosis: $('viewDiagnosis'),
      practice: $('viewPractice'),
      summary: $('viewSummary'),
      records: $('viewRecords')
    };
    Object.entries(views).forEach(([k, el]) => { el.hidden = k !== name; });

    $('navCapture').classList.toggle('active', name !== 'records');
    $('navRecords').classList.toggle('active', name === 'records');

    const hasSession = Boolean(state.session);
    $('stepDiagBtn').disabled = !hasSession;
    $('stepPracBtn').disabled = !hasSession;
    $('stepSumBtn').disabled = !hasSession;

    const order = ['capture', 'diagnosis', 'practice', 'summary'];
    const activeIdx = order.indexOf(name);
    document.querySelectorAll('.step-item').forEach((btn) => {
      const idx = order.indexOf(btn.dataset.step);
      btn.classList.toggle('now', btn.dataset.step === name);
      btn.classList.toggle('done', activeIdx >= 0 && idx < activeIdx && hasSession);
    });

    updateEnergyUI();
    saveState();

    if (name === 'diagnosis') renderDiagnosis();
    if (name === 'practice') renderPractice();
    if (name === 'summary') renderSummary();
    if (name === 'records') loadRecords();
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
        reject(new Error('仅支持 PNG、JPG 或 WebP 图片'));
        return;
      }
      if (file.size > 16 * 1024 * 1024) {
        reject(new Error('单张原图不能超过 16 MB'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('无法打开图片，请换一张'));
        img.onload = () => {
          const maxSide = 1600;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          if (scale === 1 && file.size <= 350 * 1024) {
            resolve({ name: file.name || '错题照片', dataUrl: reader.result });
            return;
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({
            name: file.name || '错题照片',
            dataUrl: canvas.toDataURL('image/jpeg', 0.86)
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderPreviewList(gridEl, arr, onChange) {
    gridEl.replaceChildren();
    gridEl.hidden = arr.length === 0;
    arr.forEach((img, i) => {
      const card = document.createElement('div');
      card.className = 'preview-item';
      const el = document.createElement('img');
      el.src = img.dataUrl;
      el.alt = img.name;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'preview-remove';
      del.textContent = '×';
      del.setAttribute('aria-label', '移除照片');
      del.onclick = () => {
        arr.splice(i, 1);
        onChange();
      };
      card.append(el, del);
      gridEl.append(card);
    });
  }

  async function addFilesTo(arr, fileList, maxCount, onDone) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const f of files) {
      if (arr.length >= maxCount) {
        toast(`一次最多上传 ${maxCount} 张照片`);
        break;
      }
      try {
        const compressed = await compressImage(f);
        arr.push(compressed);
      } catch (e) {
        toast(e.message);
      }
    }
    onDone();
  }

  function renderPreviews() {
    renderPreviewList($('previewGrid'), pendingImages, renderPreviews);
  }

  function renderWorkPreviews() {
    renderPreviewList($('workPreviewGrid'), workImages, renderWorkPreviews);
  }

  async function startDiagnosis({ demoId = null, clarifyText = '' } = {}) {
    if (isBusy) return;

    if (!demoId && state.engine !== 'demo' && pendingImages.length === 0 && !clarifyText) {
      toast('请先拍照上传错卷照片（或直接按 Ctrl/⌘ + V 粘贴截图）。');
      return;
    }

    const useLocalBusy = !demoId && state.engine !== 'demo';
    if (useLocalBusy) {
      setBusy(true, `${state.persona.heroName || '伙伴'}正在认真看卷…`, '正在抄清题目与手写步骤、对比历史错因并准备第 1 题，通常需要 6～25 秒。');
    }

    try {
      const res = await api('/api/diagnose', {
        method: 'POST',
        body: JSON.stringify({
          clarifyText,
          images: demoId ? [] : pendingImages,
          demoId
        })
      });

      if (res.needClarify) {
        $('clarifyText').textContent = res.clarifyMessage;
        $('clarifyBox').hidden = false;
        setBubble(res.clarifyMessage);
        return;
      }

      $('clarifyBox').hidden = true;
      $('clarifyInput').value = '';
      state.session = res.session;
      state.currentQIdx = 0;
      state.qLocal = {};
      pendingImages = [];
      workImages = [];
      renderPreviews();
      renderWorkPreviews();
      setBubble(res.session.coachOpening || state.persona.greetings);
      switchView('diagnosis');
    } catch (e) {
      toast(e.message);
      setBubble('刚刚网络或连接有点小波动，再试一次，或者先点下方示范题体验！');
    } finally {
      if (useLocalBusy) setBusy(false);
    }
  }

  function renderDiagnosis() {
    const s = state.session;
    if (!s) return switchView('capture');

    $('diagMeta').textContent = `${s.grade ? s.grade + ' · ' : ''}${s.unitNote || '按原题同类训练'}`;
    $('diagTopic').textContent = s.topic || '错因诊断';
    $('diagEngineTag').textContent = s.sourceEngine === 'codex'
      ? 'Codex 实时诊断'
      : s.sourceEngine === 'api'
        ? 'API 实时诊断'
        : '离线示范诊断';

    $('repeatBanner').hidden = !s.isRepeated;
    if (s.isRepeated) {
      $('repeatCount').textContent = String(s.repeatCount || 2);
      $('repeatSummary').textContent = s.repeatedSummary || '同类错因再次出现，建议把最先出错的那一步彻底练透。';
    }

    $('diagErrorTag').textContent = s.errorTag || '关键步骤待巩固';
    $('diagCause').textContent = s.cause || '';
    $('diagParentTip').textContent = s.parentTip || '';

    const extWrap = $('extractedList');
    extWrap.replaceChildren();
    const list = s.extractedProblems || [];
    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'inline-note';
      empty.textContent = '（未提取到原题摘录，可直接核对上方错因后开始训练）';
      extWrap.append(empty);
    } else {
      for (const p of list) {
        const div = document.createElement('div');
        div.className = 'extracted-item';
        const q = document.createElement('div');
        q.textContent = `原题：${p.question}`;
        const w = document.createElement('div');
        w.className = 'wrong-step';
        w.textContent = `作答：${p.student_work}`;
        const e = document.createElement('div');
        e.className = 'earliest';
        e.textContent = `最先出错：${p.earliest_mistake}`;
        div.append(q, w, e);
        extWrap.append(div);
      }
    }
  }

  function defaultAnswerMode() {
    const s = state.session;
    if (state.engine === 'demo' || (s && s.sourceEngine === 'demo')) return 'type';
    return 'photo';
  }

  function ensureLocalQ(idx, fields) {
    if (!state.qLocal[idx]) {
      state.qLocal[idx] = {
        attemptsCount: 0,
        usedHint: false,
        viewedSolution: false,
        done: false,
        correct: false,
        values: fields.map(() => ''),
        answerMode: defaultAnswerMode(),
        workResult: null,
        workClarify: ''
      };
    }
    if (!state.qLocal[idx].answerMode) {
      state.qLocal[idx].answerMode = defaultAnswerMode();
    }
    return state.qLocal[idx];
  }

  function applyAnswerModeUI(local) {
    const mode = local.answerMode || defaultAnswerMode();
    const isPhoto = mode === 'photo';
    $('tabPhotoWork').classList.toggle('active', isPhoto);
    $('tabPhotoWork').setAttribute('aria-selected', String(isPhoto));
    $('tabTypeAnswer').classList.toggle('active', !isPhoto);
    $('tabTypeAnswer').setAttribute('aria-selected', String(!isPhoto));
    $('panelPhotoWork').hidden = !isPhoto;
    $('practiceForm').hidden = isPhoto;
    $('workActiveActions').hidden = local.done || !isPhoto;
    $('pracActiveActions').hidden = local.done || isPhoto;
  }

  function renderPractice() {
    const s = state.session;
    if (!s || !s.questions || !s.questions.length) return switchView('capture');

    const idx = Math.max(0, Math.min(state.currentQIdx, s.questions.length - 1));
    state.currentQIdx = idx;
    const q = s.questions[idx];
    const local = ensureLocalQ(idx, q.fields);

    $('pracMeta').textContent = `${s.grade ? s.grade + ' · ' : ''}${s.topic}`;
    $('pracHeading').textContent = `专项训练 · 第 ${idx + 1} 题`;
    const diff = q.difficulty || 'standard';
    $('diffBadge').textContent = DIFF_LABELS[diff] || '同类变式';
    $('diffBadge').className = 'diff-badge ' + diff;

    $('pracGoal').textContent = q.step_goal ? `本题重点：${q.step_goal}` : '在草稿纸写清每一步，或直接填写答案';
    $('pracQuestion').textContent = q.question;

    // 渲染拍照批改结果区
    if (local.workClarify) {
      $('workClarifyText').textContent = local.workClarify;
      $('workClarifyBox').hidden = false;
    } else {
      $('workClarifyBox').hidden = true;
    }

    if (local.workResult) {
      const wr = local.workResult;
      const box = $('workResultBox');
      box.hidden = false;
      box.className = 'work-result-box ' + (wr.is_correct ? 'ok' : 'err');
      $('workResultHead').textContent = wr.is_correct
        ? '✓ 过程与结果都正确！'
        : '× 这一步还有一点问题，先改完再重拍一次';
      $('workSameMistake').hidden = !wr.same_mistake_again;
      $('workStepsText').textContent = wr.student_steps || '（已读取图片）';
      $('workFeedbackText').textContent = wr.step_feedback || '';
    } else {
      $('workResultBox').hidden = true;
    }

    // 渲染快捷填结果输入区
    const wrap = $('fieldsWrap');
    wrap.replaceChildren();
    q.fields.forEach((f, i) => {
      const box = document.createElement('div');
      box.className = 'answer-field';
      const label = document.createElement('label');
      label.setAttribute('for', `ans-${i}`);
      label.textContent = f.label;
      const input = document.createElement('input');
      input.id = `ans-${i}`;
      input.type = 'text';
      input.inputMode = 'decimal';
      input.placeholder = fieldAcceptsPercent(f) ? '只填数字（也可带%）' : '填数字、小数或分数';
      input.value = local.values[i] ?? '';
      input.readOnly = local.done;
      input.required = true;
      input.maxLength = 32;
      input.oninput = () => {
        local.values[i] = input.value;
        saveState();
      };
      box.append(label, input);
      if (f.unit_hint) {
        const sm = document.createElement('small');
        sm.textContent = f.unit_hint;
        box.append(sm);
      }
      wrap.append(box);
    });

    const hintBox = $('hintBox');
    if (local.usedHint && !local.done) {
      hintBox.textContent = `${state.persona.hintLead || '小提示：'}${q.hint}`;
      hintBox.hidden = false;
    } else {
      hintBox.hidden = true;
    }

    const fb = $('feedbackBox');
    const sol = $('solutionBox');
    if (local.done) {
      fb.hidden = false;
      sol.hidden = false;
      sol.textContent = `解析：${q.solution}`;
      if (local.correct) {
        const indep = !local.usedHint && !local.viewedSolution && local.attemptsCount === 1;
        fb.className = 'feedback-box ok';
        fb.textContent = indep
          ? '✓ 首次独立答对！能量 +1！'
          : local.usedHint
            ? '✓ 答对了！（本次用了小提示，不算独立过关，再独立来一题吧）'
            : '✓ 修正后答对了！（再独立一次拿下新题就能充能哦）';
      } else {
        fb.className = 'feedback-box err';
        fb.textContent = '已查看分步讲解。这道题不算独立过关，换一道新数字的题目自己试一次！';
      }
      $('pracDoneActions').hidden = false;
      $('btnNextQuestion').textContent = s.mastered ? '查看掌握报告 →' : '继续同类题训练 →';
    } else {
      fb.hidden = true;
      sol.hidden = true;
      $('pracDoneActions').hidden = true;
      if (!local.workResult && q.coach_prompt) setBubble(q.coach_prompt);
    }

    applyAnswerModeUI(local);
    renderWorkPreviews();
    updateEnergyUI();
    saveState();
  }

  async function submitAttemptToServer(correct, local) {
    const s = state.session;
    const q = s.questions[state.currentQIdx];
    try {
      const res = await api('/api/attempt', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: s.id,
          questionIndex: state.currentQIdx,
          question: q.question,
          attemptsCount: local.attemptsCount,
          usedHint: local.usedHint,
          viewedSolution: local.viewedSolution,
          correct
        })
      });
      state.session = res.session;
      updateEnergyUI();
      saveState();
    } catch (e) {
      toast('保存进度失败：' + e.message);
    }
  }

  async function handleGradeWork() {
    if (isBusy) return;
    const s = state.session;
    const idx = state.currentQIdx;
    const q = s.questions[idx];
    const local = ensureLocalQ(idx, q.fields);
    if (local.done) return;

    if (!workImages.length) {
      toast('请先拍照上传你的解题过程照片（或按 Ctrl/⌘+V 粘贴截图）。');
      return;
    }

    local.workClarify = '';
    setBusy(true, `${state.persona.heroName || '伙伴'}正在逐行批改…`, '正在识别你的手写步骤并核对每一步，通常需要 6～20 秒。');
    try {
      const nextAttempts = local.attemptsCount + 1;
      const res = await api('/api/grade-work', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: s.id,
          questionIndex: idx,
          images: workImages,
          usedHint: local.usedHint,
          attemptsCount: nextAttempts
        })
      });

      if (res.needClarify) {
        local.workClarify = res.clarifyMessage;
        setBubble(res.clarifyMessage);
        renderPractice();
        return;
      }

      local.attemptsCount = nextAttempts;
      local.workResult = res.gradeResult;
      workImages = [];

      if (res.gradeResult.is_correct) {
        local.done = true;
        local.correct = true;
        state.session = res.session;
        setBubble(
          state.session.mastered
            ? (state.persona.celebrateMastery || '连续两题独立过关！')
            : (res.gradeResult.coach_reply || state.persona.encourageCorrect)
        );
      } else {
        setBubble(res.gradeResult.coach_reply || state.persona.encourageRetry);
      }
      renderPractice();
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckAnswer(e) {
    e.preventDefault();
    const s = state.session;
    const idx = state.currentQIdx;
    const q = s.questions[idx];
    const local = ensureLocalQ(idx, q.fields);
    if (local.done) return;

    const rawVals = q.fields.map((_, i) => $(`ans-${i}`).value.trim());
    local.values = rawVals;

    const parsed = rawVals.map((v, i) => parseMathNumber(v, { isPercent: fieldAcceptsPercent(q.fields[i]) }));
    const badIdx = parsed.findIndex((v) => !Number.isFinite(v));
    if (badIdx >= 0) {
      const fb = $('feedbackBox');
      fb.hidden = false;
      fb.className = 'feedback-box err';
      fb.textContent = `「${q.fields[badIdx].label}」请填数字、小数或分数（如 -2、0.5、36/5、7又1/5）。`;
      $(`ans-${badIdx}`).focus();
      return;
    }

    local.attemptsCount += 1;
    const wrongIdx = parsed.findIndex((v, i) => !isCloseNumber(v, q.fields[i].answer));
    if (wrongIdx >= 0) {
      const fb = $('feedbackBox');
      fb.hidden = false;
      fb.className = 'feedback-box err';
      fb.textContent = `再检查一下「${q.fields[wrongIdx].label}」这一空。需要线索可以点「给我小提示」。`;
      setBubble(state.persona.encourageRetry || '差一点点，别慌！再核对一下刚刚那一步。');
      $(`ans-${wrongIdx}`).select();
      saveState();
      return;
    }

    local.done = true;
    local.correct = true;
    await submitAttemptToServer(true, local);

    if (state.session.mastered) {
      setBubble(state.persona.celebrateMastery || '连续两题独立过关！太厉害了！');
    } else {
      setBubble(state.persona.encourageCorrect || '漂亮！这一步稳稳拿下了！');
    }
    renderPractice();
  }

  async function handleNextQuestion() {
    if (isBusy) return;
    const s = state.session;
    if (s.mastered) {
      switchView('summary');
      return;
    }

    const useLocalBusy = s.sourceEngine !== 'demo' && !s.demoId && state.engine !== 'demo';
    if (useLocalBusy) {
      setBusy(true, `${state.persona.heroName || '伙伴'}正在出新题…`, '正在换一组全新数字并独立验算答案，通常需要 5～15 秒。');
    }

    try {
      const res = await api('/api/next-question', {
        method: 'POST',
        body: JSON.stringify({ sessionId: s.id })
      });
      state.session = res.session;
      state.currentQIdx = res.questionIndex;
      workImages = [];
      setBubble(res.question.coach_prompt || '新题目来了，这次独立拿下！');
      renderPractice();
    } catch (e) {
      toast(e.message);
    } finally {
      if (useLocalBusy) setBusy(false);
    }
  }

  async function handleForceMoreQuestion() {
    if (isBusy || !state.session) return;
    const useLocalBusy = state.session.sourceEngine !== 'demo' && !state.session.demoId && state.engine !== 'demo';
    if (useLocalBusy) {
      setBusy(true, '正在准备加练题…', '换一组新数字再稳固一遍。');
    }
    try {
      const res = await api('/api/next-question', {
        method: 'POST',
        body: JSON.stringify({ sessionId: state.session.id, mode: 'transfer' })
      });
      state.session = res.session;
      state.currentQIdx = res.questionIndex;
      workImages = [];
      switchView('practice');
    } catch (e) {
      toast(e.message);
    } finally {
      if (useLocalBusy) setBusy(false);
    }
  }

  function renderSummary() {
    const s = state.session;
    if (!s) return switchView('capture');

    $('sumMeta').textContent = `${s.grade ? s.grade + ' · ' : ''}${s.topic}`;
    $('sumTitle').textContent = s.mastered
      ? '太棒啦！连续 2 题独立过关'
      : '本轮练习进度记录';
    $('sumBadge').textContent = s.mastered ? '已掌握（建议隔日复测）' : `独立连对 ${s.independentStreak || 0} / ${state.masteryTarget}`;
    $('sumBadge').className = 'mastery-badge' + (s.mastered ? ' done' : '');
    $('sumCause').textContent = `${s.errorTag} —— ${s.cause}`;
    $('sumTip').textContent = s.parentTip || '建议隔天独立完成一道未讲过的同类题再复测。';

    const trace = $('attemptTrace');
    trace.replaceChildren();
    const list = [...(s.attempts || [])].sort((a, b) => a.questionIndex - b.questionIndex);
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'inline-note';
      p.textContent = '还没有提交过作答。';
      trace.append(p);
    } else {
      for (const a of list) {
        const row = document.createElement('div');
        row.className = 'trace-row';
        const left = document.createElement('span');
        left.textContent = `第 ${a.questionIndex + 1} 题 · ${a.question.slice(0, 38)}${a.question.length > 38 ? '…' : ''}`;
        const right = document.createElement('span');
        if (a.independent) {
          right.className = 'badge-ok';
          right.textContent = '✓ 首次独立答对';
        } else if (a.viewedSolution) {
          right.className = 'badge-err';
          right.textContent = '已看讲解（需换题再验）';
        } else if (a.usedHint) {
          right.className = 'badge-warn';
          right.textContent = `提示后答对（${a.attemptsCount} 次）`;
        } else {
          right.className = 'badge-warn';
          right.textContent = `重试答对（${a.attemptsCount} 次）`;
        }
        row.append(left, right);
        trace.append(row);
      }
    }
  }

  async function loadRecords() {
    try {
      const snap = await api('/api/records');
      $('statTotal').textContent = String(snap.totalSessions || 0);
      $('statMastered').textContent = String(snap.masteredCount || 0);
      $('statRepeated').textContent = String((snap.repeatedTopics || []).length);

      const radar = $('radarList');
      radar.replaceChildren();
      if (!snap.summary || !snap.summary.length) {
        const p = document.createElement('p');
        p.className = 'inline-note';
        p.textContent = '还没有错题记录，先去拍一道错题吧。';
        radar.append(p);
      } else {
        for (const item of snap.summary) {
          const row = document.createElement('div');
          row.className = 'radar-row';
          const info = document.createElement('div');
          const title = document.createElement('strong');
          title.textContent = `${item.topic} · ${item.errorTag}`;
          const meta = document.createElement('div');
          meta.className = 'inline-note';
          meta.textContent = `出现 ${item.count} 次 · 独立答对 ${item.independentCorrect}/${item.totalAttempts} 题`;
          info.append(title, meta);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-ghost-sm';
          btn.textContent = item.mastered ? '已掌握 · 查看' : '继续练 →';
          btn.onclick = async () => {
            try {
              const res = await api(`/api/session/${encodeURIComponent(item.latestSessionId)}`);
              state.session = res.session;
              state.currentQIdx = Math.max(0, (res.session.questions || []).length - 1);
              state.qLocal = {};
              workImages = [];
              switchView(res.session.mastered ? 'summary' : 'practice');
            } catch (e) {
              toast(e.message);
            }
          };
          row.append(info, btn);
          radar.append(row);
        }
      }

      const slist = $('sessionList');
      slist.replaceChildren();
      for (const s of (snap.sessions || []).slice(0, 15)) {
        const row = document.createElement('div');
        row.className = 'session-row';
        const left = document.createElement('span');
        left.textContent = `${s.createdAt.slice(0, 10)} · ${s.topic}（${s.isRepeated ? '重复' : '首次'}）`;
        const right = document.createElement('span');
        right.className = 'inline-note';
        right.textContent = s.mastered ? '✓ 已掌握' : `连对 ${s.independentStreak}/${snap.masteryTarget || 2}`;
        row.append(left, right);
        slist.append(row);
      }
    } catch (e) {
      toast('读取档案失败：' + e.message);
    }
  }

  function showHintAction() {
    const q = state.session.questions[state.currentQIdx];
    const local = ensureLocalQ(state.currentQIdx, q.fields);
    local.usedHint = true;
    const hintBox = $('hintBox');
    hintBox.textContent = `${state.persona.hintLead || '小提示：'}${q.hint}`;
    hintBox.hidden = false;
    setBubble('没关系，先看这条线索，再自己算一遍！');
    saveState();
  }

  async function showSolutionAction() {
    const q = state.session.questions[state.currentQIdx];
    const local = ensureLocalQ(state.currentQIdx, q.fields);
    local.viewedSolution = true;
    local.done = true;
    local.correct = false;
    await submitAttemptToServer(false, local);
    setBubble('先看懂每一步是怎么算的，下一题换新数字你来独立拿下！');
    renderPractice();
  }

  function bindDropZone(zoneEl, inputEl, arr, maxCount, onDone) {
    zoneEl.onclick = () => inputEl.click();
    zoneEl.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inputEl.click();
      }
    };
    zoneEl.ondragover = (e) => { e.preventDefault(); zoneEl.classList.add('dragover'); };
    zoneEl.ondragleave = () => zoneEl.classList.remove('dragover');
    zoneEl.ondrop = (e) => {
      e.preventDefault();
      zoneEl.classList.remove('dragover');
      addFilesTo(arr, e.dataTransfer.files, maxCount, onDone);
    };
    inputEl.onchange = (e) => {
      addFilesTo(arr, e.target.files, maxCount, onDone);
      e.target.value = '';
    };
  }

  // 事件绑定
  $('engineBadge').onclick = () => refreshStatus(true);
  $('navCapture').onclick = () => switchView(state.session ? 'practice' : 'capture');
  $('navRecords').onclick = () => switchView('records');

  document.querySelectorAll('.step-item').forEach((btn) => {
    btn.onclick = () => {
      if (!btn.disabled) switchView(btn.dataset.step);
    };
  });

  bindDropZone($('dropZone'), $('imageInput'), pendingImages, 3, renderPreviews);
  bindDropZone($('workDropZone'), $('workImageInput'), workImages, 2, renderWorkPreviews);

  document.addEventListener('paste', (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgs = items.filter((it) => it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
    if (!imgs.length) return;
    if (state.view === 'capture') {
      addFilesTo(pendingImages, imgs, 3, renderPreviews);
      toast(`已粘贴 ${imgs.length} 张错卷截图`);
    } else if (state.view === 'practice') {
      const q = state.session?.questions?.[state.currentQIdx];
      if (!q) return;
      const local = ensureLocalQ(state.currentQIdx, q.fields);
      local.answerMode = 'photo';
      addFilesTo(workImages, imgs, 2, () => {
        applyAnswerModeUI(local);
        renderWorkPreviews();
      });
      toast(`已粘贴 ${imgs.length} 张解题过程截图`);
    }
  });

  $('btnDiagnose').onclick = () => startDiagnosis();
  $('btnRetryClarify').onclick = () => startDiagnosis({ clarifyText: $('clarifyInput').value.trim() });
  $('btnBackCapture').onclick = () => {
    state.session = null;
    state.qLocal = {};
    state.currentQIdx = 0;
    workImages = [];
    setBubble(state.persona.greetings);
    switchView('capture');
  };
  $('btnStartPractice').onclick = () => switchView('practice');

  $('tabPhotoWork').onclick = () => {
    const q = state.session?.questions?.[state.currentQIdx];
    if (!q) return;
    const local = ensureLocalQ(state.currentQIdx, q.fields);
    local.answerMode = 'photo';
    applyAnswerModeUI(local);
    saveState();
  };
  $('tabTypeAnswer').onclick = () => {
    const q = state.session?.questions?.[state.currentQIdx];
    if (!q) return;
    const local = ensureLocalQ(state.currentQIdx, q.fields);
    local.answerMode = 'type';
    applyAnswerModeUI(local);
    saveState();
  };

  $('btnGradeWork').onclick = handleGradeWork;
  $('practiceForm').onsubmit = handleCheckAnswer;
  $('btnShowHint').onclick = showHintAction;
  $('btnWorkHint').onclick = showHintAction;
  $('btnShowSolution').onclick = showSolutionAction;
  $('btnWorkSolution').onclick = showSolutionAction;

  $('btnNextQuestion').onclick = handleNextQuestion;
  $('btnViewSummary').onclick = () => switchView('summary');
  $('btnSumMore').onclick = () => {
    state.session = null;
    state.qLocal = {};
    state.currentQIdx = 0;
    workImages = [];
    setBubble(state.persona.greetings);
    switchView('capture');
  };
  $('btnSumKeepGoing').onclick = handleForceMoreQuestion;
  $('btnPrint').onclick = () => window.print();

  $('btnResetTheme').onclick = async () => {
    if (!confirm('要还原成出厂默认的零翼皮肤吗？不会删除你的错题记录。')) return;
    try {
      const info = await api('/api/theme/reset', { method: 'POST' });
      state.themeVersion = '';
      applyTheme(info);
      toast('已还原默认皮肤');
    } catch (e) {
      toast(e.message);
    }
  };

  $('btnClearRecords').onclick = async () => {
    if (!confirm('确认清空本机所有错题档案吗？清空后无法恢复。')) return;
    try {
      await api('/api/records', { method: 'DELETE' });
      state.session = null;
      state.qLocal = {};
      state.currentQIdx = 0;
      workImages = [];
      saveState();
      await loadRecords();
      toast('已清空本机错题记录');
    } catch (e) {
      toast(e.message);
    }
  };

  window.addEventListener('beforeunload', (e) => {
    if (isBusy) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // 初始化
  loadState();
  pollTheme();
  refreshStatus(false).then(() => {
    if (state.view === 'practice') renderPractice();
  });
  loadDemos();
  switchView(state.session ? state.view : 'capture');
  setInterval(pollTheme, 2000);
})();
