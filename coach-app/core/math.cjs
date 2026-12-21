'use strict';

/**
 * 数学数值解析与比对工具（兼容浏览器与 Node）
 * 支持：
 * - 整数 / 小数 / 正负号（含全角 NFKC、数学减号 − ﹣ – －）
 * - 真/假分数（例如 36/5、-3/4）
 * - 带分数（例如 7 1/5、7又1/5、-2 1/3、-2又1/3）
 * - 百分数（当 isPercent 为 true 时自动容错剥离末尾 %）
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MathCheck = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function parseMathNumber(raw, options = {}) {
    const isPercent = Boolean(options.isPercent);
    if (typeof raw !== 'string') return NaN;
    let s = raw.normalize('NFKC').trim();
    if (!s) return NaN;

    // 统一负号与正号字符
    s = s.replace(/[−﹣–—－]/g, '-').replace(/[＋]/g, '+');
    // 统一中文分数斜杠或空格
    s = s.replace(/／/g, '/').replace(/\s+/g, ' ');

    if (isPercent) {
      s = s.replace(/\s*%$/, '').trim();
    } else if (s.endsWith('%')) {
      return NaN;
    }

    // 带分数：例如 "7又1/5"、"-2又1/3"、"7 1/5"、"-2 1/3"
    const mixedMatch = s.match(/^([+-]?)(\d+)(?:又|\s+)(\d+)\s*\/\s*(\d+)$/);
    if (mixedMatch) {
      const sign = mixedMatch[1] === '-' ? -1 : 1;
      const whole = Number(mixedMatch[2]);
      const num = Number(mixedMatch[3]);
      const den = Number(mixedMatch[4]);
      if (!Number.isFinite(whole) || !Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
        return NaN;
      }
      return sign * (whole + num / den);
    }

    // 普通分数：例如 "36/5"、"-3/4"
    const fracMatch = s.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (fracMatch) {
      const num = Number(fracMatch[1]);
      const den = Number(fracMatch[2]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return NaN;
      return num / den;
    }

    // 整数或小数：例如 "5"、"-3.2"、".5"、"5."
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) {
      const val = Number(s);
      return Number.isFinite(val) ? val : NaN;
    }

    return NaN;
  }

  function isCloseNumber(actual, expected) {
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
    const scale = Math.max(1, Math.abs(actual), Math.abs(expected));
    return Math.abs(actual - expected) <= 1e-9 * scale;
  }

  function fieldAcceptsPercent(field) {
    if (!field) return false;
    const label = String(field.label || '');
    const unit = String(field.unit_hint || '');
    return label.includes('%') || label.includes('％') || label.includes('百分') || unit.includes('百分');
  }

  return {
    parseMathNumber,
    isCloseNumber,
    fieldAcceptsPercent
  };
});
