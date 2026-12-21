'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RECORDS_FILE = 'records.json';
const MASTERY_STREAK = 2;

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function emptyStore() {
  return { version: 1, updatedAt: new Date().toISOString(), sessions: [] };
}

function readStore(dataDir) {
  const file = path.join(dataDir, RECORDS_FILE);
  if (!fs.existsSync(file)) return emptyStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || !Array.isArray(parsed.sessions)) return emptyStore();
    return parsed;
  } catch {
    return emptyStore();
  }
}

function writeStore(dataDir, store) {
  ensureDir(dataDir);
  store.updatedAt = new Date().toISOString();
  const target = path.join(dataDir, RECORDS_FILE);
  const tmp = path.join(dataDir, `.records.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, target);
}

function normalizeKey(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, '');
}

function getHistorySummary(dataDir) {
  const store = readStore(dataDir);
  const map = new Map();
  for (const s of store.sessions) {
    if (s.status !== 'ok') continue;
    const key = `${normalizeKey(s.topic)}::${normalizeKey(s.errorTag)}`;
    if (!map.has(key)) {
      map.set(key, {
        topic: s.topic,
        grade: s.grade,
        errorTag: s.errorTag,
        count: 0,
        mastered: false,
        bestStreak: 0,
        latestSessionId: s.id,
        lastSeenAt: s.createdAt,
        totalAttempts: 0,
        independentCorrect: 0
      });
    }
    const item = map.get(key);
    item.count += 1;
    item.bestStreak = Math.max(item.bestStreak, s.independentStreak || 0);
    if (s.mastered) item.mastered = true;
    item.latestSessionId = s.id;
    item.lastSeenAt = s.createdAt;
    for (const a of s.attempts || []) {
      item.totalAttempts += 1;
      if (a.independent) item.independentCorrect += 1;
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
    if (b.count !== a.count) return b.count - a.count;
    return String(b.lastSeenAt).localeCompare(String(a.lastSeenAt));
  });
}

function recordDiagnosis(dataDir, diagResult, { demoId = null, sourceEngine = 'demo' } = {}) {
  const store = readStore(dataDir);
  const now = new Date().toISOString();

  // 双保险：若本地历史中已出现过同考点或同错因标签，即使模型未标记也自动归结为重复错因
  const topicKey = normalizeKey(diagResult.topic);
  const tagKey = normalizeKey(diagResult.error_tag);
  const priorMatches = store.sessions.filter(
    (s) => s.status === 'ok' && (
      (topicKey && normalizeKey(s.topic) === topicKey) ||
      (tagKey && normalizeKey(s.errorTag) === tagKey)
    )
  );

  let isRepeated = Boolean(diagResult.is_repeated);
  let repeatedSummary = String(diagResult.repeated_summary || '').trim();
  const repeatCount = priorMatches.length + 1;

  if (priorMatches.length > 0) {
    isRepeated = true;
    if (!repeatedSummary) {
      repeatedSummary = `本机档案已第 ${repeatCount} 次出现同类卡点（${diagResult.topic} · ${diagResult.error_tag}），这次建议把最先出错的那一步单独练透。`;
    } else if (!repeatedSummary.includes('次')) {
      repeatedSummary = `（本机第 ${repeatCount} 次记录同类错因）${repeatedSummary}`;
    }
  }

  const session = {
    id: 'S' + crypto.randomBytes(6).toString('hex'),
    createdAt: now,
    status: diagResult.status || 'ok',
    demoId: demoId || null,
    sourceEngine,
    grade: diagResult.grade || '',
    topic: diagResult.topic || '',
    errorTag: diagResult.error_tag || '',
    unitNote: diagResult.unit_note || '按原题同类训练',
    extractedProblems: Array.isArray(diagResult.extracted_problems) ? diagResult.extracted_problems : [],
    cause: diagResult.cause || '',
    isRepeated,
    repeatCount,
    repeatedSummary,
    coachOpening: diagResult.coach_opening || '',
    parentTip: diagResult.parent_tip || '',
    questions: diagResult.first_question ? [diagResult.first_question] : [],
    attempts: [],
    independentStreak: 0,
    mastered: false,
    needRetestAfter: null
  };

  store.sessions.push(session);
  writeStore(dataDir, store);
  return session;
}

function getSession(dataDir, sessionId) {
  const store = readStore(dataDir);
  return store.sessions.find((s) => s.id === sessionId) || null;
}

function appendQuestion(dataDir, sessionId, questionObj) {
  const store = readStore(dataDir);
  const s = store.sessions.find((x) => x.id === sessionId);
  if (!s) return null;
  s.questions.push(questionObj);
  writeStore(dataDir, store);
  return s;
}

function recordAttempt(dataDir, sessionId, payload) {
  const store = readStore(dataDir);
  const s = store.sessions.find((x) => x.id === sessionId);
  if (!s) return null;

  const usedHint = Boolean(payload.usedHint);
  const viewedSolution = Boolean(payload.viewedSolution);
  const correct = Boolean(payload.correct);
  const attemptsCount = Number.isFinite(Number(payload.attemptsCount))
    ? Math.max(1, Math.floor(Number(payload.attemptsCount)))
    : 1;
  const independent = correct && !usedHint && !viewedSolution && attemptsCount === 1;

  const entry = {
    questionIndex: Number.isInteger(payload.questionIndex) ? payload.questionIndex : 0,
    question: String(payload.question || '').slice(0, 500),
    attemptsCount,
    usedHint,
    viewedSolution,
    correct,
    independent,
    timestamp: new Date().toISOString()
  };

  // 若同一题已记录过最终结果则覆盖，避免重复点击虚增连续答对数
  const existingIdx = s.attempts.findIndex((a) => a.questionIndex === entry.questionIndex);
  if (existingIdx >= 0) {
    s.attempts[existingIdx] = entry;
  } else {
    s.attempts.push(entry);
  }

  // 根据按题序排列的作答历史重新计算当前连续独立答对数
  const ordered = [...s.attempts].sort((a, b) => a.questionIndex - b.questionIndex);
  let streak = 0;
  for (const a of ordered) {
    if (a.independent) streak += 1;
    else streak = 0;
  }
  s.independentStreak = streak;
  if (streak >= MASTERY_STREAK) {
    s.mastered = true;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    s.needRetestAfter = tomorrow.toISOString().slice(0, 10);
  }

  writeStore(dataDir, store);
  return {
    session: s,
    latestAttempt: entry,
    masteryTarget: MASTERY_STREAK
  };
}

function getRecordsSnapshot(dataDir) {
  const store = readStore(dataDir);
  const summary = getHistorySummary(dataDir);
  const sessions = [...store.sessions].reverse().map((s) => ({
    id: s.id,
    createdAt: s.createdAt,
    grade: s.grade,
    topic: s.topic,
    errorTag: s.errorTag,
    cause: s.cause,
    isRepeated: s.isRepeated,
    repeatCount: s.repeatCount || 1,
    repeatedSummary: s.repeatedSummary || '',
    independentStreak: s.independentStreak || 0,
    mastered: Boolean(s.mastered),
    attemptsCount: (s.attempts || []).length,
    needRetestAfter: s.needRetestAfter || null,
    demoId: s.demoId || null,
    sourceEngine: s.sourceEngine || 'demo'
  }));
  return {
    updatedAt: store.updatedAt,
    totalSessions: sessions.length,
    masteredCount: sessions.filter((s) => s.mastered).length,
    repeatedTopics: summary.filter((x) => x.count >= 2),
    summary,
    sessions,
    masteryTarget: MASTERY_STREAK
  };
}

function clearRecords(dataDir) {
  writeStore(dataDir, emptyStore());
  return { cleared: true };
}

module.exports = {
  MASTERY_STREAK,
  readStore,
  getHistorySummary,
  recordDiagnosis,
  getSession,
  appendQuestion,
  recordAttempt,
  getRecordsSnapshot,
  clearRecords
};
