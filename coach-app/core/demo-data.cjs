'use strict';

/**
 * 纯数学 4 年级内置离线示范包（五年级 / 六年级 / 初一 / 初三）
 * - 每组配备 4 道独立验算通过的递进题目；
 * - 每一题的 hint 与该题题面数字严格一一对应（修复旧版 coach.html 换题练提示串题的 Bug）。
 */

const DEMO_CASES = [
  {
    id: 'demo-5',
    grade: '五年级',
    topic: '小数乘法与积的变化规律',
    error_tag: '把因数乘几误写成积加几',
    unit_note: '五年级数学 · 小数乘法 · 积的变化规律（离线示范）',
    extracted_problems: [
      {
        question: '两个因数的积是 6.3。其中一个因数乘 2，另一个不变。新积是多少？',
        student_work: '6.3 + 2 = 8.3',
        earliest_mistake: '把「因数乘 2」直接当成了「积加 2」'
      },
      {
        question: '两个因数的积是 12.6。其中一个因数乘 4，另一个不变。新积是多少？',
        student_work: '12.6 + 4 = 16.6',
        earliest_mistake: '再次把「因数乘 4」写成了「积加 4」'
      }
    ],
    cause: '两道题都把「其中一个因数乘几」误当成「积增加几」。因数扩大到原来的几倍，积也应当扩大到原来的几倍，而不是做加法。',
    is_repeated: true,
    repeated_summary: '两次作答都在第一步混淆了倍数变化与加法增加：乘 2 写成了加 2，乘 4 又写成了加 4。',
    coach_opening: '我把两道题摆在一起啦：你每次都把「乘几」写成了「加几」。先用一道小步骤把感觉找回来！',
    parent_tip: '让孩子用「每份 6.3 元，买 1 份变买 4 份」口头说一遍，先判断该用乘法还是加法，再动笔算。',
    questions: [
      {
        question: '两个因数的积是 12.6。其中一个因数乘 4，另一个不变。新积是多少？',
        step_goal: '把「乘 4」正确翻译成积也乘 4',
        difficulty: 'scaffold',
        fields: [{ label: '新积', answer: 50.4, unit_hint: '直接填小数' }],
        hint: '原来是 1 份 12.6，现在一个因数乘 4，总量会变成原来的 4 倍，还是只多出 4？',
        solution: '另一个因数不变，一个因数乘 4，积也乘 4：12.6 × 4 = 50.4。',
        coach_prompt: '先修好这一步！把 12.6 变成它的 4 倍试试看。'
      },
      {
        question: '两个因数的积是 8.6。一个因数不变，另一个因数乘 6，新积是多少？',
        step_goal: '换数字独立应用积的变化规律',
        difficulty: 'standard',
        fields: [{ label: '新积', answer: 51.6, unit_hint: '直接填小数' }],
        hint: '这次一个因数乘 6，把 8.6 当作 1 份，现在一共有 6 份，应该用 8.6 乘几？',
        solution: '一个因数不变，另一个因数乘 6，积也乘 6：8.6 × 6 = 51.6。',
        coach_prompt: '数字换成 8.6 和 6 了，这一局自己稳稳算出来！'
      },
      {
        question: '两个因数的积是 7.2。其中一个因数乘 3，另一个不变。求新积。',
        step_goal: '独立完成变式并巩固倍数直觉',
        difficulty: 'transfer',
        fields: [{ label: '新积', answer: 21.6, unit_hint: '直接填小数' }],
        hint: '7.2 对应原来的积，一个因数变成原来的 3 倍，新积应该怎样计算？',
        solution: '7.2 × 3 = 21.6。一个因数不变时，另一个因数乘 3，积也乘 3。',
        coach_prompt: '验收题来了！不看提示自己拿下这 1 分吧。'
      },
      {
        question: '两个因数的积是 4.5。其中一个因数乘 5，另一个因数乘 2。新积是多少？',
        step_goal: '两个因数同时扩大时的迁移应用',
        difficulty: 'transfer',
        fields: [{ label: '新积', answer: 45, unit_hint: '直接填数字' }],
        hint: '一个因数乘 5、另一个因数乘 2，积先乘 5 再乘 2，相当于一共乘几？',
        solution: '积先乘 5 得 4.5 × 5 = 22.5，再乘 2 得 45；也可以直接 4.5 × (5 × 2) = 4.5 × 10 = 45。',
        coach_prompt: '加餐挑战！两个因数都在变，看看能不能一口算准。'
      }
    ]
  },
  {
    id: 'demo-6',
    grade: '六年级',
    topic: '已知一个数的几分之几求这个数',
    error_tag: '部分求整体误用乘法',
    unit_note: '六年级数学 · 分数应用题（离线示范）',
    extracted_problems: [
      {
        question: '红绳长 18 米，是整条绳子的 3/5。整条绳子有多长？',
        student_work: '18 × 3/5 = 10.8（米）',
        earliest_mistake: '用已知部分去乘分数，结果 10.8 米比 18 米还短'
      },
      {
        question: '已走 24 千米，占全程的 2/3。全程有多长？',
        student_work: '24 × 2/3 = 16（千米）',
        earliest_mistake: '再次用部分去乘 2/3，结果 16 千米比已走的 24 千米还短'
      }
    ],
    cause: '两次都把「已知部分求整体」做成了乘法。其实全长一定比其中一段更长，需要先求 1 份是多少，再乘总份数。',
    is_repeated: true,
    repeated_summary: '连续两题都直接拿已知部分乘分数，没有先用份数检查答案是该变长还是变短。',
    coach_opening: '发现啦！你算出的全长竟然比其中一段还短。我们先用画份数的小步骤拆开看！',
    parent_tip: '复习时让孩子先画一条线段圈出已知几份，先口头回答「整条比这段长还是短」，再决定乘还是除。',
    questions: [
      {
        question: '已走的 24 千米正好是 2 份，全程是 3 份。先求 1 份，再求全程。',
        step_goal: '先求 1 份，再求总份数',
        difficulty: 'scaffold',
        fields: [
          { label: '1 份长（千米）', answer: 12, unit_hint: '填数字' },
          { label: '全程长（千米）', answer: 36, unit_hint: '填数字' }
        ],
        hint: '把 24 千米平均分成 2 份，每份是多少千米？再用 1 份乘 3 得到全程。',
        solution: '1 份是 24 ÷ 2 = 12（千米），全程 3 份是 12 × 3 = 36（千米）。验算：36 × 2/3 = 24（千米）。',
        coach_prompt: '先不背公式，把 24 千米分成 2 份算出来！'
      },
      {
        question: '一本书读了 28 页，已读页数占全书的 4/7。全书一共有多少页？',
        step_goal: '脱离分步框，独立用分数求整体',
        difficulty: 'standard',
        fields: [{ label: '全书页数', answer: 49, unit_hint: '填整数' }],
        hint: '28 页对应 4 份，全书一共有 7 份。先算 1 份有几页，再算 7 份。',
        solution: '28 ÷ 4 = 7（页），全书有 7 × 7 = 49（页）。也可以列 28 ÷ 4/7 = 49（页）。',
        coach_prompt: '28 页只是 4 份哦，这次直接帮我算出整本书！'
      },
      {
        question: '一桶水用去一些后剩下 15 升，占原来水量的 3/8。桶里原来有多少升水？',
        step_goal: '独立验收已知部分求整体',
        difficulty: 'transfer',
        fields: [{ label: '原来水量（升）', answer: 40, unit_hint: '填整数' }],
        hint: '剩下的 15 升对应 3 份，原来一共是 8 份。先求出 1 份有多少升。',
        solution: '15 ÷ 3 = 5（升），5 × 8 = 40（升）。验算：40 × 3/8 = 15（升）。',
        coach_prompt: '这题自己独立通关，看看桶里原来装了多少升！'
      },
      {
        question: '一段公路修了 300 米，占总长的 5/9。这段公路总长多少米？',
        step_goal: '新情境独立巩固',
        difficulty: 'transfer',
        fields: [{ label: '总长（米）', answer: 540, unit_hint: '填整数' }],
        hint: '300 米是 5 份，总长是 9 份。先算 300 ÷ 5，再乘 9。',
        solution: '300 ÷ 5 = 60（米），60 × 9 = 540（米）。验算：540 × 5/9 = 300（米）。',
        coach_prompt: '再练一题公路总长，稳住先求 1 份的思路！'
      }
    ]
  },
  {
    id: 'demo-7',
    grade: '初一',
    topic: '一元一次方程去括号',
    error_tag: '去括号漏变第二项符号',
    unit_note: '初一数学 · 一元一次方程的解法（离线示范）',
    extracted_problems: [
      {
        question: '解方程 4 − 2(x − 5) = 0',
        student_work: '4 − 2x − 10 = 0',
        earliest_mistake: '括号外的 −2 乘第二项 −5 时，误写成了 −10'
      },
      {
        question: '解方程 2 − 3(x − 2) = −4',
        student_work: '2 − 3x − 6 = −4',
        earliest_mistake: '括号外的 −3 乘第二项 −2 时，误写成了 −6'
      }
    ],
    cause: '两道题去括号时第一项都乘对了，但第二项漏掉了负负得正：括号外的负系数要连同负号一起乘到括号里的每一项。',
    is_repeated: true,
    repeated_summary: '两次都只把负号乘进了括号第一项，第二项都保留了原来的负号。',
    coach_opening: '抓到同一个小漏洞啦！两道题的第一项都对，问题都藏在第二项的负号里。我们先专门拆开它。',
    parent_tip: '让孩子用笔把括号外的负系数圈出来，画两条箭头分别指到括号里的第一项和第二项，先读符号再写结果。',
    questions: [
      {
        question: '解方程 2 − 3(x − 2) = −4。先计算去括号时的第二项 −3 × (−2)，再求出 x。',
        step_goal: '专门核对负负得正并完成求解',
        difficulty: 'scaffold',
        fields: [
          { label: '−3 × (−2)', answer: 6, unit_hint: '正数直接填数字' },
          { label: 'x 的值', answer: 4, unit_hint: '填整数' }
        ],
        hint: '两个负数相乘是正数还是负数？去括号得到 2 − 3x + □ = −4，再把 x 解出来。',
        solution: '−3 × (−2) = +6，方程变为 2 − 3x + 6 = −4，即 8 − 3x = −4，−3x = −12，x = 4。代回验证：2 − 3(4 − 2) = −4。',
        coach_prompt: '先盯住第二项：负三乘负二得几？'
      },
      {
        question: '解方程 9 − 2(x − 3) = x。写出去括号后新增的常数项（带符号）和 x 的值。',
        step_goal: '换数字独立去括号并移项',
        difficulty: 'standard',
        fields: [
          { label: '新增的常数项', answer: 6, unit_hint: '带正负号，正数直接填' },
          { label: 'x 的值', answer: 5, unit_hint: '填整数' }
        ],
        hint: '看清楚 −2 和 −3 这两个相乘的数，它们各自带什么符号？算完再合并 9 和这个常数。',
        solution: '9 − 2x + 6 = x，15 = 3x，x = 5。代回原式：左边 9 − 2(5 − 3) = 5，右边也是 5。',
        coach_prompt: '换了新方程 9 − 2(x − 3) = x，先看准第二项符号！'
      },
      {
        question: '解方程 3 − 4(x − 2) = x + 1。填去括号后新增的常数项和 x 的值。',
        step_goal: '独立验收去括号负负得正',
        difficulty: 'transfer',
        fields: [
          { label: '新增的常数项', answer: 8, unit_hint: '正数直接填' },
          { label: 'x 的值', answer: 2, unit_hint: '填整数' }
        ],
        hint: '把 −4 连同负号一起乘进 −2，再合并左边常数项与右边的 1。',
        solution: '3 − 4x + 8 = x + 1，11 − 4x = x + 1，10 = 5x，x = 2。代回原式：左边 3 − 4(2 − 2) = 3，右边 2 + 1 = 3。',
        coach_prompt: '来个验收局，做完记得把 x 代回原式验算！'
      },
      {
        question: '解方程 5 − 2(x + 3) = 1。填去括号后新增的常数项（注意正负）和 x 的值。',
        step_goal: '反例变式：括号内是正号时防止误改',
        difficulty: 'transfer',
        fields: [
          { label: '新增的常数项', answer: -6, unit_hint: '负数请加负号' },
          { label: 'x 的值', answer: -1, unit_hint: '负数请加负号' }
        ],
        hint: '注意啦！这回括号里面是 +3 不是 −3，−2 × (+3) 是正还是负？',
        solution: '5 − 2x − 6 = 1，−1 − 2x = 1，−2x = 2，x = −1。代回原式：5 − 2(−1 + 3) = 5 − 4 = 1。',
        coach_prompt: '反套路测试！这次括号里是 +3，看你稳不稳！'
      }
    ]
  },
  {
    id: 'demo-9',
    grade: '初三',
    topic: '一元二次方程根与系数的关系',
    error_tag: '两根之和漏取负号',
    unit_note: '初三数学 · 根与系数的关系（离线示范）',
    extracted_problems: [
      {
        question: '两根 m、n 满足 x² − 7x + 6 = 0，求两根之和。',
        student_work: 'm + n = −7',
        earliest_mistake: '直接照抄了一次项系数 −7，忘记韦达定理是 −b/a'
      },
      {
        question: '方程 x(x − 4) − 5 = 0 的两根为 m、n，求点 P(m + n, mn) 所在象限。',
        student_work: 'm + n = −4，mn = −5，点 P 在第三象限',
        earliest_mistake: '先化为 x² − 4x − 5 = 0 后，m + n 漏取了相反数'
      }
    ],
    cause: '两次都把两根之和写成了 b/a 而不是 −b/a。对 ax² + bx + c = 0（a ≠ 0，Δ ≥ 0），两根之和等于 −b/a，两根之积等于 c/a。',
    is_repeated: true,
    repeated_summary: '连续两题都直接抄一次项系数作为两根之和，没有先给 b 取相反数再除以 a。',
    coach_opening: '抓到了！你每次都直接拿 b 当两根之和，忘给它取相反数了。先把一般式系数写全再下手！',
    parent_tip: '做题时强迫自己先写出 a = __, b = __, c = __ 三行，再代入 −b/a 和 c/a，顺便练习 a ≠ 1 的情况。',
    questions: [
      {
        question: '方程 x(x − 4) − 5 = 0 的两根为 m、n。求 m + n、mn 以及点 P(m + n, mn) 在第几象限。',
        step_goal: '纠正 −b/a 符号并判断象限',
        difficulty: 'scaffold',
        fields: [
          { label: '两根之和 m+n', answer: 4, unit_hint: '填整数' },
          { label: '两根之积 mn', answer: -5, unit_hint: '负数加负号' },
          { label: '第几象限', answer: 4, unit_hint: '填 1/2/3/4' }
        ],
        hint: '先展开成一般形式 x² − 4x − 5 = 0，这里 a = 1, b = −4, c = −5。两根之和是 −b/a，别忘了负负得正！',
        solution: '化为 x² − 4x − 5 = 0，a=1, b=−4, c=−5。m + n = −(−4)/1 = 4，mn = −5/1 = −5。P(4, −5) 在第四象限。',
        coach_prompt: '先把 x(x − 4) − 5 = 0 展开，再套 −b/a 拿下它！'
      },
      {
        question: '方程 x(x + 3) − 4 = 0 的两根为 m、n。求 m + n、mn 以及点 P(m + n, mn) 在第几象限。',
        step_goal: '换正一次项系数独立应用根与系数关系',
        difficulty: 'standard',
        fields: [
          { label: '两根之和 m+n', answer: -3, unit_hint: '负数加负号' },
          { label: '两根之积 mn', answer: -4, unit_hint: '负数加负号' },
          { label: '第几象限', answer: 3, unit_hint: '填 1/2/3/4' }
        ],
        hint: '展开后是 x² + 3x − 4 = 0，这里 b = +3。取相反数后 m + n 应该是正还是负？',
        solution: '化为 x² + 3x − 4 = 0，m + n = −3/1 = −3，mn = −4/1 = −4。P(−3, −4) 在第三象限。',
        coach_prompt: '这回 b 变成了 +3，看你能不能守住相反数！'
      },
      {
        question: '方程 2x² − 10x + 8 = 0 的两根为 m、n。求 m + n、mn 以及点 P(m + n, mn) 在第几象限。',
        step_goal: '检验 a ≠ 1 时是否记得同时除以 a',
        difficulty: 'transfer',
        fields: [
          { label: '两根之和 m+n', answer: 5, unit_hint: '填整数' },
          { label: '两根之积 mn', answer: 4, unit_hint: '填整数' },
          { label: '第几象限', answer: 1, unit_hint: '填 1/2/3/4' }
        ],
        hint: '注意这题二次项系数 a = 2 不是 1！算 m + n = −b/a 和 mn = c/a 都要除以 2。',
        solution: 'a = 2, b = −10, c = 8。m + n = −(−10)/2 = 5，mn = 8/2 = 4。P(5, 4) 在第一象限。',
        coach_prompt: '升级啦，这次 a = 2，别忘除以 a！'
      },
      {
        question: '方程 2x² + 6x − 20 = 0 的两根为 m、n。求 m + n 和 mn。',
        step_goal: '独立验收 a ≠ 1 且 b > 0 的情形',
        difficulty: 'transfer',
        fields: [
          { label: '两根之和 m+n', answer: -3, unit_hint: '负数加负号' },
          { label: '两根之积 mn', answer: -10, unit_hint: '负数加负号' }
        ],
        hint: '先列出 a = 2, b = 6, c = −20，再分别算 −b/a 和 c/a。',
        solution: 'm + n = −6/2 = −3，mn = −20/2 = −10。验证两根为 2 和 −5，和为 −3、积为 −10。',
        coach_prompt: '最后验收局，把 a、b、c 分别算清！'
      }
    ]
  }
];

function listDemos() {
  return DEMO_CASES.map((c) => ({
    id: c.id,
    grade: c.grade,
    topic: c.topic,
    error_tag: c.error_tag,
    preview: c.extracted_problems.map((p) => `${p.question}（作答：${p.student_work}）`).join('；')
  }));
}

function getDemoCase(id) {
  return DEMO_CASES.find((c) => c.id === id) || null;
}

function matchDemoByGrade(grade) {
  if (!grade) return DEMO_CASES[2];
  return DEMO_CASES.find((c) => c.grade === grade) || DEMO_CASES[2];
}

module.exports = {
  DEMO_CASES,
  listDemos,
  getDemoCase,
  matchDemoByGrade
};
