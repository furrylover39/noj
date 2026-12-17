/* 화학 저지 화면 로직: 라우팅, 저장소, 각 화면 */
{
  const J = window.Judge;
  const { esc } = J;
  const KEY = 'chem-oj:v1';
  const view = document.getElementById('view');

  /* ───────── 저장소 (localStorage, 실패 시 메모리) ───────── */

  const SAMPLES = [
    { title: '황산의 몰질량', difficulty: 1, type: 'numeric', tags: ['몰', '몰질량'],
      statement: '황산 \\ce{H2SO4}의 몰질량을 구하시오.\n\n원자량은 H = 1.008, S = 32.06, O = 15.999를 사용한다.',
      answers: ['98.072'], numeric: { relTol: 0.005, absTol: 0, sigFigs: null, unit: 'g/mol' } },
    { title: '물 18.0 g 속 분자 수', difficulty: 2, type: 'numeric', tags: ['몰', '유효숫자'],
      statement: '물 18.0 g에 들어 있는 \\ce{H2O} 분자의 개수를 유효숫자 3개로 구하시오.\n\nN_{A} = 6.022×10^{23} mol^{-1}, \\ce{H2O}의 몰질량은 18.02 g/mol이다.',
      answers: ['6.015×10^{23}'], numeric: { relTol: 0.01, absTol: 0, sigFigs: 3, unit: '개' } },
    { title: '0.10 M 아세트산의 pH', difficulty: 2, type: 'numeric', tags: ['산염기', '평형'],
      statement: '25 °C에서 0.10 M 아세트산 수용액의 pH를 구하시오. K_{a} = 1.8×10^{-5}이다.\n\n근사식을 쓰든 이차방정식을 풀든 ±0.02 안이면 정답이다.',
      answers: ['2.87'], numeric: { relTol: 0, absTol: 0.02, sigFigs: null, unit: '' } },
    { title: '황산 이온', difficulty: 1, type: 'formula', tags: ['이온', '화학식'],
      statement: '황산 이온의 화학식을 전하까지 포함하여 쓰시오.',
      answers: ['SO_{4}^{2-}'], formula: { mode: 'molecular' } },
    { title: '황산구리(II) 오수화물', difficulty: 1, type: 'formula', tags: ['수화물', '화학식'],
      statement: '푸른색 결정인 황산구리(II) 오수화물의 화학식을 쓰시오. 수화물 점(·)을 사용한다.',
      answers: ['CuSO_{4}·5H_{2}O'], formula: { mode: 'molecular' } },
    { title: '포도당의 실험식', difficulty: 1, type: 'formula', tags: ['실험식'],
      statement: '포도당 \\ce{C6H12O6}의 실험식을 쓰시오.',
      answers: ['CH_{2}O'], formula: { mode: 'molecular' } },
    { title: '아세트산의 시성식', difficulty: 1, type: 'formula', tags: ['유기', '시성식'],
      statement: '아세트산의 시성식을 쓰시오. 이 문제는 표기 그대로 비교하므로 \\ce{C2H4O2}는 오답이다.',
      answers: ['CH_{3}COOH'], formula: { mode: 'exact' } },
  ];

  /* 난이도: 단계별 고정 XP. 한 문제는 처음 맞혔을 때 한 번만 XP를 준다 */
  const DIFFS = [
    // 티어: 귀한 원소일수록 높은 단계. 기준은 예전과 같다(입문→구리 … 최상→오가네손)
    { k: 1, name: '구리', sym: 'Cu', xp: 10, c: 'd1', desc: '기본 개념' },
    { k: 2, name: '은', sym: 'Ag', xp: 20, c: 'd2', desc: '짧은 계산' },
    { k: 3, name: '금', sym: 'Au', xp: 40, c: 'd3', desc: '긴 풀이' },
    { k: 4, name: '백금', sym: 'Pt', xp: 70, c: 'd4', desc: '전공 서적 심화' },
    { k: 5, name: '로듐', sym: 'Rh', xp: 120, c: 'd5', desc: '전공 서적 도전' },
    { k: 6, name: '오가네손', sym: 'Og', xp: 200, c: 'd6', desc: 'IChO급 최상' },
  ];
  const diffOf = (p) => DIFFS[(p.difficulty || 2) - 1];
  const diffBadge = (p) => { const d = diffOf(p); return `<button type="button" class="diff ${d.c}" data-diff="${d.k}" title="${d.name}(${d.sym}) 티어 · ${d.desc} · ${d.xp} XP · 눌러서 ${d.name} 문제 모두 보기"><span class="sym">${d.sym}</span>${d.name}</button>`; };
  const diffLabel = (d) => `<span class="diff ${d.c}"><span class="sym">${d.sym}</span>${d.name}</span>`;
  const TX = window.NOJ_TAXO;
  const SETS = { main: '본 문제', practice: '연습' };

  /* 레벨 L에 필요한 누적 XP = 10·(L−1)². (Lv2 10, Lv3 40, Lv4 90, Lv5 160 …) */
  const xpNeed = (L) => 10 * (L - 1) ** 2;
  function myXp() {
    const base = db.problems.reduce((sum, p) => sum + (statsOf(p.id).solved ? diffOf(p).xp : 0), 0);
    return base + bookBonus(solvedPids()) + awardBonus(myAwardIds());
  }
  function levelInfo(xp) {
    let L = 1;
    while (xpNeed(L + 1) <= xp) L++;
    const lo = xpNeed(L), hi = xpNeed(L + 1);
    return { L, xp, lo, hi, frac: (xp - lo) / (hi - lo) };
  }
  function drawMe() {
    const el = document.getElementById('me');
    if (!el) return;
    const v = levelInfo(myXp());
    el.innerHTML = `<b>Lv ${v.L}</b><span class="xpbar" aria-hidden="true"><i style="width:${Math.round(v.frac * 100)}%"></i></span><span>${v.xp} XP</span>`;
    el.title = `다음 레벨까지 ${v.hi - v.xp} XP · 눌러서 마이페이지`;
    el.href = ON.on && !ON.user ? '#login' : '#user-me';
    const a = document.getElementById('auth');
    if (a) a.innerHTML = authHtml();
  }

  function seed() {
    const now = Date.now();
    return { version: 1, nextPid: 1000 + SAMPLES.length, nextSid: 1, submissions: [],
      problems: SAMPLES.map((p, i) => normalizeProblem({ ...p, id: 1000 + i, createdAt: now })) };
  }

  const KOR = '가나다라마바사아자차카타파하';
  const partLabel = (i) => '(' + (KOR[i] || i + 1) + ')';
  function normalizeProblem(p) {
    const type = ['formula', 'choice', 'text', 'reaction', 'structure', 'multi'].includes(p.type) ? p.type : 'numeric';
    const n = p.numeric || {};
    return {
      id: p.id, title: String(p.title || '제목 없음'), statement: String(p.statement || ''), type,
      tags: TX.normalizeTags(Array.isArray(p.tags) ? p.tags.map(String).filter(Boolean) : []),
      source: String(p.source || '').trim(),
      set: p.set === 'practice' ? 'practice' : 'main',
      solution: String(p.solution || ''),
      answers: (Array.isArray(p.answers) ? p.answers : [p.answer]).filter((a) => a != null && a !== '').map(String),
      numeric: { relTol: +n.relTol || 0, absTol: +n.absTol || 0, sigFigs: n.sigFigs ? Math.round(+n.sigFigs) : null, unit: String(n.unit || '') },
      text: { ignoreSpace: !(p.text && p.text.ignoreSpace === false), ignoreCase: !(p.text && p.text.ignoreCase === false) },
      choice: (() => {
        const count = Math.min(9, Math.max(2, Math.round(+(p.choice && p.choice.count)) || 5));
        const opts = Array.isArray(p.choice && p.choice.options) ? p.choice.options : [];
        return { count, options: Array.from({ length: count }, (_, i) => String(opts[i] || '')), multi: !!(p.choice && p.choice.multi) };
      })(),
      formula: { mode: (p.formula && J.FORMULA_MODES[p.formula.mode]) ? p.formula.mode : 'molecular' },
      reaction: { mode: (p.reaction && J.REACTION_MODES[p.reaction.mode]) ? p.reaction.mode : 'proportional' },
      structure: { stereo: !(p.structure && p.structure.stereo === false) },
      difficulty: DIFFS[(+p.difficulty || 2) - 1] ? +p.difficulty || 2 : 2,
      createdAt: p.createdAt || Date.now(),
      ...(type === 'multi' ? { parts: (Array.isArray(p.parts) ? p.parts : []).map(normalizePart) } : {}),
    };
  }
  /* 소문항 하나: 채점에 필요한 설정만 남긴다 (소문항 안에 소문항은 없음) */
  function normalizePart(q, i) {
    const n = normalizeProblem({ ...q, type: q && q.type === 'multi' ? 'numeric' : q && q.type });
    const label = String((q && q.label) || '').trim() || partLabel(i);
    return { label, type: n.type, answers: n.answers, numeric: n.numeric, text: n.text, choice: n.choice, formula: n.formula, reaction: n.reaction, structure: n.structure };
  }

  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.problems)) return d;
      }
    } catch (e) { storageOk = false; }
    return seed();
  }
  /* 온라인 모드: config.js(NOJ_CONFIG)와 supabase-js가 있으면 Supabase에서 문제를 받고, 채점은 서버 함수가 한다.
     없으면(지금의 아티팩트처럼) 이 브라우저에만 저장하는 로컬 모드. */
  const CFG = window.NOJ_CONFIG;
  const sb = CFG && CFG.supabaseUrl && window.supabase ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
  const ON = { on: !!sb, user: null, profile: null, admin: false, stats: new Map(), loaded: false };
  let db = ON.on ? { version: 1, nextPid: 1000, nextSid: 1, problems: [], submissions: [], packs: [] } : load();
  db.problems = db.problems.map(normalizeProblem); // 예전 데이터에 난이도(기본: 기초) 채우기
  /* 문제 팩: 아직 안 넣은 팩만 한 번 추가 */
  function importPacks() {
    db.packs = Array.isArray(db.packs) ? db.packs : [];
    for (const pack of window.NOJ_PACKS || []) {
      if (db.packs.includes(pack.id)) continue;
      pack.problems.forEach((p) => db.problems.push(normalizeProblem({ ...p, id: db.nextPid++, createdAt: Date.now() })));
      db.packs.push(pack.id);
      if (pack.rev) (db.packRev = db.packRev || {})[pack.id] = pack.rev;
    }
    syncPackText();
    rerate();
  }
  /* 팩 개정: 이미 넣은 팩의 rev가 바뀌면 같은 제목 문제의 본문·보기·단위·태그·출처·구분·해설을 새 글로 바꾼다.
     번호·정답·제출 기록·난이도는 그대로 둔다.
     r2부터: 잘게 나뉜 문항을 소문항 문제 하나로 묶은 경우(from), 원래 문항들을 새 문제로 옮긴다.
     원래 문항의 제출 기록은 새 문제의 기록(소문항 표시)으로 남기고, 원래 문항을 모두 맞혔다면 새 문제도 맞힌 것으로 한다. */
  function syncPackText() {
    db.packRev = db.packRev || {};
    for (const pack of window.NOJ_PACKS || []) {
      if (!pack.rev || db.packRev[pack.id] === pack.rev || !db.packs.includes(pack.id)) continue;
      for (const src of pack.problems) {
        if (Array.isArray(src.from) && !db.problems.some((q) => q.title === src.title)) {
          const olds = src.from.map((t) => db.problems.find((q) => q.title === t && q.type !== 'multi')).filter(Boolean);
          if (!olds.length) continue;
          const np = normalizeProblem({ ...src, id: db.nextPid++, createdAt: Math.min(...olds.map((q) => q.createdAt || Date.now())) });
          const at = db.problems.indexOf(olds[0]);
          const allSolved = olds.length === src.from.length && olds.every((q) => db.submissions.some((x) => x.pid === q.id && x.verdict === 'AC' && x.part == null));
          db.submissions.forEach((x) => {
            const k = olds.findIndex((q) => q.id === x.pid);
            if (k >= 0) { x.pid = np.id; x.part = src.from.indexOf(olds[k].title); }
          });
          if (allSolved) db.submissions.push({ id: db.nextSid++, pid: np.id, answer: np.parts.map(() => ''), verdict: 'AC', at: Date.now(), migrated: true });
          db.problems = db.problems.filter((q) => !olds.includes(q));
          db.problems.splice(Math.min(at, db.problems.length), 0, np);
          continue;
        }
        const q = db.problems.find((x) => x.title === src.title);
        if (!q) continue;
        q.statement = String(src.statement || '');
        if (src.choice && Array.isArray(src.choice.options) && q.type === 'choice') q.choice.options = src.choice.options.map(String);
        if (src.numeric && src.numeric.unit != null && q.type === 'numeric') q.numeric.unit = String(src.numeric.unit);
        if (src.tags) q.tags = TX.normalizeTags(src.tags);
        if (src.source != null) q.source = String(src.source);
        if (src.set) q.set = src.set === 'practice' ? 'practice' : 'main';
        if (src.solution && !q.solution) q.solution = String(src.solution);
      }
      db.packRev[pack.id] = pack.rev;
    }
  }
  /* 난이도 재조정(r1): 예제·팩 문제를 제목으로 찾아 새 난이도 기준(입문~중급)으로 한 번 맞춘다.
     직접 만든 문제는 제목이 겹치지 않는 한 건드리지 않는다. */
  const RERATE = 'r1';
  function rerate() {
    if (db.rerated === RERATE) return;
    const map = new Map();
    SAMPLES.forEach((p) => map.set(p.title, p.difficulty));
    (window.NOJ_PACKS || []).forEach((pack) => pack.problems.forEach((p) => map.set(p.title, p.difficulty)));
    db.problems.forEach((p) => { if (map.has(p.title)) p.difficulty = map.get(p.title); });
    db.rerated = RERATE;
  }
  if (!ON.on) importPacks();
  function save() {
    if (ON.on) return; // 온라인 모드: 서버가 원본
    try { localStorage.setItem(KEY, JSON.stringify(db)); storageOk = true; } catch (e) { storageOk = false; }
  }
  save();

  const getP = (id) => db.problems.find((p) => p.id === +id);
  const subsOf = (pid) => db.submissions.filter((s) => s.pid === pid && s.part == null);
  const legacyOf = (pid) => db.submissions.filter((s) => s.pid === pid && s.part != null);
  function statsOf(pid) {
    const s = subsOf(pid);
    const ac = s.filter((x) => x.verdict === 'AC').length;
    if (ON.on) { const g = ON.stats.get(pid) || { total: 0, ac: 0 }; return { total: g.total, ac: g.ac, solved: ac > 0, tried: s.length > 0, rate: g.total ? g.ac / g.total : null }; }
    return { total: s.length, ac, solved: ac > 0, tried: s.length > 0, rate: s.length ? ac / s.length : null };
  }

  /* ───────── 표시 도우미 ───────── */

  const VERDICT = { AC: '맞았습니다!!', WA: '틀렸습니다', SIGFIG: '유효숫자 오류', FORMAT: '형식 오류' };
  const TYPE = { numeric: '주관식', formula: '주관식', text: '주관식', reaction: '반응식', structure: '구조식', choice: '객관식', multi: '소문항' };
  const GRADING = { numeric: '수치 채점', formula: '화학식 채점', text: '단어·문장 채점', reaction: '반응식 채점', structure: '구조식 채점' };

  /* 본문 표기: 빈 줄 = 문단, ^{..} 위첨자, _{..} 아래첨자, **굵게**, \ce{H2SO4} 화학식 */
  /* ───────── 본문 표 ───────── */
  // | a | b |      ← 머리글
  // |---|---:|     ← 구분선(:로 정렬)
  // | 1 | 2 |
  function isTableBlock(b) {
    const ls = b.split('\n').filter((l) => l.trim());
    return ls.length >= 2 && ls.every((l) => /^\s*\|/.test(l)) && /-/.test(ls[1]) && /^\s*\|[\s:|-]*\|?\s*$/.test(ls[1]);
  }
  function tcells(line) { return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()); }
  function tableHtml(b) {
    const ls = b.split('\n').filter((l) => l.trim());
    const head = tcells(ls[0]);
    const al = tcells(ls[1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : ''));
    const cell = (c, i, tag) => `<${tag}${al[i] ? ` style="text-align:${al[i]}"` : ''}>${renderInline(c)}</${tag}>`;
    const rows = ls.slice(2).map((r) => `<tr>${tcells(r).map((c, i) => cell(c, i, 'td')).join('')}</tr>`).join('');
    const hasHead = head.some((c) => c !== '');
    return `<div class="scroll"><table class="stbl">${hasHead ? `<thead><tr>${head.map((c, i) => cell(c, i, 'th')).join('')}</tr></thead>` : ''}<tbody>${rows}</tbody></table></div>`;
  }

  /* ───────── 그래프 ─────────
     \graph{
       y: x^2-3          ← 함수(여러 줄 가능)
       x: -5..5          ← 가로 범위
       점: (0,1) (1,2.3) ← 데이터 점
       선: 있음          ← 점을 선으로 잇기
       x축: 시간 (s)
       y축: 농도 (M)
       제목: 1차 반응
     }                                                           */
  const PFN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    exp: Math.exp, ln: Math.log, log: (v) => Math.log10(v), log10: (v) => Math.log10(v), log2: Math.log2,
    sqrt: Math.sqrt, abs: Math.abs, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  };
  // 식 → 함수. 쓸 수 있는 것: + - * / ^ ( ) , 숫자, x, pi, e, 위 함수들. 그 밖의 글자는 식 전체를 버린다.
  function compileExpr(src) {
    const toks = String(src).match(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|\*\*|[-+*/^(),]/g);
    if (!toks) return null;
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3, 'u-': 4 };
    const rightAssoc = { '^': 1, 'u-': 1 };
    const out = [], ops = [];
    let prev = null;
    const isVal = (t) => t && !(t in prec) && t !== '(' && t !== ',' && !(t in PFN);
    for (let t of toks) {
      if (t === '**') t = '^';
      if (/^\d/.test(t)) { out.push(+t); prev = t; continue; }
      if (/^[A-Za-z_]/.test(t)) {
        if (t in PFN) { ops.push(t); prev = t; continue; }
        if (t === 'x' || t === 'X') { out.push('x'); prev = 'x'; continue; }
        if (t === 'pi' || t === 'PI' || t === 'π') { out.push(Math.PI); prev = 'pi'; continue; }
        if (t === 'e') { out.push(Math.E); prev = 'e'; continue; }
        return null;
      }
      if (t === '(') { ops.push(t); prev = t; continue; }
      if (t === ')') {
        while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop());
        if (!ops.length) return null;
        ops.pop();
        if (ops.length && ops[ops.length - 1] in PFN) out.push(ops.pop());
        prev = t; continue;
      }
      if (t === ',') { while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop()); prev = t; continue; }
      let op = t;
      if (op === '-' && !isVal(prev) && prev !== ')') op = 'u-';          // 앞에 값이 없으면 부호
      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top === '(' || !(top in prec)) break;
        if (prec[top] > prec[op] || (prec[top] === prec[op] && !rightAssoc[op])) out.push(ops.pop()); else break;
      }
      ops.push(op); prev = t;
    }
    while (ops.length) { const o = ops.pop(); if (o === '(') return null; out.push(o); }
    return (x) => {
      const st = [];
      for (const t of out) {
        if (typeof t === 'number') { st.push(t); continue; }
        if (t === 'x') { st.push(x); continue; }
        if (t in PFN) { const a = st.pop(); st.push(PFN[t](a)); continue; }
        if (t === 'u-') { st.push(-st.pop()); continue; }
        const b = st.pop(), a = st.pop();
        st.push(t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : t === '/' ? a / b : Math.pow(a, b));
      }
      const v = st.pop();
      return typeof v === 'number' && isFinite(v) ? v : null;
    };
  }
  const niceStep = (span) => {
    const raw = Math.pow(10, Math.floor(Math.log10(Math.abs(span) / 5 || 1)));
    const r = Math.abs(span) / 5 / raw;
    return raw * (r >= 5 ? 5 : r >= 2 ? 2 : 1);
  };
  const fmtTick = (v) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(0) : String(+v.toFixed(6)));
  function graphSvg(cfg) {
    const o = {};
    for (const line of cfg.split('\n')) {
      const m = line.match(/^\s*([^:]+?)\s*:\s*(.*)$/);
      if (!m) continue;
      const k = m[1].trim().toLowerCase(), v = m[2].trim();
      (o[k] = o[k] || []).push(v);
    }
    const first = (...ks) => { for (const k of ks) if (o[k] && o[k][0]) return o[k][0]; return ''; };
    const all = (...ks) => ks.flatMap((k) => o[k] || []);
    const dom = first('x', '범위', 'domain').match(/(-?[\d.eE+-]+)\s*\.\.\s*(-?[\d.eE+-]+)/);
    let x0 = dom ? +dom[1] : -10, x1 = dom ? +dom[2] : 10;
    if (!(isFinite(x0) && isFinite(x1)) || x0 === x1) { x0 = -10; x1 = 10; }
    const pts = all('점', '데이터', 'data', 'points').join(' ')
      .split(/\)\s*,?\s*/).map((s) => s.replace(/[()]/g, '').trim()).filter(Boolean)
      .map((s) => s.split(/[,\s]+/).map(Number)).filter((a) => a.length >= 2 && isFinite(a[0]) && isFinite(a[1]));
    const fns = all('y', 'f', '함수').map((s) => ({ src: s, f: compileExpr(s) })).filter((q) => q.f);
    const connect = /있|yes|true|선|line/i.test(first('선', '잇기', 'line') || (fns.length ? '' : '있음'));
    const title = first('제목', 'title'), xl = first('x축', 'xlabel', '가로축'), yl = first('y축', 'ylabel', '세로축');
    const W = 440, H = 290, L = yl ? 64 : 46, R = 16, T = title ? 30 : 14, B = xl ? 48 : 34;
    const series = fns.map((q) => {
      const n = 240, arr = [];
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = q.f(x); arr.push(y == null ? null : [x, y]); }
      return arr;
    });
    const ys = [...series.flat().filter(Boolean).map((p) => p[1]), ...pts.map((p) => p[1])];
    const xs = pts.map((p) => p[0]);
    if (xs.length && !dom) { x0 = Math.min(...xs); x1 = Math.max(...xs); const pad = (x1 - x0) * 0.08 || 1; x0 -= pad; x1 += pad; }
    if (!ys.length) return '<p class="err">그래프를 그릴 식이나 점이 없습니다.</p>';
    let y0 = o.ymin ? +o.ymin[0] : Math.min(...ys), y1 = o.ymax ? +o.ymax[0] : Math.max(...ys);
    if (!isFinite(y0) || !isFinite(y1)) return '<p class="err">그래프 범위를 읽지 못했습니다.</p>';
    if (y0 === y1) { y0 -= 1; y1 += 1; }
    if (!o.ymin && !o.ymax) { const pad = (y1 - y0) * 0.08; y0 -= pad; y1 += pad; }
    const px = (x) => L + (x - x0) / (x1 - x0) * (W - L - R);
    const py = (y) => H - B - (y - y0) / (y1 - y0) * (H - T - B);
    const sx = niceStep(x1 - x0), sy = niceStep(y1 - y0);
    let grid = '', ticks = '';
    for (let v = Math.ceil(x0 / sx) * sx; v <= x1 + 1e-9; v += sx) {
      grid += `<line x1="${px(v).toFixed(1)}" y1="${T}" x2="${px(v).toFixed(1)}" y2="${H - B}" class="gg"/>`;
      ticks += `<text x="${px(v).toFixed(1)}" y="${H - B + 15}" class="gt" text-anchor="middle">${esc(fmtTick(v))}</text>`;
    }
    for (let v = Math.ceil(y0 / sy) * sy; v <= y1 + 1e-9; v += sy) {
      grid += `<line x1="${L}" y1="${py(v).toFixed(1)}" x2="${W - R}" y2="${py(v).toFixed(1)}" class="gg"/>`;
      ticks += `<text x="${L - 6}" y="${(py(v) + 4).toFixed(1)}" class="gt" text-anchor="end">${esc(fmtTick(v))}</text>`;
    }
    const COL = ['g1', 'g2', 'g3', 'g4'];
    const paths = series.map((arr, i) => {
      let d = '', pen = false;
      for (const p of arr) {
        if (!p || p[1] < y0 - (y1 - y0) || p[1] > y1 + (y1 - y0)) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1) + ' ';
        pen = true;
      }
      return d ? `<path d="${d}" class="gl ${COL[i % 4]}"/>` : '';
    }).join('');
    const dots = pts.map((p) => `<circle cx="${px(p[0]).toFixed(1)}" cy="${py(p[1]).toFixed(1)}" r="3.2" class="gp"/>`).join('');
    const line = connect && pts.length > 1
      ? `<path d="${pts.slice().sort((a, b) => a[0] - b[0]).map((p, i) => (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1)).join(' ')}" class="gl gp2"/>` : '';
    return `<div class="graphw"><svg viewBox="0 0 ${W} ${H}" class="graph" role="img" aria-label="${esc(title || '그래프')}">
      ${title ? `<text x="${W / 2}" y="19" class="gtt" text-anchor="middle">${esc(title)}</text>` : ''}
      ${grid}
      <line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" class="ga"/><line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="ga"/>
      ${ticks}${paths}${line}${dots}
      ${xl ? `<text x="${(L + W - R) / 2}" y="${H - 6}" class="gt" text-anchor="middle">${esc(xl)}</text>` : ''}
      ${yl ? `<text x="16" y="${(T + H - B) / 2}" class="gt" text-anchor="middle" transform="rotate(-90 16 ${(T + H - B) / 2})">${esc(yl)}</text>` : ''}
    </svg></div>`;
  }

  /* 한 덩어리 안의 표기: $…$ LaTeX · ![](그림) · \smiles{} · \ce{} · ^{} _{} · **굵게** */
  function renderInline(para) {
    const chunks = [];
    let html = String(para).replace(/\\\$/g, '\u0001').replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (m, blk, inl) => { chunks.push(texHtml(blk != null ? blk : inl, blk != null)); return '\u0000' + (chunks.length - 1) + '\u0000'; });
    html = html.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => {
      if (!/^(https?:\/\/|data:image\/|[\w\-./]+$)/.test(src)) return m;
      // 저장소 안 스캔 그림은 어두운 화면에서 색을 뒤집지만, 올린 사진은 그대로 둔다
      chunks.push(`<img class="simg${/^(https?:|data:)/.test(src) ? ' pimg' : ''}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`);
      return '\u0000' + (chunks.length - 1) + '\u0000';
    });
    html = html.replace(/\\smiles\{([^{}]+)\}/g, (m, sm) => { chunks.push(molSvg(sm, 240, 170, 'smol')); return '\u0000' + (chunks.length - 1) + '\u0000'; });
    html = html.replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (m, f) => { chunks.push(J.toHtml(f, true)); return '\u0000' + (chunks.length - 1) + '\u0000'; });
    return esc(html)
      .replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>')
      .replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>')
      .replace(/\u0000(\d+)\u0000/g, (m, k) => chunks[+k]).replace(/\u0001/g, '$');
  }

  /* 본문 → HTML. 빈 줄로 문단을 나누고, 표와 \graph{…} 덩어리는 따로 그린다 */
  function renderStatement(src) {
    return String(src).split(/\n\s*\n/).map((para) => {
      const b = para.trim();
      if (!b) return '';
      const g = b.match(/^\\graph\s*\{([\s\S]*)\}$/);
      if (g) return graphSvg(g[1]);
      if (isTableBlock(b)) return tableHtml(b);
      return '<p>' + renderInline(para) + '</p>';
    }).join('');
  }

  /* LaTeX → HTML (KaTeX). 불러오지 못했거나 오류면 원문 그대로 */
  function texHtml(src, display) {
    if (!window.katex) return '<code>' + esc(src) + '</code>';
    try { return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: 'ignore', output: 'html' }); }
    catch (e) { return '<code>' + esc(src) + '</code>'; }
  }

  /* SMILES → SVG 그림 (OpenChemLib). 실패하면 SMILES 글자 그대로 */
  let svgN = 0;
  function molSvg(smiles, w, h, cls) {
    try {
      if (!window.OCL) throw new Error('no OCL');
      const m = /M\s+END/.test(smiles) ? OCL.Molecule.fromMolfile(smiles) : OCL.Molecule.fromSmiles(String(smiles).trim());
      if (!m.getAllAtoms()) return '–';
      const svg = m.toSVG(w, h, 'm' + (++svgN), { autoCrop: true, autoCropMargin: 6, suppressChiralText: true });
      return `<span class="${cls || 'mol'}" title="${esc(m.toIsomericSmiles())}">${svg}</span>`;
    } catch (e) { return '<code>' + esc(smiles) + '</code>'; }
  }

  /* OpenChemLib 그리기 편집기. getValue()는 SMILES(빈 그림이면 '') */
  function structEditor(el, smiles) {
    if (!window.OCL) { el.innerHTML = '<p class="err">구조 편집기(OpenChemLib)를 불러오지 못했습니다. SMILES를 직접 입력하세요.</p><input type="text" class="tin" aria-label="SMILES">'; const t = el.querySelector('input'); t.value = smiles || ''; return { getValue: () => t.value.trim(), setValue: (v) => { t.value = v; }, focus: () => t.focus(), clear: () => { t.value = ''; } }; }
    el.classList.add('oclwrap');
    const ed = new OCL.CanvasEditor(el, { initialMode: 'molecule' });
    const api = {
      ed,
      getValue() { const m = ed.getMolecule(); return m.getAllAtoms() ? m.toIsomericSmiles() : ''; },
      setValue(v) { try { ed.setMolecule(v ? OCL.Molecule.fromSmiles(v) : new OCL.Molecule(0, 0)); } catch (e) { ed.clearAll(); } },
      clear() { ed.clearAll(); },
      focus() {},
    };
    if (smiles) api.setValue(smiles);
    return api;
  }

  const ansHtml = (p, a) => (p && p.type === 'multi' ? (Array.isArray(a) ? a : [a]).map((x, i) => `<span class="pa"><span class="pl">${esc((p.parts[i] || {}).label || partLabel(i))}</span> ${x ? ansHtml(p.parts[i], x) : '–'}</span>`).join(' ')
    : p && p.type === 'choice' ? String(a).split(',').map((x) => J.CIRCLED[+x - 1] || esc(x)).join('') : p && p.type === 'text' ? esc(a)
    : p && p.type === 'structure' ? molSvg(a, 120, 70, 'mol sm') : J.toHtml(a, p && (p.type === 'formula' || p.type === 'reaction')));
  const subHtml = (p, x) => (x.part != null && p && p.type === 'multi' && p.parts[x.part]
    ? `<span class="pa"><span class="pl">${esc(p.parts[x.part].label)} · 묶기 전 기록</span> ${ansHtml(p.parts[x.part], x.answer)}</span>`
    : x.migrated ? '<span class="sub">묶기 전 문항을 모두 맞힘</span>' : ansHtml(p, x.answer));
  const pct = (x) => (x == null ? '–' : (Math.round(x * 1000) / 10) + '%');
  const fmtNum = (x) => String(+(+x).toPrecision(6));
  function fmtTime(t) {
    const d = new Date(t);
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
  }

  function xpHtml(before) {
    const after = levelInfo(myXp());
    return `<div class="xpgain">+${after.xp - before.xp} XP${after.L > before.L ? ` · 레벨 업! Lv ${before.L} → Lv ${after.L}` : ''}</div>`;
  }

  function metaHtml(p) {
    const s = statsOf(p.id);
    const tags = p.tags.map((t) => tagBtn(t)).join('') || '–';
    return `<table class="info"><thead><tr><th>난이도</th><th>유형</th><th>제출</th><th>정답</th><th>정답 비율</th><th class="hide-s">태그</th></tr></thead>
      <tbody><tr><td>${diffBadge(p)} ${diffOf(p).xp} XP</td><td>${TYPE[p.type]}</td><td>${s.total}</td><td>${s.ac}</td><td>${pct(s.rate)}</td><td class="hide-s">${tags}</td></tr></tbody></table>`;
  }

  function criteriaHtml(p) {
    if (p.type === 'multi') {
      return `<p><b>소문항 ${p.parts.length}개</b>. 답안 칸마다 따로 채점하고, <b>모든 칸이 맞아야</b> 정답이다. 틀리면 몇 칸이 맞았는지 알려 준다.</p>` +
        p.parts.map((q) => `<div class="pcrit"><div class="pcl">${esc(q.label)} · ${TYPE[q.type]}</div>${criteriaHtml(q)}</div>`).join('');
    }
    if (p.type === 'text') {
      const rules = ['앞뒤 공백과 끝 문장부호(. ! ?)는 무시', p.text.ignoreSpace ? '띄어쓰기 무시' : '띄어쓰기는 한 칸으로 맞춰 비교', p.text.ignoreCase ? '영문 대소문자 무시' : '영문 대소문자 구별'];
      return `<p><b>주관식 · 단어·문장 채점</b>. 정답으로 등록된 표현 ${p.answers.length}개 중 하나와 같으면 정답이다.</p><p>${rules.join(' · ')}.</p>`;
    }
    if (p.type === 'reaction') {
      return `<p><b>주관식 · 반응식 채점</b>. 비교 기준: ${esc(J.REACTION_MODES[p.reaction.mode])}</p>
        <p>화학종의 순서, 상태 표시 (s)·(l)·(g)·(aq), 화살표 모양(→, ⇌)은 구별하지 않는다. 반응물과 생성물 쪽은 구별한다. 화학종은 원소 조성과 전하로 비교한다.</p>
        <p>입력 예: <code>2H2 + O2 → 2H2O</code>, <code>Cu²⁺ + 2e⁻ → Cu</code>. 분수 계수는 <code>1/2</code>로 쓴다.</p>`;
    }
    if (p.type === 'structure') {
      return `<p><b>주관식 · 구조식 채점</b>. 아래 편집기에 구조를 그려 제출한다. 그린 모양·방향·원자 배치와 무관하게, 같은 분자(정규화한 구조)이면 정답이다.</p>
        <p>수소는 생략해도 된다(암시적 수소). 형식 전하·동위원소는 비교한다. ${p.structure.stereo ? '입체 정보(쐐기 결합, cis/trans)도 비교한다.' : '입체 정보(쐐기, cis/trans)는 무시한다.'}</p>
        <p><b>그리는 법</b>: 결합 도구로 빈 곳이나 원자에서 끌면 결합이 생긴다. 이미 있는 결합을 다시 누르면 이중·삼중 결합이 된다. 왼쪽 원소 버튼(C, N, O …)을 고른 뒤 원자를 누르면 원소가 바뀐다. +/− 버튼은 형식 전하, 고리 버튼은 고리를 그린다. 되돌리기는 화살표 아이콘.</p>`;
    }
    if (p.type === 'choice') return p.choice.multi
      ? `<p><b>객관식 · 모두 고르기</b>: 보기 ${p.choice.count}개 중 옳은 것을 <b>모두</b> 고른다. 고른 번호의 묶음이 정답과 정확히 같아야 정답이다(하나라도 빠지거나 더하면 오답). 버튼을 눌러 켜고 끈다.</p>`
      : `<p><b>객관식</b>: 보기 ${p.choice.count}개 중 정답 번호 하나를 고른다. 버튼을 누르거나 숫자 키 1~${p.choice.count}를 쓴다.</p>`;
    if (p.type === 'formula') {
      return `<p><b>주관식 · 화학식 채점</b>. 비교 기준: ${esc(J.FORMULA_MODES[p.formula.mode])}</p>
        <p>원소 순서·아래첨자 입력 방식(H<sub>2</sub>, H2, H₂)·수화물 점 기호는 구별하지 않는다. 전하는 항상 비교한다.</p>`;
    }
    const n = p.numeric;
    const parts = [];
    if (n.relTol) parts.push(`${fmtNum(n.relTol * 100)}% × |정답|`);
    if (n.absTol) parts.push(fmtNum(n.absTol));
    const rule = parts.length ? `|입력 − 정답| ≤ ${parts.length > 1 ? 'max(' + parts.join(', ') + ')' : parts[0]}` : '정답과 정확히 같은 값';
    return `<p><b>주관식 · 수치 채점</b></p><p><b>허용 범위</b>: <code>${rule}</code></p>
      ${n.sigFigs ? `<p><b>유효숫자</b>: ${n.sigFigs}개로 입력해야 한다. 값이 맞아도 개수가 다르면 ‘유효숫자 오류’.</p>` : ''}
      <p>6.02×10<sup>23</sup>, 6.02E23 모두 같은 값으로 읽는다. 사칙연산식도 입력할 수 있다.</p>`;
  }

  /* 편집기 아래에 "이렇게 읽었다"를 보여 준다 */
  function interpret(type, val) {
    if (!val || type === 'choice' || type === 'text') return '';
    try {
      if (type === 'structure') return '';
      if (type === 'reaction') {
        const r = J.parseReaction(val);
        const side = (sd) => sd.map((t) => (t.coef[0] === 1 && t.coef[1] === 1 ? '' : t.coef[1] === 1 ? t.coef[0] : t.coef[0] + '/' + t.coef[1]) + J.toHtml(t.exact, true)).join(' + ');
        const bad = J.reactionImbalance(r);
        return `해석: ${side(r.sides[0])} ${r.arrow === '->' || r.arrow === '→' || r.arrow === '⟶' ? '→' : '⇌'} ${side(r.sides[1])} <span class="hide-s">${bad.length ? '(<span class="err">' + esc(bad.map((k) => (k === 'charge' ? '전하' : k)).join(', ')) + ' 불균형</span>)' : '(원자·전하 균형 맞음)'}</span>`;
      }
      if (type === 'formula') {
        const f = J.parseFormula(val);
        const comp = [...f.counts].map(([k, n]) => `${k} ${n}`).join(', ');
        return `해석: ${J.toHtml(f.exact, true)} <span class="hide-s">(${esc(comp)}${f.charge ? ', 전하 ' + (f.charge > 0 ? '+' : '−') + Math.abs(f.charge) : ''})</span>`;
      }
      const r = J.parseNumber(val);
      return `해석: ${J.numberHtml(r.value)}${r.sig ? ` <span class="hide-s">(유효숫자 ${r.sig.min === r.sig.max ? r.sig.min : r.sig.min + '~' + r.sig.max}개)</span>` : ''}`;
    } catch (e) {
      return `<span class="err">${esc(e.message)}</span>`;
    }
  }

  /* ───────── 화면: 문제 목록 ───────── */

  /* 목록 필터 상태. 같은 분류 안에서는 하나라도 맞으면(OR), 분류끼리는 모두 맞아야(AND) 보인다 */
  const F = { q: '', diffs: new Set(), kinds: new Set(), tags: new Set(), status: '', set: '' };
  const KINDS = { subj: '주관식', reaction: '반응식', structure: '구조식', choice: '객관식', multi: '소문항' };
  const STATUS = { solved: '해결', tried: '시도했지만 못 푼', fresh: '안 푼' };
  const kindOf = (p) => (['choice', 'reaction', 'structure', 'multi'].includes(p.type) ? p.type : 'subj');
  function matches(p, except) {
    const q = F.q.trim().toLowerCase();
    if (q && !(String(p.id) === q || String(p.id).startsWith(q) || p.title.toLowerCase().includes(q) || p.source.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q)))) return false;
    if (except !== 'set' && F.set && p.set !== F.set) return false;
    if (except !== 'diffs' && F.diffs.size && !F.diffs.has(p.difficulty)) return false;
    if (except !== 'kinds' && F.kinds.size && !F.kinds.has(kindOf(p))) return false;
    if (except !== 'tags' && F.tags.size && !p.tags.some((t) => F.tags.has(t))) return false;
    if (F.status) {
      const s = statsOf(p.id);
      const st = s.solved ? 'solved' : s.total ? 'tried' : 'fresh';
      if (st !== F.status) return false;
    }
    return true;
  }
  /* 태그·난이도를 눌렀을 때: 그 조건 하나만 남기고 목록으로 */
  function showOnly(kind, val) {
    F.q = ''; F.diffs.clear(); F.kinds.clear(); F.tags.clear(); F.status = ''; F.set = ''; F.page = 0;
    if (kind === 'tag') F.tags.add(val); else F.diffs.add(+val);
    if (location.hash === '#problems') route(); else location.hash = 'problems';
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tag],[data-diff]');
    if (!t || t.closest('#filters')) return;
    e.preventDefault();
    if (t.dataset.tag) showOnly('tag', t.dataset.tag); else showOnly('diff', t.dataset.diff);
  });
  const tagBtn = (t, extra = '') => `<button type="button" class="tag ${extra}" data-tag="${esc(t)}" title="‘${esc(t)}’ 태그 문제 모두 보기">${esc(t)}</button>`;

  function viewList() {
    const solved = db.problems.filter((p) => statsOf(p.id).solved).length;
    const v = levelInfo(myXp());
    view.innerHTML = `
      <h1>문제</h1>
      <p class="sub">전체 ${db.problems.length}문제 · 해결 ${solved}문제 · 제출 ${db.submissions.length}회</p>
      <div class="lvcard">
        <div class="lvnum">Lv ${v.L}</div>
        <div class="lvbody"><div class="row" style="justify-content:space-between"><b>${v.xp} XP</b><span class="sub" style="margin:0">다음 레벨까지 ${v.hi - v.xp} XP</span></div>
          <div class="xpbar big"><i style="width:${Math.round(v.frac * 100)}%"></i></div>
          <div class="dlegend">${DIFFS.map((d) => `<span>${diffLabel(d)} <span class="sub" style="margin:0">${d.desc} · ${d.xp} XP</span></span>`).join('')}</div></div>
      </div>
      ${storageOk ? '' : '<p class="warn">이 브라우저에서는 저장소를 쓸 수 없어, 새로 고치면 내용이 사라집니다. <a href="#data">데이터</a>에서 내보내기 하세요.</p>'}
      <div class="tools">
        <input type="search" id="q" placeholder="문제 번호, 제목, 출처, 태그로 검색" value="${esc(F.q)}" aria-label="문제 검색" style="flex:1 1 240px">
        <a class="btn pri adm" href="#new">문제 만들기</a>
      </div>
      <div id="filters" class="filters"></div>
      <div id="tbl"></div>`;
    const chip = (group, val, label, on, n, cls = '') =>
      `<button type="button" class="chip ${cls} ${on ? 'on' : ''}" aria-pressed="${on}" data-g="${group}" data-v="${esc(val)}">${label}${n != null ? ` <span class="cnt">${n}</span>` : ''}</button>`;
    const draw = () => {
      // 칩 옆 숫자: 다른 조건은 그대로 두고 그 칩을 골랐을 때 보일 문제 수
      const count = (group, test) => db.problems.filter((p) => matches(p, group) && test(p)).length;
      const any = F.q || F.diffs.size || F.kinds.size || F.tags.size || F.status || F.set;
      const tagChips = Object.entries(TX.TAXO).map(([m, subs]) => `<div class="tgroup">${chip('tags', m, esc(m), F.tags.has(m), count('tags', (p) => p.tags.includes(m)), 'major')}${subs.map((t) => { const n = count('tags', (p) => p.tags.includes(t)); return n || F.tags.has(t) ? chip('tags', t, esc(t), F.tags.has(t), n) : ''; }).join('')}</div>`).join('');
      document.getElementById('filters').innerHTML = `
        <div class="frow"><span class="flbl">난이도</span><div class="chips">${DIFFS.map((d) => chip('diffs', d.k, `<span class="dot ${d.c}"></span>${d.name}`, F.diffs.has(d.k), count('diffs', (p) => p.difficulty === d.k))).join('')}</div></div>
        <div class="frow"><span class="flbl">유형</span><div class="chips">${Object.entries(KINDS).map(([k, n]) => chip('kinds', k, n, F.kinds.has(k), count('kinds', (p) => kindOf(p) === k))).join('')}
          <span class="fsep"></span>${Object.entries(STATUS).map(([k, n]) => chip('status', k, n, F.status === k)).join('')}</div></div>
        <div class="frow"><span class="flbl">구분</span><div class="chips">${Object.entries(SETS).map(([k, n]) => chip('set', k, n, F.set === k, count('set', (p) => p.set === k))).join('')}</div></div>
        <div class="frow"><span class="flbl">분야</span><div class="chips tchips">${tagChips}</div></div>`;
      const rows = db.problems.filter((p) => matches(p));
      // 쪽 나누기: 한 쪽에 100문제
      const PG = 100, pages = Math.max(1, Math.ceil(rows.length / PG));
      F.page = Math.min(Math.max(0, F.page || 0), pages - 1);
      const shown = rows.slice(F.page * PG, (F.page + 1) * PG);
      const pager = pages > 1 ? `<nav class="pager" aria-label="쪽">${Array.from({ length: pages }, (_, i) =>
        `<button type="button" class="pg ${i === F.page ? 'on' : ''}" data-pg="${i}" aria-current="${i === F.page ? 'page' : 'false'}">${i + 1}</button>`).join('')}</nav>` : '';
      document.getElementById('tbl').innerHTML = `
        <p class="sub fsum">${any ? `조건에 맞는 문제 <b>${rows.length}</b>개 · <button type="button" class="linkbtn" id="clr">조건 모두 해제</button>` : `문제 ${rows.length}개`}</p>` + (rows.length ? `
        <table><thead><tr><th class="n">번호</th><th>난이도</th><th>제목</th><th class="hide-s">유형</th><th class="n hide-s">제출</th><th class="n hide-s">정답</th><th class="n">정답 비율</th></tr></thead><tbody>
        ${shown.map((p) => { const s = statsOf(p.id); return `
          <tr class="${s.solved ? 'solved' : s.total ? 'tried' : ''}">
            <td class="n"><a href="#p-${p.id}">${p.id}</a></td>
            <td>${diffBadge(p)}</td>
            <td>${p.set === 'main' ? '<span class="setb main" title="본 문제">본</span> ' : ''}<a href="#p-${p.id}">${esc(p.title)}</a>${s.solved ? ' <span class="badge AC">해결</span>' : ''} <span class="hide-s">${p.tags.map((t) => tagBtn(t, F.tags.has(t) ? 'on' : '')).join('')}</span></td>
            <td class="hide-s">${TYPE[p.type]}</td><td class="n hide-s">${s.total}</td><td class="n hide-s">${s.ac}</td><td class="n">${pct(s.rate)}</td></tr>`; }).join('')}
        </tbody></table>${pager}` : '<p class="sub">조건에 맞는 문제가 없습니다.</p>');
      document.querySelectorAll('#tbl .pg').forEach((b) => { b.onclick = () => { F.page = +b.dataset.pg; draw(); document.getElementById('tbl').scrollIntoView({ block: 'start' }); }; });
      const clr = document.getElementById('clr');
      if (clr) clr.onclick = () => { F.q = ''; F.diffs.clear(); F.kinds.clear(); F.tags.clear(); F.status = ''; F.set = ''; F.page = 0; document.getElementById('q').value = ''; draw(); };
    };
    draw();
    document.getElementById('q').addEventListener('input', (e) => { F.q = e.target.value; F.page = 0; draw(); });
    document.getElementById('filters').addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      const { g, v: val } = c.dataset;
      if (g === 'status') F.status = F.status === val ? '' : val;
      else if (g === 'set') F.set = F.set === val ? '' : val;
      else {
        const set = F[g];
        const key = g === 'diffs' ? +val : val;
        set.has(key) ? set.delete(key) : set.add(key);
      }
      F.page = 0;
      draw();
    });
  }

  /* 머리말 검색: 있는 문제 번호면 바로 이동, 아니면 목록에서 검색 */
  document.getElementById('hsearch').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('hq');
    const q = inp.value.trim();
    if (/^\d+$/.test(q) && getP(q)) { location.hash = 'p-' + q; inp.value = ''; return; }
    F.q = q; F.diffs.clear(); F.kinds.clear(); F.tags.clear(); F.status = ''; F.set = '';
    inp.value = '';
    if (location.hash === '#problems') route(); else location.hash = 'problems';
  });

  /* ───────── 화면: 문제 풀이 ───────── */

  /* 답안 칸 하나를 만든다. slot 안의 .ed 자리에 유형별 입력기를 넣고 {getValue, focus, natural}을 돌려준다 */
  function mountAnswer(slot, part, onEnter, single) {
    const edEl = slot.querySelector('.ed');
    const interpEl = slot.querySelector('.interp');
    if (part.type === 'text') {
      const tin = document.createElement('input');
      tin.type = 'text'; tin.className = 'tin ed'; if (edEl.id) tin.id = edEl.id; tin.autocomplete = 'off'; tin.placeholder = '답을 입력하세요';
      tin.setAttribute('aria-label', (part.label ? part.label + ' ' : '') + '답 입력');
      edEl.replaceWith(tin);
      tin.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); } });
      interpEl.remove();
      return { getValue: () => tin.value.trim(), focus: () => tin.focus() };
    }
    if (part.type === 'structure') {
      edEl.classList.add('sted');
      interpEl.remove();
      return structEditor(edEl);
    }
    if (part.type === 'choice') {
      let picked = '';
      const many = !!part.choice.multi;
      const chosen = new Set();
      edEl.classList.add('choices');
      edEl.setAttribute('role', many ? 'group' : 'radiogroup');
      edEl.setAttribute('aria-label', (part.label ? part.label + ' ' : '') + '정답 번호');
      const withText = part.choice.options.some(Boolean);
      if (withText) edEl.classList.add('withtext');
      edEl.innerHTML = Array.from({ length: part.choice.count }, (_, i) =>
        `<button type="button" class="cbtn${many ? ' many' : ''}" role="${many ? 'checkbox' : 'radio'}" aria-checked="false" data-n="${i + 1}"><span class="cn">${J.CIRCLED[i]}</span>${withText ? `<span class="ct">${renderStatement(part.choice.options[i]).slice(3, -4)}</span>` : ''}</button>`).join('');
      const pick = (n) => {
        if (many) { const k = +n; chosen.has(k) ? chosen.delete(k) : chosen.add(k); picked = [...chosen].sort((a, b) => a - b).join(','); }
        else picked = String(n);
        edEl.querySelectorAll('.cbtn').forEach((b) => b.setAttribute('aria-checked', String(many ? chosen.has(+b.dataset.n) : b.dataset.n === picked)));
      };
      edEl.addEventListener('click', (e) => { const b = e.target.closest('.cbtn'); if (b) pick(b.dataset.n); });
      if (single) {
        viewKeys = (e) => {
          if (e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
          if (/^[1-9]$/.test(e.key) && +e.key <= part.choice.count) pick(e.key);
          else if (e.key === 'Enter' && !e.target.closest('button,a')) onEnter();
        };
      }
      interpEl.remove();
      return { getValue: () => picked, focus: () => { const b = edEl.querySelector('.cbtn'); if (!single && b) b.focus({ preventScroll: true }); } };
    }
    const ed = new NaturalEditor(edEl, {
      mode: part.type,
      label: (part.label ? part.label + ' ' : '') + '답 입력',
      placeholder: part.type === 'formula' ? '예: H2SO4, SO4²⁻' : part.type === 'reaction' ? '예: 2H2 + O2 → 2H2O' : '예: 6.02×10²³',
      onChange: (v) => { interpEl.innerHTML = interpret(part.type, v); },
      onEnter,
    });
    ed.natural = true;
    return ed;
  }

  /* ───────── 답안 창 열고 닫기 ─────────
     넓은 화면: 오른쪽 칸(기본 열림, 상태 기억). 좁은 화면: 오른쪽에서 밀려 나오는 창(기본 닫힘).
     단축키: Ctrl+Shift (Mac은 ⌘+Shift)를 눌렀다 떼면 열고 닫는다. 오른쪽 가장자리 화살표로도 연다. */
  const PANEL_KEY = 'chem-oj:panel';
  const narrow = window.matchMedia('(max-width: 900px)');
  const panelState = { wide: localStorage.getItem(PANEL_KEY) !== 'closed', narrow: false };
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  const SHORT = isMac ? '⌘+Shift' : 'Ctrl+Shift';
  function panelOpen() { return narrow.matches ? panelState.narrow : panelState.wide; }
  function applyPanel(focus) {
    const g = document.querySelector('.pgrid');
    if (!g) return;
    const open = panelOpen();
    g.classList.toggle('closed', !open);
    g.classList.toggle('drawer', narrow.matches);
    document.body.classList.toggle('drawer-open', open && narrow.matches);
    const tab = document.getElementById('popen');
    if (tab) tab.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById('panel');
    if (panel) panel.setAttribute('aria-hidden', String(!open));
    if (open && focus && g.focusFirst) g.focusFirst();
    if (!open && panel && panel.contains(document.activeElement)) document.activeElement.blur();
  }
  function setPanel(open, focus) {
    if (narrow.matches) panelState.narrow = open;
    else { panelState.wide = open; try { localStorage.setItem(PANEL_KEY, open ? 'open' : 'closed'); } catch (e) { /* 저장 불가 */ } }
    applyPanel(focus);
  }
  const togglePanel = () => setPanel(!panelOpen(), true);
  narrow.addEventListener ? narrow.addEventListener('change', () => applyPanel(false)) : narrow.addListener(() => applyPanel(false));
  // Ctrl+Shift만 눌렀다 뗐을 때(다른 키 없이)만 반응한다. Ctrl+Shift+T 같은 브라우저 단축키와 겹치지 않게.
  let combo = false;
  document.addEventListener('keydown', (e) => {
    const mod = e.key === 'Control' || e.key === 'Meta' || e.key === 'Shift';
    if (!mod) { combo = false; return; }
    const ctl = isMac ? e.metaKey || e.ctrlKey : e.ctrlKey || e.metaKey;
    combo = ctl && e.shiftKey && !e.altKey;
  }, true);
  document.addEventListener('keyup', (e) => {
    if (!combo) return;
    if (e.key === 'Control' || e.key === 'Meta' || e.key === 'Shift') {
      combo = false;
      if (document.querySelector('.pgrid')) { e.preventDefault(); togglePanel(); }
    }
  }, true);
  window.addEventListener('blur', () => { combo = false; });

  /* 찍기 방지(감점 없음): 객관식이 들어 있는 문제를 못 맞힌 상태에서 연속으로 틀리면 대기 시간이 늘어난다 */
  const COOL = [0, 10, 30, 60, 120, 300];
  const hasChoice = (p) => p.type === 'choice' || (p.type === 'multi' && p.parts.some((q) => q.type === 'choice'));
  function cooldownLeft(p) {
    if (!hasChoice(p)) return 0;
    const subs = subsOf(p.id);
    if (subs.some((x) => x.verdict === 'AC')) return 0;
    const streak = subs.length;
    if (!streak) return 0;
    const wait = COOL[Math.min(streak, COOL.length - 1)] * 1000;
    return Math.max(0, Math.ceil((subs[subs.length - 1].at + wait - Date.now()) / 1000));
  }

  function viewProblem(id) {
    const p = getP(id);
    if (!p) { view.innerHTML = '<h1>문제를 찾을 수 없습니다</h1><p><a href="#problems">문제 목록으로</a></p>'; return; }
    panelState.narrow = false;
    const s = statsOf(p.id);
    const parts = p.type === 'multi' ? p.parts : [p];
    const multi = p.type === 'multi';
    const unitHtml = (q) => (q.type === 'numeric' && q.numeric.unit ? `<span class="unit">${renderStatement(q.numeric.unit).slice(3, -4)}</span>` : '');
    view.innerHTML = `
      <div class="pgrid">
        <section class="pmain">
          <h1><span class="pid">${p.id}번</span> ${diffBadge(p)} ${esc(p.title)} ${s.solved ? '<span class="badge AC">해결</span>' : ''}</h1>
          <p class="psrc"><span class="setb ${p.set}">${SETS[p.set]}</span>${p.source ? ` 출처: ${esc(p.source)}` : ''}</p>
          <div id="meta">${metaHtml(p)}</div>
          <h2 class="sec">문제</h2>
          <div class="stmt">${renderStatement(p.statement)}</div>
          <h2 class="sec">채점 기준</h2>
          <div class="crit">${criteriaHtml(p)}${hasChoice(p) ? `<p class="cool">찍기 방지: 객관식이 들어 있는 문제는 틀릴 때마다 다시 제출하기까지 기다리는 시간이 늘어납니다 (${COOL.slice(1).map((x) => x < 60 ? x + '초' : x / 60 + '분').join(' → ')}). 맞히면 사라집니다.</p>` : ''}</div>
          <h2 class="sec">해설</h2>
          <div class="sol" id="sol"></div>
          <div class="row" style="margin-top:18px">
            <a class="btn ghost adm" href="#edit-${p.id}">수정</a>
            <button class="btn ghost danger adm" id="del" type="button">삭제</button>
            <a class="btn ghost" href="#status-${p.id}">이 문제 채점 현황</a>
          </div>
        </section>
        <button type="button" class="popen" id="popen" aria-controls="panel" title="답안 창 열기 (${SHORT})"><span aria-hidden="true">◀</span><span class="pt">답안</span></button>
        <section class="panel" id="panel" aria-label="답안 제출">
          <div class="phead"><h2 class="sec">답안 제출</h2>
            <button type="button" class="pclose" id="pclose" title="답안 창 닫기 (${SHORT})" aria-label="답안 창 닫고 문제 보기"><span class="pct">문제 보기</span> <span aria-hidden="true">▶</span></button></div>
          <p class="pkey hide-s">${SHORT}로 이 창을 열고 닫을 수 있습니다.</p>
          <div id="slots">${parts.map((q, i) => `
            <div class="slot${multi ? ' multi' : ''}" data-i="${i}">
              ${multi ? `<div class="slab"><b>${esc(q.label)}</b> <span class="sub">${TYPE[q.type]}</span><span class="sv"></span></div>` : ''}
              <div class="row"><div class="ed"${multi ? "" : " id=\"ed\""}></div>${unitHtml(q)}</div>
              <div class="interp" aria-live="polite"></div>
            </div>`).join('')}</div>
          <div class="keypad" id="kp"></div>
          <div class="row" style="margin-top:12px"><button class="btn pri" id="go" type="button" style="flex:1">제출 (Enter)</button></div>
          <div id="result" aria-live="polite"></div>
          <h2 class="sec">내 제출</h2>
          <div id="mine"></div>
        </section>
      </div>`;

    const slots = [...document.querySelectorAll('#slots .slot')];
    const editors = parts.map((q, i) => mountAnswer(slots[i], q, () => submit(), !multi));
    const firstNatural = editors.find((e) => e.natural);
    if (firstNatural) { NaturalEditor.active = firstNatural; Keypad.mount(document.getElementById('kp')); }
    else document.getElementById('kp').remove();
    const grid = document.querySelector('.pgrid');
    grid.editors = editors;
    grid.focusFirst = () => { const e = editors.find((x, i) => !x.getValue()) || editors[0]; e.focus(); };

    document.getElementById('popen').addEventListener('click', () => setPanel(true, true));
    document.getElementById('pclose').addEventListener('click', () => setPanel(false, false));

    const drawSol = () => {
      const solved = statsOf(p.id).solved;
      if (ON.on && solved && !p._sol) {
        document.getElementById('sol').innerHTML = '<p class="sub">해설을 불러오는 중…</p>';
        sb.rpc('get_solution', { pid: p.id }).then(({ data }) => { p.solution = data || ''; p._sol = true; if (document.getElementById('sol')) drawSol(); });
        return;
      }
      document.getElementById('sol').innerHTML = !solved
        ? `<p class="locked">🔒 이 문제를 맞히면 해설을 볼 수 있습니다.${p.solution || ON.on ? '' : ' (아직 등록된 해설은 없습니다)'}</p>`
        : p.solution ? `<div class="stmt">${renderStatement(p.solution)}</div>` : `<p class="sub">아직 등록된 해설이 없습니다. <a href="#edit-${p.id}">수정</a>에서 추가할 수 있습니다.</p>`;
    };
    drawSol();
    // 찍기 방지: 남은 대기 시간을 버튼에 표시
    const goBtn = document.getElementById('go');
    let coolTimer = null;
    const drawCool = () => {
      const left = cooldownLeft(p);
      goBtn.disabled = left > 0;
      goBtn.textContent = left > 0 ? `${left}초 뒤에 다시 제출할 수 있습니다` : '제출 (Enter)';
      clearTimeout(coolTimer);
      if (left > 0) coolTimer = setTimeout(() => { if (goBtn.isConnected) drawCool(); }, 1000);
    };
    drawCool();
    const drawMine = () => {
      const mine = db.submissions.filter((x) => x.pid === p.id).slice(-8).reverse();
      document.getElementById('mine').innerHTML = mine.length ? `<table><tbody>${mine.map((x) => `
        <tr><td class="n">${x.id}</td><td class="ans">${subHtml(p, x)}</td><td class="v ${x.verdict}">${VERDICT[x.verdict]}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">아직 제출하지 않았습니다.</p>';
    };
    drawMine();

    let busy = false;
    async function submit() {
      if (busy) return;
      const vals = editors.map((e) => e.getValue());
      const empty = vals.findIndex((v) => !v);
      if (!multi && empty === 0) { editors[0].focus(); return; }
      if (multi && empty >= 0) {
        document.getElementById('result').innerHTML = `<div class="verdict FORMAT"><b>빈 칸이 있습니다</b><small>${esc(parts[empty].label)} 칸을 채운 뒤 제출하세요.</small></div>`;
        editors[empty].focus();
        return;
      }
      const answer = multi ? vals : vals[0];
      const wait = cooldownLeft(p);
      if (wait > 0) { drawCool(); document.getElementById('result').innerHTML = `<div class="verdict FORMAT"><b>잠시 기다려 주세요</b><small>찍기 방지: ${wait}초 뒤에 다시 제출할 수 있습니다.</small></div>`; return; }
      const before = levelInfo(myXp());
      const firstSolve0 = !statsOf(p.id).solved;
      let r, sub;
      if (ON.on) {
        if (!ON.user || !ON.profile) { document.getElementById('result').innerHTML = `<div class="verdict FORMAT"><b>${ON.user ? '닉네임을 먼저 정하세요' : '로그인이 필요합니다'}</b><small><a href="#login">${ON.user ? '닉네임 정하기' : '로그인 · 회원가입'}</a> 후 제출할 수 있습니다.</small></div>`; return; }
        busy = true; goBtn.disabled = true; goBtn.textContent = '채점 중…';
        const res = await gradeOnline(p.id, answer);
        busy = false; goBtn.disabled = false; goBtn.textContent = '제출 (Enter)';
        if (res.error) { document.getElementById('result').innerHTML = `<div class="verdict FORMAT"><b>제출하지 못했습니다</b><small>${esc(res.error)}</small></div>`; drawCool(); return; }
        r = res;
        sub = { id: res.id, pid: p.id, answer, verdict: res.verdict, at: Date.parse(res.at) || Date.now() };
        if (res.parts) sub.parts = res.parts.map((x) => x.verdict);
        if (res.solution != null) { p.solution = res.solution; p._sol = true; }
        const g = ON.stats.get(p.id) || { total: 0, ac: 0 };
        ON.stats.set(p.id, { total: g.total + 1, ac: g.ac + (res.verdict === 'AC' ? 1 : 0) });
        db.submissions.push(sub);
      } else {
        r = J.grade(answer, p);
        sub = { id: db.nextSid++, pid: p.id, answer, verdict: r.verdict, at: Date.now() };
        if (multi) sub.parts = r.parts.map((x) => x.verdict);
        db.submissions.push(sub);
        save();
      }
      const firstSolve = r.verdict === 'AC' && firstSolve0;
      if (multi) slots.forEach((sl, i) => { const v = r.parts[i].verdict; sl.dataset.v = v; sl.querySelector('.sv').innerHTML = ` <span class="v ${v}">${v === 'AC' ? '✓ 맞음' : '✗ ' + VERDICT[v]}</span>`; });
      document.getElementById('result').innerHTML = `<div class="verdict ${r.verdict}"><b>${VERDICT[r.verdict]}</b>
        <small>${r.message ? esc(r.message) : `제출 #${sub.id} · ${fmtTime(sub.at)}`}</small>${firstSolve ? xpHtml(before) : ''}</div>`;
      drawMe();
      drawMine();
      document.getElementById('meta').innerHTML = metaHtml(p);
      drawSol();
      drawCool();
      if (!multi) editors[0].focus();
    }
    document.getElementById('go').addEventListener('click', submit);

    const del = document.getElementById('del');
    del.addEventListener('click', () => {
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = '정말 삭제? 한 번 더 누르기'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = '삭제'; } }, 4000); return; }
      if (ON.on) { sb.from('problems').delete().eq('id', p.id).then(({ error }) => { if (error) { del.textContent = '삭제 실패: ' + error.message; return; } db.problems = db.problems.filter((x) => x.id !== p.id); location.hash = 'problems'; }); return; }
      db.problems = db.problems.filter((x) => x.id !== p.id);
      db.submissions = db.submissions.filter((x) => x.pid !== p.id);
      save();
      location.hash = 'problems';
    });
    applyPanel(false);
    if (panelOpen() && !narrow.matches) editors[0].focus();
  }

  /* ───────── 화면: 채점 현황 ───────── */

  function viewStatus(pid) {
    const fv = statusVerdict;
    let rows = db.submissions.slice().reverse();
    if (pid) rows = rows.filter((s) => s.pid === +pid);
    if (fv) rows = rows.filter((s) => s.verdict === fv);
    const shown = rows.slice(0, 300);
    view.innerHTML = `
      <h1>채점 현황</h1>
      <p class="sub">${ON.on ? '내 제출만 보입니다 · ' : ''}${pid ? `${+pid}번 문제 · <a href="#status">전체 보기</a> · ` : ''}${rows.length}건${rows.length > shown.length ? ' 중 최근 300건' : ''}</p>
      <div class="tools">
        <select id="fv" aria-label="결과로 거르기"><option value="">모든 결과</option>
          ${Object.entries(VERDICT).map(([k, v]) => `<option value="${k}" ${fv === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      ${shown.length ? `<div class="scroll"><table><thead><tr><th class="n">제출 번호</th><th>문제</th><th>결과</th><th>답</th><th class="hide-s">제출 시각</th></tr></thead><tbody>
      ${shown.map((s) => { const p = getP(s.pid); return `<tr><td class="n">${s.id}</td>
        <td><a href="#p-${s.pid}">${s.pid}</a><span class="hide-s"> ${p ? esc(p.title) : ''}</span></td>
        <td class="v ${s.verdict}">${VERDICT[s.verdict]}</td><td class="ans">${subHtml(p, s)}</td><td class="hide-s">${fmtTime(s.at)}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="sub">제출 기록이 없습니다.</p>'}`;
    document.getElementById('fv').addEventListener('change', (e) => { statusVerdict = e.target.value; viewStatus(pid); });
  }
  let statusVerdict = '';

  /* ───────── 화면: 문제 만들기·수정 ───────── */


  /* ───────── 출제 화면: 수식(LaTeX) 넣기 도우미 ───────── */
  function insertAt(el, text) {
    el.focus();
    const a = el.selectionStart == null ? el.value.length : el.selectionStart;
    const b = el.selectionEnd == null ? a : el.selectionEnd;
    el.value = el.value.slice(0, a) + text + el.value.slice(b);
    const pos = a + text.length;
    try { el.setSelectionRange(pos, pos); } catch (e) { /* 선택 영역을 못 쓰는 칸 */ }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // 수식 넣기 패널. 보이는 대로 입력하거나 LaTeX를 직접 적어 넣는다.
  //   kind 'tex'   본문·해설·보기 → $…$ 로 넣는다 (KaTeX가 그린다)
  //   kind 'plain' 정답 칸(글상자) → 채점 엔진이 읽는 선형 표기로 넣는다
  //   target: textarea/input 또는 NaturalEditor (정답 칸이면 LaTeX를 그대로 꽂는다)
  function mathPanel(btn, host, kind, target, mode) {
    if (btn._p) { btn._p.remove(); btn._p = null; btn.setAttribute('aria-expanded', 'false'); return; }
    const box = document.createElement('div');
    box.className = 'mathp';
    box.innerHTML = `
      <p class="sub">보이는 대로 입력하거나, 아래 칸에 LaTeX를 직접 적으세요. ${kind === 'tex' ? '<code>$…$</code>로 감싸서 넣습니다.' : '채점이 읽는 표기로 바꿔서 넣습니다.'}</p>
      <div class="mped"></div>
      <label class="mplx">LaTeX <input type="text" spellcheck="false" placeholder="예: \\frac{1}{2} · \\ce{H2SO4} · 1.0\\times10^{-3}"></label>
      <div class="mppv" aria-live="polite"></div>
      <div class="row"><button type="button" class="btn pri mpok">넣기</button><button type="button" class="btn ghost mpno">닫기</button></div>`;
    host.insertAdjacentElement('afterend', box);
    btn._p = box;
    btn.setAttribute('aria-expanded', 'true');
    const src = box.querySelector('.mplx input'), pv = box.querySelector('.mppv');
    const ed = new NaturalEditor(box.querySelector('.mped'), {
      mode: mode || 'formula', label: '수식 입력',
      onChange: () => { if (document.activeElement !== src) src.value = ed.getLatex(); draw(); },
    });
    const draw = () => {
      const lx = src.value.trim();
      pv.innerHTML = !lx ? '<span class="sub">미리보기</span>'
        : kind === 'tex' ? texHtml(lx, false)
        : `<code>${esc(NaturalEditor.latexToPlain(lx))}</code> ${renderStatement(NaturalEditor.latexToPlain(lx)).slice(3, -4)}`;
    };
    src.addEventListener('input', () => { ed.setLatex(src.value); draw(); });
    draw();
    const close = () => { box.remove(); btn._p = null; btn.setAttribute('aria-expanded', 'false'); };
    box.querySelector('.mpno').addEventListener('click', close);
    box.querySelector('.mpok').addEventListener('click', () => {
      const lx = (src.value || ed.getLatex()).trim();
      if (!lx) return;
      if (target instanceof NaturalEditor) target.insert(lx);
      else insertAt(target, kind === 'tex' ? '$' + lx + '$' : NaturalEditor.latexToPlain(lx));
      close();
    });
    setTimeout(() => ed.focus(), 0);
  }

  // 칸 옆에 붙는 '수식' 단추. host 뒤에 패널이 열린다.
  function fxBtn(host, kind, target, mode, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ghost fxb';
    b.textContent = label || '수식 넣기';
    b.title = 'LaTeX 수식을 만들어 넣습니다';
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => mathPanel(b, host, kind,
      typeof target === 'function' ? target() : target, typeof mode === 'function' ? mode() : mode));
    return b;
  }


  /* ───────── 그림 올리기 ───────── */
  const IMG_BUCKET = 'problem-images';
  // 큰 사진은 가로 1400px로 줄여 올린다(선 그림은 그대로)
  function shrinkImage(file, maxW) {
    return new Promise((res) => {
      if (!/^image\//.test(file.type) || /svg|gif/.test(file.type) || !window.createImageBitmap) return res(file);
      createImageBitmap(file).then((bm) => {
        if (bm.width <= maxW && file.size <= 800000) { bm.close && bm.close(); return res(file); }
        const r = Math.min(1, maxW / bm.width);
        const c = document.createElement('canvas');
        c.width = Math.round(bm.width * r); c.height = Math.round(bm.height * r);
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
        bm.close && bm.close();
        const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        c.toBlob((b) => res(b || file), type, 0.88);
      }).catch(() => res(file));
    });
  }
  // opts: { bucket, dir, maxW, sql }  (기본값은 문제 그림)
  async function uploadImage(file, opts) {
    const o = opts || {};
    const bucket = o.bucket || IMG_BUCKET;
    const blob = await shrinkImage(file, o.maxW || 1400);
    if (ON.on) {
      if (bucket === IMG_BUCKET && !ON.admin) throw new Error('관리자만 그림을 올릴 수 있습니다.');
      const ext = ((blob.type || file.type).split('/')[1] || 'png').replace('jpeg', 'jpg').replace('+xml', '');
      const dir = o.dir || new Date().toISOString().slice(0, 10);
      const path = `${dir}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || file.type, cacheControl: '31536000' });
      if (error) throw new Error(/bucket|not found/i.test(error.message) ? `저장소 '${bucket}'가 없습니다. ${o.sql || 'storage.sql'}을 한 번 실행하세요.` : error.message);
      return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    }
    if (blob.size > 400000) throw new Error('로컬 모드에서는 400KB 이하 그림만 넣을 수 있습니다.');
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('파일을 읽지 못했습니다.')); r.readAsDataURL(blob); });
  }

  const TBL_TPL = '| 항목 | 값 |\n|---|---:|\n| 가 | 1.0 |\n| 나 | 2.0 |';
  const GRAPH_TPL = '\\graph{\n  제목: 그래프\n  x: 0..10\n  y: x^2\n  x축: 시간 (s)\n  y축: 농도 (M)\n}';
  // 본문·해설 입력칸 위에 붙는 도구 줄: 수식·그림·표·그래프
  function editTools(ta, mode) {
    const bar = document.createElement('div');
    bar.className = 'row fxbar';
    bar.append(fxBtn(ta, 'tex', () => ta, mode || 'numeric'));
    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    const img = document.createElement('button');
    img.type = 'button'; img.className = 'btn ghost fxb'; img.textContent = '그림 올리기';
    const msg = document.createElement('span');
    msg.className = 'sub fxmsg';
    img.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      img.disabled = true; msg.className = 'sub fxmsg'; msg.textContent = '올리는 중…';
      try {
        const url = await uploadImage(f);
        const alt = f.name.replace(/\.[^.]+$/, '');
        insertAt(ta, (ta.value && !/\n$/.test(ta.value.slice(0, ta.selectionStart)) ? '\n\n' : '') + `![${alt}](${url})` + '\n');
        msg.textContent = '넣었습니다.';
      } catch (e) { msg.className = 'err fxmsg'; msg.textContent = e.message || String(e); }
      img.disabled = false;
    });
    const tpl = (label, text, hint) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost fxb'; b.textContent = label; b.title = hint;
      b.addEventListener('click', () => { insertAt(ta, '\n\n' + text + '\n\n'); msg.className = 'sub fxmsg'; msg.textContent = hint; });
      return b;
    };
    bar.append(img, file, tpl('표 넣기', TBL_TPL, '칸을 고쳐 쓰면 됩니다. 구분선의 :는 정렬(---: 오른쪽, :---: 가운데)입니다.'),
      tpl('그래프 넣기', GRAPH_TPL, 'y에 식을, x에 범위를 적습니다. 점을 찍으려면 "점: (0,1) (1,2)"처럼 적습니다.'), msg);
    return bar;
  }

  function viewEdit(id) {
    const orig = id ? getP(id) : null;
    if (id && !orig) { view.innerHTML = '<h1>문제를 찾을 수 없습니다</h1>'; return; }
    if (ON.on && orig && !orig._keys) {
      view.innerHTML = '<p class="sub">정답을 불러오는 중…</p>';
      loadKeys(orig).then(() => { if (location.hash === '#edit-' + orig.id) viewEdit(id); }).catch((e) => { view.innerHTML = `<p class="err">${esc(e.message || e)}</p>`; });
      return;
    }
    const p = orig ? JSON.parse(JSON.stringify(orig)) : normalizeProblem({ type: 'numeric', answers: [], numeric: { relTol: 0.01 } });
    view.innerHTML = `
      <h1>${orig ? `${orig.id}번 수정` : '문제 만들기'}</h1>
      <p class="sub">본문 표기: 빈 줄로 문단 구분 · <code>^{23}</code> 위첨자 · <code>_{a}</code> 아래첨자 · <code>\\ce{H2SO4}</code> 화학식 자동 표기 · <code>**굵게**</code> · <code>$\\frac{a}{b}$</code> LaTeX 수식 (<code>$$…$$</code>는 가운데 줄, <code>$\\ce{H2O}$</code> 화학식도 됨, 달러 기호는 <code>\\$</code>). 수식·그림·표·그래프는 본문 위의 단추로 넣을 수 있습니다. 표는 <code>| 가 | 나 |</code> 줄과 <code>|---|---|</code> 구분선, 그래프는 <code>\\graph{ y: x^2 · x: 0..10 }</code> 꼴입니다.</p>
      <form class="form" id="f" novalidate>
        <div class="field"><label for="t">제목</label><input type="text" id="t" value="${esc(p.title === '제목 없음' && !orig ? '' : p.title)}" required></div>
        <div class="field"><label for="st">본문</label><textarea id="st">${esc(p.statement)}</textarea>
          <div class="preview stmt" id="pv"></div></div>
        <div class="field"><span class="lbl">분야 태그 <span class="sub" style="font-weight:400">(소분류를 고르면 대분류는 자동으로 붙습니다)</span></span>
          <div class="tpick">${Object.entries(TX.TAXO).map(([m, subs]) => `<div class="tpg"><b>${esc(m)}</b>${subs.map((t) => `<label><input type="checkbox" class="tgc" value="${esc(t)}" ${p.tags.includes(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>`).join('')}</div></div>
        <div class="two">
          <div class="field"><label for="src">출처</label><input type="text" id="src" value="${esc(p.source)}" placeholder="예: KChO 2016 겨울학교 2회차 1번"></div>
          <div class="field"><span class="lbl">구분</span><div class="choice" role="radiogroup">
            <label><input type="radio" name="set" value="main" ${p.set !== 'practice' ? 'checked' : ''}> 본 문제</label>
            <label><input type="radio" name="set" value="practice" ${p.set === 'practice' ? 'checked' : ''}> 연습</label></div></div></div>
        <div class="field"><span class="lbl">난이도</span>
          <div class="choice" role="radiogroup">${DIFFS.map((d) => `<label><input type="radio" name="df" value="${d.k}" ${p.difficulty === d.k ? 'checked' : ''}> ${diffLabel(d)} <span class="sub" style="margin:0">${d.desc} · ${d.xp} XP</span></label>`).join('')}</div>
          <p class="help">XP는 문제를 처음 맞혔을 때 한 번만 받습니다. 나중에 난이도를 바꾸면 이미 받은 XP도 새 난이도 기준으로 다시 계산됩니다.</p></div>
        <div class="field"><span class="lbl">답 유형</span>
          <div class="choice" role="radiogroup">
            <label><input type="radio" name="kd" value="subj" ${p.type !== 'choice' && p.type !== 'multi' ? 'checked' : ''}> 주관식</label>
            <label><input type="radio" name="kd" value="choice" ${p.type === 'choice' ? 'checked' : ''}> 객관식</label>
            <label><input type="radio" name="kd" value="multi" ${p.type === 'multi' ? 'checked' : ''}> 여러 정답칸 (소문항)</label></div>
          <p class="help">소문항: 한 문제 안에 답안 칸을 여러 개 둡니다(예: 전합성의 단계별 생성물). 칸마다 채점 방식을 따로 정하고, 모든 칸이 맞아야 정답입니다.</p></div>
        <div class="field" id="multicfg"><span class="lbl">소문항</span>
          <div id="parts"></div>
          <button type="button" class="btn ghost" id="addPart">소문항 추가</button>
          <p class="help">본문에 (가), (나)처럼 표시해 두고 소문항 이름을 같게 맞추면 풀 때 알아보기 쉽습니다. 구조식 소문항은 ‘구조 그리기’로 그려서 정답에 넣을 수 있습니다.</p></div>
        <div class="field" id="subjcfg"><span class="lbl">채점 방식</span>
          <div class="choice" role="radiogroup">
            <label><input type="radio" name="ty" value="numeric" ${!['formula', 'text', 'reaction', 'structure'].includes(p.type) ? 'checked' : ''}> 수치 (허용 오차)</label>
            <label><input type="radio" name="ty" value="formula" ${p.type === 'formula' ? 'checked' : ''}> 화학식 (정규화 비교)</label>
            <label><input type="radio" name="ty" value="text" ${p.type === 'text' ? 'checked' : ''}> 단어·문장 (텍스트 비교)</label>
            <label><input type="radio" name="ty" value="reaction" ${p.type === 'reaction' ? 'checked' : ''}> 반응식 (계수·화학종 비교)</label>
            <label><input type="radio" name="ty" value="structure" ${p.type === 'structure' ? 'checked' : ''}> 구조식 (그려서 제출)</label></div>
          <p class="help">입력 키보드는 같고, 정답을 어떻게 비교할지만 다릅니다.</p></div>
        <div class="field" id="choicecfg"><div class="two">
          <div><label for="ccount">보기 개수</label><select id="ccount">${[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option ${p.choice.count === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div><label for="cans">정답 번호</label><select id="cans"></select><div id="cansm" class="choice"></div></div></div>
          <div class="choice" style="margin-top:8px"><label><input type="checkbox" id="cmulti" ${p.choice.multi ? 'checked' : ''}> 정답이 여러 개 (옳은 것을 모두 골라야 정답, ㄱㄴㄷ형 찍기 방지)</label></div>
          <span class="lbl" style="margin-top:14px">보기 문장 <span class="sub" style="font-weight:400">(비워 두면 번호만 표시)</span></span>
          <div id="opts" class="opts"></div>
          <p class="help">보기에도 <code>^{2+}</code>, <code>_{2}</code>, <code>\ce{H2SO4}</code> 표기를 쓸 수 있습니다. 본문에 그림을 넣으려면 <code>![설명](img/파일.jpg)</code>처럼 사이트 안의 이미지 경로를 씁니다.</p></div>
        <div class="field" id="numcfg">
          <div class="two">
            <div><label for="rel">상대 오차 (%)</label><input type="number" id="rel" min="0" step="any" value="${fmtNum(p.numeric.relTol * 100)}"></div>
            <div><label for="abs">절대 오차</label><input type="number" id="abs" min="0" step="any" value="${fmtNum(p.numeric.absTol)}"></div>
            <div><label for="sf">유효숫자 개수</label><input type="number" id="sf" min="1" step="1" value="${p.numeric.sigFigs || ''}" placeholder="비우면 검사 안 함"></div>
            <div><label for="un">단위 (표시만)</label><input type="text" id="un" value="${esc(p.numeric.unit)}" placeholder="예: g/mol, mol^{-1}"></div>
          </div>
          <p class="help">정답 조건: |입력 − 정답| ≤ max(상대 오차 × |정답|, 절대 오차). 계산기 정밀도 차이에는 상대 0.1~1%, pH처럼 로그 값에는 절대 오차가 알맞습니다.</p>
        </div>
        <div class="field" id="formcfg"><label for="fm">비교 기준</label>
          <select id="fm">${Object.entries(J.FORMULA_MODES).map(([k, v]) => `<option value="${k}" ${p.formula.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="field" id="rxcfg"><label for="rxm">계수 비교 기준</label>
          <select id="rxm">${Object.entries(J.REACTION_MODES).map(([k, v]) => `<option value="${k}" ${p.reaction.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <p class="help">정답 반응식은 아래 정답 칸에 <code>2H2 + O2 → 2H2O</code>처럼 적습니다. 반응식 키보드 줄에 →, ⇌, e⁻, 상태 표시 버튼이 있습니다.</p></div>
        <div class="field" id="stcfg"><span class="lbl">정답 구조</span>
          <div id="sted" class="sted"></div>
          <div class="row" style="margin-top:8px"><button type="button" class="btn ghost" id="stAdd">그린 구조를 정답에 추가</button><button type="button" class="btn ghost" id="stTry">그린 구조 채점해 보기</button></div>
          <label for="sans" style="margin-top:10px">정답 SMILES (한 줄에 하나, 그중 하나와 같은 분자면 정답)</label>
          <textarea id="sans" style="min-height:80px" placeholder="예: CC(=O)O">${p.type === 'structure' ? esc(p.answers.join('\n')) : ''}</textarea>
          <div id="stpv" class="stpv"></div>
          <div class="choice" style="margin-top:8px"><label><input type="checkbox" id="stst" ${p.structure.stereo ? 'checked' : ''}> 입체 정보(쐐기, cis/trans)도 비교</label></div>
          <p class="help">본문에 구조 그림을 넣으려면 <code>\smiles{CC(=O)O}</code>처럼 씁니다.</p></div>
        <div class="field" id="textcfg"><label for="tans">정답 (한 줄에 하나씩, 그중 하나와 같으면 정답)</label>
          <textarea id="tans" style="min-height:110px" placeholder="예:\n르 샤틀리에 원리\nLe Chatelier's principle">${p.type === 'text' ? esc(p.answers.join('\n')) : ''}</textarea>
          <div class="choice" style="margin-top:8px">
            <label><input type="checkbox" id="tsp" ${p.text.ignoreSpace ? 'checked' : ''}> 띄어쓰기 무시</label>
            <label><input type="checkbox" id="tcs" ${p.text.ignoreCase ? 'checked' : ''}> 영문 대소문자 무시</label></div>
          <p class="help">앞뒤 공백과 끝 문장부호(. ! ?)는 항상 무시합니다. 같은 뜻의 다른 표현(동의어, 영어 이름 등)은 줄을 나눠 모두 적어 두세요.</p></div>
        <div class="field" id="ansfield"><span class="lbl">정답 (여러 개면 그중 하나와 맞으면 정답)</span>
          <div id="answers"></div>
          <button type="button" class="btn ghost" id="addAns">정답 추가</button></div>
        <div class="field"><label for="sol">해설 <span class="sub" style="font-weight:400">(문제를 맞힌 뒤에만 보입니다. 본문과 같은 표기·LaTeX 사용)</span></label>
          <textarea id="sol" style="min-height:120px">${esc(p.solution)}</textarea><div class="preview stmt" id="solpv"></div></div>
        <div class="field" id="tryfield"><span class="lbl">채점해 보기</span>
          <div class="row"><div id="tryEd"></div><input type="text" id="tryText" class="tin" placeholder="여기에 답을 넣어 채점해 보기" aria-label="시험 입력"><button type="button" class="btn ghost" id="tryBtn">채점</button></div>
          <div class="interp" id="tryOut"></div></div>
        <div class="keypad" id="kp"></div>
        <p id="msg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">저장</button><a class="btn ghost" href="${orig ? '#p-' + orig.id : '#problems'}">취소</a></div>
      </form>`;

    const $ = (s) => document.getElementById(s);
    const singleType = () => (document.querySelector('input[name=kd]:checked').value === 'choice' ? 'choice' : document.querySelector('input[name=ty]:checked').value);
    const type = () => (document.querySelector('input[name=kd]:checked').value === 'multi' ? 'multi' : singleType());
    const pv = () => { $('pv').innerHTML = renderStatement($('st').value) || ''; };
    $('st').addEventListener('input', pv); pv();
    const solpv = () => { $('solpv').innerHTML = renderStatement($('sol').value) || ''; };
    $('sol').addEventListener('input', solpv); solpv();
    view.querySelector('label[for=st]').after(editTools($('st')));
    view.querySelector('label[for=sol]').after(editTools($('sol')));
    // 보기 문장: 마지막으로 손댄 보기 칸에 넣는다
    let lastOpt = null;
    $('opts').addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') lastOpt = e.target; });
    $('opts').after(fxBtn($('opts'), 'tex', () => lastOpt || $('opts').querySelector('input'), 'formula', '보기에 수식 넣기'));
    $('tans').after(fxBtn($('tans'), 'plain', () => $('tans'), 'text'));

    const ansEds = [];
    function addAnswer(val) {
      const row = document.createElement('div');
      row.className = 'ansrow';
      row.innerHTML = '<div></div><button type="button" class="btn ghost" aria-label="이 정답 삭제">삭제</button>';
      $('answers').append(row);
      const info = document.createElement('div');
      info.className = 'interp';
      $('answers').append(info);
      const e = new NaturalEditor(row.firstChild, { mode: type(), label: '정답', onChange: (v) => { info.innerHTML = interpret(e.mode, v); } });
      e.setValue(val || '');
      info.innerHTML = interpret(e.mode, e.getValue());
      ansEds.push(e);
      const del = row.lastChild;
      row.insertBefore(fxBtn(info, 'tex', e, () => e.mode, '수식'), del);
      del.addEventListener('click', () => { ansEds.splice(ansEds.indexOf(e), 1); row.remove(); info.remove(); });
      return e;
    }
    (p.answers.length ? p.answers : ['']).forEach(addAnswer);
    $('addAns').addEventListener('click', () => addAnswer('').focus());

    const tryEd = new NaturalEditor($('tryEd'), { mode: type(), label: '시험 입력', placeholder: '여기에 답을 넣어 채점해 보기', onEnter: () => tryIt() });

    function current(mode) {
      const t0 = mode === 'single' ? singleType() : type();
      return normalizeProblem({
        id: orig ? orig.id : null, title: $('t').value.trim(), statement: $('st').value, type: t0,
        parts: t0 === 'multi' ? readParts() : undefined,
        tags: [...document.querySelectorAll('.tgc:checked')].map((x) => x.value),
        source: $('src').value.trim(), set: document.querySelector('input[name=set]:checked').value, solution: $('sol').value,
        answers: t0 === 'choice' ? [$('cmulti').checked ? [...document.querySelectorAll('#cansm input:checked')].map((x) => x.value).join(',') : $('cans').value].filter(Boolean) : t0 === 'text' ? $('tans').value.split('\n').map((x) => x.trim()).filter(Boolean)
          : t0 === 'structure' ? $('sans').value.split('\n').map((x) => x.trim()).filter(Boolean) : ansEds.map((e) => e.getValue()).filter(Boolean),
        reaction: { mode: $('rxm').value }, structure: { stereo: $('stst').checked },
        text: { ignoreSpace: $('tsp').checked, ignoreCase: $('tcs').checked },
        choice: { count: +$('ccount').value, options: [...document.querySelectorAll('#opts input')].map((x) => x.value.trim()), multi: $('cmulti').checked },
        numeric: { relTol: (+$('rel').value || 0) / 100, absTol: +$('abs').value || 0, sigFigs: +$('sf').value || null, unit: $('un').value.trim() },
        formula: { mode: $('fm').value }, difficulty: +document.querySelector('input[name=df]:checked').value, createdAt: orig ? orig.createdAt : Date.now(),
      });
    }
    function tryIt() {
      const q = current();
      const v = type() === 'text' ? $('tryText').value.trim() : type() === 'structure' ? sted().getValue() : tryEd.getValue();
      if (!v) return;
      if (!q.answers.length) { $('tryOut').innerHTML = '<span class="err">정답을 먼저 입력하세요.</span>'; return; }
      const r = J.grade(v, q);
      $('tryOut').innerHTML = `<span class="v ${r.verdict}">${VERDICT[r.verdict]}</span> ${r.message ? '· ' + esc(r.message) : ''}`;
    }
    $('tryBtn').addEventListener('click', tryIt);
    // 구조식: 편집기는 처음 고를 때 한 번 만든다
    let stEd = null;
    const sted = () => stEd || (stEd = structEditor($('sted')));
    const stPreview = () => { $('stpv').innerHTML = $('sans').value.split('\n').map((x) => x.trim()).filter(Boolean).map((sm) => molSvg(sm, 150, 100, 'mol')).join(''); };
    $('sans').addEventListener('input', stPreview); stPreview();
    $('stAdd').addEventListener('click', () => {
      const v = sted().getValue();
      if (!v) return;
      $('sans').value = ($('sans').value.trim() ? $('sans').value.trim() + '\n' : '') + v;
      stPreview();
    });
    $('stTry').addEventListener('click', tryIt);
    $('tryText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); tryIt(); } });

    /* 소문항 편집: 카드마다 이름·채점 방식·정답(한 줄에 하나)·설정 */
    const PTYPES = { numeric: '수치', formula: '화학식', text: '단어·문장', reaction: '반응식', structure: '구조식', choice: '객관식' };
    function partCard(q) {
      const card = document.createElement('div');
      card.className = 'pcard';
      const n = q.numeric;
      card.innerHTML = `
        <div class="phd"><input type="text" class="plabel" value="${esc(q.label)}" aria-label="소문항 이름">
          <select class="ptype" aria-label="채점 방식">${Object.entries(PTYPES).map(([k, v]) => `<option value="${k}" ${q.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <button type="button" class="btn ghost pup" aria-label="위로">↑</button><button type="button" class="btn ghost pdown" aria-label="아래로">↓</button>
          <button type="button" class="btn ghost danger pdel">삭제</button></div>
        <label class="pal">정답 (한 줄에 하나, 그중 하나와 맞으면 정답)</label>
        <textarea class="pans" spellcheck="false">${esc(q.answers.join('\n'))}</textarea>
        <div class="interp pint"></div>
        <div class="pcfg" data-for="numeric"><div class="two">
          <div><label>상대 오차 (%)</label><input type="number" class="prel" min="0" step="any" value="${fmtNum(n.relTol * 100)}"></div>
          <div><label>절대 오차</label><input type="number" class="pabs" min="0" step="any" value="${fmtNum(n.absTol)}"></div>
          <div><label>유효숫자 개수</label><input type="number" class="psf" min="1" step="1" value="${n.sigFigs || ''}" placeholder="비우면 검사 안 함"></div>
          <div><label>단위 (표시만)</label><input type="text" class="pun" value="${esc(n.unit)}" placeholder="예: g/mol"></div></div></div>
        <div class="pcfg" data-for="formula"><label>비교 기준</label><select class="pfm">${Object.entries(J.FORMULA_MODES).map(([k, v]) => `<option value="${k}" ${q.formula.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="pcfg" data-for="reaction"><label>계수 비교 기준</label><select class="prx">${Object.entries(J.REACTION_MODES).map(([k, v]) => `<option value="${k}" ${q.reaction.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="pcfg choice" data-for="text"><label><input type="checkbox" class="ptsp" ${q.text.ignoreSpace ? 'checked' : ''}> 띄어쓰기 무시</label> <label><input type="checkbox" class="ptcs" ${q.text.ignoreCase ? 'checked' : ''}> 영문 대소문자 무시</label></div>
        <div class="pcfg" data-for="choice"><div class="choice"><label><input type="checkbox" class="pcm" ${q.choice.multi ? 'checked' : ''}> 정답이 여러 개 (모두 골라야 정답, 정답 칸에 1,3처럼)</label></div><div class="two"><div><label>보기 개수</label><select class="pcc">${[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<option ${q.choice.count === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div></div>
          <label style="margin-top:6px">보기 문장 (한 줄에 하나, 비우면 번호만)</label><textarea class="pco">${esc(q.choice.options.join('\n').replace(/\n+$/, ''))}</textarea></div>
        <div class="pcfg" data-for="structure"><div class="choice"><label><input type="checkbox" class="pst" ${q.structure.stereo ? 'checked' : ''}> 입체 정보도 비교</label></div>
          <div class="row" style="margin-top:6px"><button type="button" class="btn ghost pdraw">구조 그리기</button><button type="button" class="btn ghost padd" hidden>그린 구조를 정답에 추가</button></div>
          <div class="pted sted" hidden></div><div class="stpv pstpv"></div></div>`;
      const $c = (sel) => card.querySelector(sel);
      let ted = null;
      const sync = () => {
        const t = $c('.ptype').value;
        card.querySelectorAll('.pcfg').forEach((d) => { d.hidden = d.dataset.for !== t; });
        $c('.pal').textContent = t === 'choice' ? '정답 번호 (예: 3)' : t === 'structure' ? '정답 SMILES (한 줄에 하나, 직접 쓰거나 아래에서 그려 추가)' : '정답 (한 줄에 하나, 그중 하나와 맞으면 정답)';
        $c('.pans').placeholder = { numeric: '예: 6.02e23 또는 6.02*10^23', formula: '예: H2SO4, SO4^{2-}', text: '예: 르 샤틀리에 원리', reaction: '예: 2H2 + O2 -> 2H2O', structure: '예: CC(=O)O', choice: '예: 3' }[t];
        check();
      };
      const check = () => {
        const t = $c('.ptype').value;
        const lines = $c('.pans').value.split('\n').map((x) => x.trim()).filter(Boolean);
        if (t === 'structure') { $c('.pstpv').innerHTML = lines.map((sm) => molSvg(sm, 130, 90, 'mol')).join(''); $c('.pint').innerHTML = ''; return; }
        if (t === 'text' || t === 'choice') { $c('.pint').innerHTML = ''; return; }
        $c('.pint').innerHTML = lines.map((l) => interpret(t, l)).join('<br>');
      };
      $c('.ptype').addEventListener('change', sync);
      $c('.pans').addEventListener('input', check);
      $c('.pint').after(fxBtn($c('.pint'), 'plain', () => $c('.pans'), () => $c('.ptype').value));
      $c('.pco').after(fxBtn($c('.pco'), 'tex', () => $c('.pco'), 'formula', '보기에 수식 넣기'));
      $c('.pdel').addEventListener('click', () => { card.remove(); relabel(); });
      $c('.pup').addEventListener('click', () => { if (card.previousElementSibling) card.parentNode.insertBefore(card, card.previousElementSibling); });
      $c('.pdown').addEventListener('click', () => { if (card.nextElementSibling) card.parentNode.insertBefore(card.nextElementSibling, card); });
      $c('.pdraw').addEventListener('click', () => {
        const box = $c('.pted');
        box.hidden = !box.hidden;
        $c('.padd').hidden = box.hidden;
        if (!box.hidden && !ted) ted = structEditor(box);
      });
      $c('.padd').addEventListener('click', () => {
        const v = ted && ted.getValue();
        if (!v) return;
        const ta = $c('.pans');
        ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + v;
        check();
      });
      card.read = () => ({
        label: $c('.plabel').value.trim(), type: $c('.ptype').value,
        answers: $c('.pans').value.split('\n').map((x) => x.trim()).filter(Boolean),
        numeric: { relTol: (+$c('.prel').value || 0) / 100, absTol: +$c('.pabs').value || 0, sigFigs: +$c('.psf').value || null, unit: $c('.pun').value.trim() },
        formula: { mode: $c('.pfm').value }, reaction: { mode: $c('.prx').value },
        text: { ignoreSpace: $c('.ptsp').checked, ignoreCase: $c('.ptcs').checked },
        choice: { count: +$c('.pcc').value, options: $c('.pco').value.split('\n').map((x) => x.trim()), multi: $c('.pcm').checked },
        structure: { stereo: $c('.pst').checked },
      });
      sync();
      return card;
    }
    const relabel = () => {}; // 이름은 작성자가 정한 대로 둔다
    const addPart = (q) => $('parts').append(partCard(q));
    (p.type === 'multi' && p.parts.length ? p.parts : []).forEach(addPart);
    $('addPart').addEventListener('click', () => {
      const k = $('parts').children.length;
      addPart(normalizePart({ type: 'numeric', numeric: { relTol: 0.01 } }, k));
      $('parts').lastElementChild.querySelector('.pans').focus();
    });
    const readParts = () => [...$('parts').children].map((c) => c.read());
    // 한 칸짜리 문제를 소문항으로 바꾸면, 지금까지 적은 정답을 첫 소문항으로 옮겨 온다
    let seededParts = p.type === 'multi';
    function seedParts() {
      if (seededParts || $('parts').children.length) { seededParts = true; return; }
      seededParts = true;
      const prev = current('single');
      addPart(normalizePart({ ...prev, type: prev.type }, 0));
      addPart(normalizePart({ type: 'numeric', numeric: { relTol: 0.01 } }, 1));
    }

    function syncType() {
      const t = type();
      const mt = t === 'multi';
      if (mt) seedParts();
      $('multicfg').hidden = !mt;
      $('tryfield').hidden = mt;
      $('numcfg').hidden = t !== 'numeric';
      $('formcfg').hidden = t !== 'formula';
      $('rxcfg').hidden = t !== 'reaction';
      $('stcfg').hidden = t !== 'structure';
      if (t === 'structure') sted();
      $('choicecfg').hidden = t !== 'choice';
      $('subjcfg').hidden = t === 'choice' || mt;
      $('ansfield').hidden = t === 'choice' || t === 'text' || t === 'structure' || mt;
      $('textcfg').hidden = t !== 'text';
      $('tryEd').hidden = t === 'text' || t === 'structure';
      $('tryText').hidden = t !== 'text';
      $('tryBtn').hidden = t === 'structure';
      $('kp').hidden = t === 'text' || t === 'structure' || mt;
      const em = t === 'choice' || t === 'text' || t === 'structure' || mt ? 'numeric' : t;
      ansEds.concat([tryEd]).forEach((e) => { if (e.mode !== em) e.setMode(em); });
      Keypad.sync();
    }
    document.querySelectorAll('input[name=ty],input[name=kd]').forEach((r) => r.addEventListener('change', syncType));
    const fillCans = () => {
      const cur = +$('cans').value || (p.type === 'choice' ? +p.answers[0] : 1);
      const n = +$('ccount').value;
      $('cans').innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${cur === i + 1 ? 'selected' : ''}>${J.CIRCLED[i]} ${i + 1}번</option>`).join('');
      const prevM = $('cansm').children.length ? new Set([...document.querySelectorAll('#cansm input:checked')].map((x) => +x.value))
        : new Set(p.type === 'choice' ? String(p.answers[0] || '').split(',').map(Number) : []);
      $('cansm').innerHTML = Array.from({ length: n }, (_, i) => `<label><input type="checkbox" value="${i + 1}" ${prevM.has(i + 1) ? 'checked' : ''}> ${J.CIRCLED[i]}</label>`).join('');
      $('cans').hidden = $('cmulti').checked;
      $('cansm').hidden = !$('cmulti').checked;
    };
    $('cmulti').addEventListener('change', fillCans);
    const fillOpts = () => {
      const prev = [...document.querySelectorAll('#opts input')].map((x) => x.value);
      const src = prev.length ? prev : p.choice.options;
      $('opts').innerHTML = Array.from({ length: +$('ccount').value }, (_, i) =>
        `<label class="optrow"><span class="cn">${J.CIRCLED[i]}</span><input type="text" value="${esc(src[i] || '')}" aria-label="보기 ${i + 1}" placeholder="보기 ${i + 1} 내용"></label>`).join('');
    };
    $('ccount').addEventListener('change', () => { fillCans(); fillOpts(); });
    fillCans();
    fillOpts();
    syncType();
    NaturalEditor.active = ansEds[0];
    Keypad.mount($('kp'));

    $('f').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const q = current();
      const errs = [];
      if (!q.title) errs.push('제목을 입력하세요.');
      if (q.type === 'multi') {
        if (!q.parts.length) errs.push('소문항을 하나 이상 추가하세요.');
        q.parts.forEach((pt) => {
          if (!pt.answers.length) errs.push(`${pt.label}: 정답을 하나 이상 입력하세요.`);
          pt.answers.forEach((a, i) => {
            try { if (pt.type === 'text') return; if (pt.type === 'structure') return J.structureKey(a, true); if (pt.type === 'reaction') return J.parseReaction(a); pt.type === 'formula' ? J.parseFormula(a) : pt.type === 'choice' ? (pt.choice.multi ? J.parseChoiceSet(a, pt.choice.count) : J.parseChoice(a, pt.choice.count)) : J.parseNumber(a); } catch (e) { errs.push(`${pt.label} 정답 ${i + 1}: ${e.message}`); }
          });
        });
      } else if (!q.answers.length) errs.push('정답을 하나 이상 입력하세요.');
      if (q.type !== 'multi') q.answers.forEach((a, i) => {
        try { if (q.type === 'text') return; if (q.type === 'structure') return J.structureKey(a, true); if (q.type === 'reaction') return J.parseReaction(a); q.type === 'formula' ? J.parseFormula(a) : q.type === 'choice' ? (q.choice.multi ? J.parseChoiceSet(a, q.choice.count) : J.parseChoice(a, q.choice.count)) : J.parseNumber(a); } catch (e) { errs.push(`정답 ${i + 1}: ${e.message}`); }
      });
      if (q.type === 'numeric' && !q.numeric.relTol && !q.numeric.absTol) {
        // 허용 오차 0도 허용하지만, 의도인지 알려 준다
        if (!$('msg').dataset.warned) { $('msg').dataset.warned = '1'; $('msg').textContent = '허용 오차가 0이면 정답과 정확히 같은 값만 맞습니다. 그대로 저장하려면 저장을 한 번 더 누르세요.'; return; }
      }
      if (errs.length) { $('msg').textContent = errs.join(' '); return; }
      if (!orig) q.id = db.nextPid++;
      const commit = () => {
        if (orig) db.problems[db.problems.findIndex((x) => x.id === orig.id)] = q;
        else db.problems.push(q);
        save();
        location.hash = 'p-' + q.id;
      };
      if (ON.on) {
        $('msg').className = 'sub'; $('msg').textContent = '서버에 저장하는 중…';
        q._keys = true; q._sol = true;
        saveOnline(q).then(commit).catch((e) => { $('msg').className = 'err'; $('msg').textContent = '저장 실패: ' + (e.message || e); });
        return;
      }
      commit();
    });
  }

  /* ───────── 화면: 오답 노트 ─────────
     한 번이라도 틀린 문제를 모으고, 분야·답 유형·티어·오답 종류별로 어디서 많이 틀리는지 보여 준다. */
  function viewWrong() {
    const rows = [];
    for (const p of db.problems) {
      const all = db.submissions.filter((x) => x.pid === p.id && !x.migrated);
      const wrong = all.filter((x) => x.verdict !== 'AC');
      if (!wrong.length) continue;
      rows.push({ p, all, wrong, solved: statsOf(p.id).solved, last: wrong[wrong.length - 1] });
    }
    const open = rows.filter((r) => !r.solved).sort((a, b) => b.last.at - a.last.at);
    const fixed = rows.filter((r) => r.solved).sort((a, b) => b.last.at - a.last.at);
    // 분야(소분류)별: 시도한 문제 수, 틀린 문제 수, 아직 못 푼 수, 제출 기준 오답률
    const tried = db.problems.filter((p) => db.submissions.some((x) => x.pid === p.id));
    const byTag = {};
    for (const p of tried) {
      const subs = db.submissions.filter((x) => x.pid === p.id && !x.migrated);
      const w = subs.filter((x) => x.verdict !== 'AC').length;
      const solved = statsOf(p.id).solved;
      for (const t of p.tags.filter((t) => !TX.isMajor(t))) {
        const o = (byTag[t] = byTag[t] || { t, probs: 0, wrongProbs: 0, open: 0, subs: 0, wsubs: 0 });
        o.probs++; o.subs += subs.length; o.wsubs += w;
        if (w) o.wrongProbs++;
        if (!solved) o.open++;
      }
    }
    const tagRows = Object.values(byTag).filter((o) => o.wsubs).sort((a, b) => b.open - a.open || b.wsubs / b.subs - a.wsubs / a.subs);
    // 답 유형별 오답(소문항은 칸마다 따로 센다)
    const byType = {};
    const kinds = { WA: 0, FORMAT: 0, SIGFIG: 0 };
    for (const r of rows) {
      for (const x of r.wrong) {
        kinds[x.verdict] = (kinds[x.verdict] || 0) + 1;
        if (r.p.type === 'multi') {
          if (Array.isArray(x.parts)) x.parts.forEach((v, i) => { if (v !== 'AC' && r.p.parts[i]) { const k = TYPE_LONG(r.p.parts[i]); byType[k] = (byType[k] || 0) + 1; } });
          else if (x.part != null && r.p.parts[x.part]) { const k = TYPE_LONG(r.p.parts[x.part]); byType[k] = (byType[k] || 0) + 1; }
        } else { const k = TYPE_LONG(r.p); byType[k] = (byType[k] || 0) + 1; }
      }
    }
    const byDiff = DIFFS.map((d) => ({ d, n: rows.filter((r) => r.p.difficulty === d.k && !r.solved).length })).filter((x) => x.n);
    const maxOf = (arr, f) => Math.max(1, ...arr.map(f));
    const bar = (v, max, cls = '') => `<span class="wbar ${cls}"><i style="width:${Math.round((v / max) * 100)}%"></i></span>`;
    const tips = [];
    const totalWrong = kinds.WA + kinds.FORMAT + kinds.SIGFIG;
    if (totalWrong) {
      if (kinds.SIGFIG / totalWrong >= 0.15) tips.push('유효숫자 오류가 많습니다. 답을 적기 전에 문제의 유효숫자를 확인하세요.');
      if (kinds.FORMAT / totalWrong >= 0.15) tips.push('형식 오류가 많습니다. 답안 칸 아래의 ‘해석’ 줄로 입력이 의도대로 읽혔는지 확인하세요.');
      const weak = tagRows.filter((o) => o.subs >= 3 && o.wsubs / o.subs >= 0.5).slice(0, 3).map((o) => o.t);
      if (weak.length) tips.push(`제출의 절반 이상을 틀린 분야: <b>${weak.map(esc).join(', ')}</b>. 이 분야의 연습 문제부터 다시 풀어 보세요.`);
    }
    const listHtml = (arr) => `<div class="scroll"><table><thead><tr><th class="n">번호</th><th>티어</th><th>제목</th><th class="n">틀린 횟수</th><th class="hide-s">마지막 오답</th><th class="hide-s">시각</th></tr></thead><tbody>
      ${arr.map((r) => `<tr><td class="n"><a href="#p-${r.p.id}">${r.p.id}</a></td><td>${diffBadge(r.p)}</td>
        <td><a href="#p-${r.p.id}">${esc(r.p.title)}</a> <span class="hide-s">${r.p.tags.filter((t) => !TX.isMajor(t)).map((t) => tagBtn(t)).join('')}</span></td>
        <td class="n">${r.wrong.length}</td><td class="ans hide-s">${subHtml(r.p, r.last)} <span class="v ${r.last.verdict}">${VERDICT[r.last.verdict]}</span></td><td class="hide-s">${fmtTime(r.last.at)}</td></tr>`).join('')}
      </tbody></table></div>`;
    view.innerHTML = `
      <h1>오답 노트</h1>
      <p class="sub">한 번이라도 틀린 문제 ${rows.length}개 · 아직 못 푼 문제 ${open.length}개 · 틀렸다가 맞힌 문제 ${fixed.length}개</p>
      ${rows.length ? `
      <div class="wgrid">
        <section class="wcard"><h2 class="sec">분야별</h2>
          <table class="wtbl"><thead><tr><th>분야</th><th class="n">못 푼 문제</th><th>제출 오답률</th></tr></thead><tbody>
          ${tagRows.map((o) => `<tr><td>${tagBtn(o.t)}</td><td class="n">${o.open}</td><td>${bar(o.wsubs, o.subs, 'r')} <span class="sub" style="margin:0">${pct(o.wsubs / o.subs)} (${o.wsubs}/${o.subs})</span></td></tr>`).join('')}
          </tbody></table></section>
        <section class="wcard"><h2 class="sec">답 유형별 오답</h2>
          ${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="wrow"><span>${esc(k)}</span>${bar(n, maxOf(Object.values(byType), (x) => x))}<b>${n}</b></div>`).join('')}
          <h2 class="sec">오답 종류</h2>
          ${Object.entries(kinds).filter(([, n]) => n).map(([k, n]) => `<div class="wrow"><span class="v ${k}">${VERDICT[k]}</span>${bar(n, totalWrong)}<b>${n}</b></div>`).join('')}
          ${byDiff.length ? `<h2 class="sec">티어별 못 푼 문제</h2>${byDiff.map((x) => `<div class="wrow">${diffLabel(x.d)}${bar(x.n, maxOf(byDiff, (y) => y.n))}<b>${x.n}</b></div>`).join('')}` : ''}
        </section>
      </div>
      ${tips.length ? `<div class="tips"><b>분석</b><ul>${tips.map((t) => `<li>${t}</li>`).join('')}</ul></div>` : ''}
      <h2 class="sec">아직 못 푼 문제 (${open.length})</h2>
      ${open.length ? listHtml(open) : '<p class="sub">모두 다시 맞혔습니다.</p>'}
      <h2 class="sec">틀렸다가 맞힌 문제 (${fixed.length})</h2>
      ${fixed.length ? listHtml(fixed) : '<p class="sub">아직 없습니다.</p>'}`
      : '<p class="sub">아직 틀린 문제가 없습니다. 문제를 풀다 틀리면 여기에 모입니다.</p>'}`;
  }
  const TYPE_LONG = (q) => (q.type === 'numeric' ? '수치' : q.type === 'formula' ? '화학식' : q.type === 'text' ? '단어·문장' : q.type === 'choice' ? (q.choice && q.choice.multi ? '객관식(모두 고르기)' : '객관식') : TYPE[q.type]);

  /* ───────── 화면: 데이터 (내보내기·가져오기) ───────── */

  function viewData() {
    const json = JSON.stringify(db, null, 2);
    view.innerHTML = `
      <h1>데이터</h1>
      <p class="sub">문제와 제출 기록은 이 브라우저의 저장소에만 있습니다. 다른 기기로 옮기거나 백업하려면 내보내기 하세요.</p>
      <h2>내보내기</h2>
      <div class="row"><button class="btn" id="copy" type="button">JSON 복사</button><button class="btn ghost" id="dl" type="button">파일로 저장</button>
        <button class="btn ghost" id="copyP" type="button">문제만 복사</button><button class="btn ghost" id="copyS" type="button" title="온라인 사이트의 데이터 화면에서 내 기록으로 가져올 때 씁니다">풀이 기록만 복사</button><span id="cmsg" class="ok" aria-live="polite"></span></div>
      <h2>가져오기</h2>
      <p class="sub">이 화면에서 내보낸 JSON, 또는 <code>{"problems":[...]}</code>나 문제 배열을 붙여 넣거나 파일을 고르세요.</p>
      <div class="row" style="margin-bottom:10px"><input type="file" id="file" accept=".json,application/json"></div>
      <textarea id="imp" placeholder='[{"title":"...", "type":"numeric", "statement":"...", "answers":["6.02×10^{23}"], "numeric":{"relTol":0.01}}]'></textarea>
      <div class="row" style="margin-top:10px">
        <button class="btn pri" id="merge" type="button">문제 추가</button>
        <button class="btn ghost danger" id="replace" type="button">전체 교체</button>
        <span id="imsg" aria-live="polite"></span></div>
      <h2>초기화</h2>
      <p class="sub">모든 문제와 제출을 지우고 예제 문제 ${SAMPLES.length}개로 되돌립니다.</p>
      <button class="btn ghost danger" id="reset" type="button">초기화</button>`;
    const $ = (s) => document.getElementById(s);
    const copy = async (text) => {
      try { await navigator.clipboard.writeText(text); $('cmsg').textContent = '복사했습니다.'; }
      catch (e) { $('imp').value = text; $('cmsg').textContent = '복사가 막혀 있어 아래 칸에 넣었습니다. 직접 복사하세요.'; }
    };
    $('copy').addEventListener('click', () => copy(json));
    $('copyP').addEventListener('click', () => copy(JSON.stringify({ problems: db.problems }, null, 2)));
    $('copyS').addEventListener('click', () => { const ids = new Set(db.submissions.map((x) => x.pid)); copy(JSON.stringify({ problems: db.problems.filter((p) => ids.has(p.id)).map((p) => ({ id: p.id, title: p.title })), submissions: db.submissions })); });
    $('dl').addEventListener('click', () => {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = `chem-oj-${fmtTime(Date.now()).slice(0, 10)}.json`;
        document.body.append(a); a.click(); a.remove();
        $('cmsg').textContent = '저장을 요청했습니다. 막힌 환경이면 JSON 복사를 쓰세요.';
      } catch (e) { $('cmsg').textContent = '이 환경에서는 파일 저장이 막혀 있습니다. JSON 복사를 쓰세요.'; }
    });
    $('file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) $('imp').value = await f.text(); });

    function parseImport() {
      let d;
      try { d = JSON.parse($('imp').value); } catch (e) { throw new Error('JSON 형식이 아닙니다: ' + e.message); }
      const problems = Array.isArray(d) ? d : d && Array.isArray(d.problems) ? d.problems : null;
      if (!problems) throw new Error('problems 배열을 찾지 못했습니다.');
      const bad = problems.findIndex((p) => !p || !p.title || !(p.answers || p.answer));
      if (bad >= 0) throw new Error(`${bad + 1}번째 문제에 title 또는 answers가 없습니다.`);
      return { d, problems };
    }
    const imsg = (t, ok) => { $('imsg').className = ok ? 'ok' : 'err'; $('imsg').textContent = t; };
    $('merge').addEventListener('click', () => {
      try {
        const { problems } = parseImport();
        problems.forEach((p) => db.problems.push(normalizeProblem({ ...p, id: db.nextPid++, createdAt: Date.now() })));
        save(); imsg(`${problems.length}문제를 ${db.nextPid - problems.length}번부터 추가했습니다.`, true);
      } catch (e) { imsg(e.message); }
    });
    const arm = (btn, label, fn) => btn.addEventListener('click', () => {
      if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = '한 번 더 누르면 실행'; return; }
      delete btn.dataset.armed; btn.textContent = label; fn();
    });
    arm($('replace'), '전체 교체', () => {
      try {
        const { d, problems } = parseImport();
        const ps = problems.map((p, i) => normalizeProblem({ ...p, id: Number.isInteger(p.id) ? p.id : 1000 + i }));
        const ids = new Set(ps.map((p) => p.id));
        if (ids.size !== ps.length) throw new Error('문제 번호가 겹칩니다.');
        const subs = Array.isArray(d.submissions) ? d.submissions.filter((s) => ids.has(s.pid) && VERDICT[s.verdict]) : [];
        db = { version: 1, problems: ps, submissions: subs,
          nextPid: Math.max(999, ...ps.map((p) => p.id)) + 1, nextSid: Math.max(0, ...subs.map((s) => s.id)) + 1 };
        save(); imsg(`${ps.length}문제, 제출 ${subs.length}건으로 교체했습니다.`, true);
      } catch (e) { imsg(e.message); }
    });
    arm($('reset'), '초기화', () => { db = seed(); importPacks(); save(); route(); });
  }

  /* ───────── 온라인 모드 (Supabase) ───────── */

  // 공개 정보만 남긴 문제(정답·해설 제외)와 정답 묶음으로 나눈다
  function splitProblem(q) {
    const data = JSON.parse(JSON.stringify(q));
    delete data.id; delete data.solution; delete data._sol; delete data._keys;
    data.answers = [];
    if (data.type === 'multi') data.parts = data.parts.map((x) => ({ ...x, answers: [] }));
    const answers = q.type === 'multi' ? q.parts.map((x) => x.answers) : q.answers;
    return { data, answers, solution: q.solution || '' };
  }
  async function pageAll(make) {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await make().range(i, i + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  async function refreshStats() {
    const { data } = await sb.rpc('problem_stats');
    ON.stats = new Map((data || []).map((r) => [Number(r.problem_id), { total: r.total, ac: r.ac }]));
  }
  async function loadMe() {
    ON.profile = null; ON.admin = false; db.submissions = [];
    if (!ON.user) return;
    const [{ data: prof }, { data: adm }, subs] = await Promise.all([
      sb.from('profiles').select('*').eq('id', ON.user.id).maybeSingle(),
      sb.rpc('is_admin'),
      pageAll(() => sb.from('submissions').select('id, problem_id, answer, verdict, parts, created_at').eq('user_id', ON.user.id).order('id')),
    ]);
    ON.profile = prof || null;
    ON.admin = !!adm;
    db.submissions = subs.map((r) => ({ id: r.id, pid: Number(r.problem_id), answer: r.answer, verdict: r.verdict, ...(r.parts ? { parts: r.parts } : {}), at: Date.parse(r.created_at) }));
  }
  async function loadProblems() {
    const rows = await pageAll(() => sb.from('problems').select('id, data').order('id'));
    db.problems = rows.map((r) => normalizeProblem({ ...r.data, id: Number(r.id) }));
    db.nextPid = Math.max(999, ...db.problems.map((p) => p.id)) + 1;
  }
  async function bootOnline() {
    view.innerHTML = '<p class="sub">서버에서 문제를 불러오는 중…</p>';
    try {
      const { data: { session } } = await sb.auth.getSession();
      ON.user = session ? session.user : null;
      await Promise.all([loadProblems(), refreshStats(), loadMe(), loadBooks(), loadAwards()]);
      ON.loaded = true;
    } catch (e) {
      view.innerHTML = `<h1>서버에 연결하지 못했습니다</h1><p class="err">${esc(e.message || e)}</p><p class="sub">잠시 뒤 새로 고침해 보세요.</p>`;
      return false;
    }
    let lastUid = ON.user ? ON.user.id : null;
    sb.auth.onAuthStateChange((ev, session) => {
      const uid = session ? session.user.id : null;
      if (uid === lastUid) return;
      lastUid = uid;
      ON.user = session ? session.user : null;
      setTimeout(async () => { await loadMe(); if (ON.user && !ON.profile) location.hash = 'login'; route(); }, 0);
    });
    return true;
  }
  async function gradeOnline(pid, answer) {
    const { data, error } = await sb.functions.invoke('grade', { body: { problem_id: pid, answer } });
    if (!error) return data;
    let msg = error.message || '서버 오류';
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* 본문 없음 */ }
    return { error: msg };
  }
  // 관리자: 문제 저장(공개 정보 + 정답)
  async function saveOnline(q) {
    const { data, answers, solution } = splitProblem(q);
    const r1 = await sb.from('problems').upsert({ id: q.id, data, updated_at: new Date().toISOString() });
    if (r1.error) throw r1.error;
    const r2 = await sb.from('problem_keys').upsert({ problem_id: q.id, answers, solution });
    if (r2.error) throw r2.error;
  }
  async function loadKeys(p) {
    const { data, error } = await sb.from('problem_keys').select('answers, solution').eq('problem_id', p.id).maybeSingle();
    if (error) throw error;
    if (data) {
      if (p.type === 'multi') p.parts.forEach((x, i) => { x.answers = (data.answers[i] || []).map(String); });
      else p.answers = (data.answers || []).map(String);
      p.solution = data.solution || ''; p._sol = true;
    }
    p._keys = true;
  }

  function authHtml() {
    if (!ON.on) return '';
    if (!ON.user) return '<a class="btn ghost authb" href="#login">로그인</a>';
    return `<a class="authb nick" href="${ON.profile ? '#user-' + ON.user.id : '#login'}" title="${ON.profile ? '마이페이지' : '내 계정'}">${ON.profile ? esc(ON.profile.nickname) : '닉네임 정하기'}${ON.admin ? '<span class="admtag">(관리자)</span>' : ''}</a>`;
  }

  function viewLogin() {
    if (!ON.on) { view.innerHTML = '<h1>로그인</h1><p class="sub">이 주소는 로컬 모드(이 브라우저에만 저장)라 로그인이 없습니다.</p>'; return; }
    if (ON.user) {
      view.innerHTML = `
        <h1>내 계정</h1>
        <p class="sub">${esc(ON.user.email || '')}${ON.admin ? ' · 관리자' : ''}</p>
        <form class="form" id="nf" novalidate style="max-width:420px">
          <div class="field"><label for="nick">닉네임 (2~20자, 랭킹에 보입니다)</label><input type="text" id="nick" maxlength="20" value="${esc(ON.profile ? ON.profile.nickname : '')}" required></div>
          <p id="msg" class="err" aria-live="polite"></p>
          <div class="row"><button class="btn pri" type="submit">${ON.profile ? '닉네임 바꾸기' : '닉네임 정하고 시작하기'}</button><button class="btn ghost" type="button" id="out">로그아웃</button></div>
        </form>`;
      document.getElementById('out').onclick = async () => { await sb.auth.signOut(); location.hash = 'problems'; };
      document.getElementById('nf').onsubmit = async (e) => {
        e.preventDefault();
        const nick = document.getElementById('nick').value.trim();
        const msg = document.getElementById('msg');
        if (nick.length < 2 || nick.length > 20) { msg.textContent = '닉네임은 2~20자로 정하세요.'; return; }
        const { error } = ON.profile
          ? await sb.from('profiles').update({ nickname: nick }).eq('id', ON.user.id)
          : await sb.from('profiles').insert({ id: ON.user.id, nickname: nick });
        if (error) { msg.textContent = /duplicate|unique/i.test(error.message) ? '이미 쓰는 닉네임입니다.' : error.message; return; }
        ON.profile = { id: ON.user.id, nickname: nick };
        drawMe();
        location.hash = 'problems';
      };
      return;
    }
    const up = location.hash === '#signup';
    view.innerHTML = up ? `
      <h1>회원가입</h1>
      <p class="sub">이메일 확인 후 로그인하면 닉네임을 정할 수 있습니다.</p>
      <form class="form" id="lf" novalidate style="max-width:420px">
        <div class="field"><label for="em">이메일</label><input type="email" id="em" autocomplete="email" required></div>
        <div class="field"><label for="pw">비밀번호 (6자 이상)</label><input type="password" id="pw" autocomplete="new-password" minlength="6" required></div>
        <div class="field"><label for="pw2">비밀번호 확인</label><input type="password" id="pw2" autocomplete="new-password" minlength="6" required></div>
        <p id="msg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">가입하기</button></div>
        <p class="sub">이미 계정이 있나요? <a href="#login">로그인</a></p>
      </form>` : `
      <h1>로그인</h1>
      <p class="sub">문제는 로그인 없이도 볼 수 있습니다. 제출·XP·랭킹에는 로그인이 필요합니다.</p>
      <form class="form" id="lf" novalidate style="max-width:420px">
        <div class="field"><label for="em">이메일</label><input type="email" id="em" autocomplete="email" required></div>
        <div class="field"><label for="pw">비밀번호</label><input type="password" id="pw" autocomplete="current-password" required></div>
        <p id="msg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">로그인</button></div>
        <p class="sub">계정이 없나요? <a href="#signup">회원가입</a></p>
      </form>`;
    const msg = document.getElementById('msg');
    const vals = () => ({ email: document.getElementById('em').value.trim(), password: document.getElementById('pw').value });
    // 메일 링크가 안 눌릴 때(스팸함 등): 메일의 인증 코드로 확인
    function otpBox(email) {
      if (document.getElementById('otpf')) return;
      const f = document.createElement('form');
      f.id = 'otpf'; f.className = 'form'; f.noValidate = true; f.style.maxWidth = '420px';
      f.innerHTML = `<h2>인증 코드로 확인</h2>
        <p class="sub">${esc(email)} 로 온 메일에 적힌 숫자 코드를 넣으세요. 메일이 안 보이면 스팸함도 확인하세요.</p>
        <div class="field"><label for="otp">인증 코드</label><input type="text" id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></div>
        <p id="omsg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">인증하기</button><button class="btn ghost" type="button" id="resend">메일 다시 보내기</button></div>`;
      document.getElementById('lf').after(f);
      const om = document.getElementById('omsg');
      f.onsubmit = async (e) => {
        e.preventDefault();
        const token = document.getElementById('otp').value.replace(/\s/g, '');
        if (!/^\d{6,10}$/.test(token)) { om.className = 'err'; om.textContent = '메일에 적힌 숫자 코드를 넣으세요.'; return; }
        const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
        if (error) { om.className = 'err'; om.textContent = /expired|invalid/i.test(error.message) ? '코드가 맞지 않거나 만료되었습니다. 메일 다시 보내기를 누르세요.' : error.message; return; }
        om.className = 'ok'; om.textContent = '인증되었습니다. 닉네임을 정하세요.';
      };
      document.getElementById('resend').onclick = async () => {
        const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + location.pathname + '#login' } });
        om.className = error ? 'err' : 'ok';
        om.textContent = error ? (/rate limit|seconds/i.test(error.message) ? '잠시 뒤 다시 누르세요(발송 간격 제한).' : error.message) : '메일을 다시 보냈습니다.';
      };
    }
    document.getElementById('lf').onsubmit = async (e) => {
      e.preventDefault();
      msg.className = 'err'; msg.textContent = '';
      const v = vals();
      if (!up) {
        const { error } = await sb.auth.signInWithPassword(v);
        if (error) {
          msg.textContent = /invalid/i.test(error.message) ? '이메일 또는 비밀번호가 맞지 않습니다.' : /confirm/i.test(error.message) ? '아직 이메일 인증 전입니다. 메일의 링크를 누르거나, 메일에 적힌 인증 코드를 아래에 넣으세요.' : error.message;
          if (/confirm/i.test(error.message)) otpBox(v.email);
        }
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(v.email)) { msg.textContent = '이메일 형식을 확인하세요.'; return; }
      if (v.password.length < 6) { msg.textContent = '비밀번호는 6자 이상으로 정하세요.'; return; }
      if (v.password !== document.getElementById('pw2').value) { msg.textContent = '비밀번호 확인이 일치하지 않습니다.'; return; }
      const { data, error } = await sb.auth.signUp({ ...v, options: { emailRedirectTo: location.origin + location.pathname + '#login' } });
      if (error) {
        msg.textContent = /already|registered/i.test(error.message) ? '이미 가입된 이메일입니다. 로그인하세요.'
          : /rate limit/i.test(error.message) ? '지금은 가입 확인 메일을 더 보낼 수 없습니다(메일 발송 한도 초과). 잠시 뒤(최대 1시간) 다시 시도하거나 관리자에게 알려 주세요.'
          : error.message;
        return;
      }
      msg.className = 'ok';
      msg.textContent = data.session ? '가입했습니다. 닉네임을 정하세요.' : '확인 메일을 보냈습니다. 메일의 링크를 누르거나, 메일에 적힌 인증 코드를 아래에 넣으세요.';
      if (!data.session) otpBox(v.email);
    };
  }

  async function viewRank() {
    view.innerHTML = '<h1>랭킹</h1><p class="sub">불러오는 중…</p>';
    if (!ON.on) { view.innerHTML = '<h1>랭킹</h1><p class="sub">랭킹은 온라인(로그인) 버전에서만 볼 수 있습니다.</p>'; return; }
    const [{ data, error }, { data: adm }, { data: pics }] = await Promise.all([
      sb.rpc('ranking', { lim: 200 }),
      sb.rpc('admin_ids'),
      sb.from('profiles').select('id, avatar'),
    ]);
    const admins = new Set(adm || []);
    const ava = new Map((pics || []).map((p) => [p.id, p.avatar || '']));
    if (location.hash !== '#rank') return;
    if (error) { view.innerHTML = `<h1>랭킹</h1><p class="err">${esc(error.message)}</p>`; return; }
    const me = ON.user && ON.user.id;
    view.innerHTML = `
      <h1>랭킹</h1>
      <p class="sub">처음 맞힌 문제의 티어 XP 합으로 순위를 매깁니다. 같으면 푼 문제 수, 그다음 가입 순서.</p>
      <div class="scroll"><table class="rank"><thead><tr><th class="n">순위</th><th class="avh"></th><th>닉네임</th><th class="n">Lv</th><th class="n">XP</th><th class="n">푼 문제</th></tr></thead><tbody>
      ${(data || []).map((r, i) => `<tr class="${r.user_id === me ? 'solved' : ''}"><td class="n">${i + 1}</td><td class="avh"><a href="#user-${r.user_id}" tabindex="-1" aria-hidden="true">${avaHtml(ava.get(r.user_id), r.nickname)}</a></td><td><a href="#user-${r.user_id}">${esc(r.nickname)}</a>${admins.has(r.user_id) ? '<span class="admtag">(관리자)</span>' : ''}${r.user_id === me ? ' <span class="badge AC">나</span>' : ''}</td><td class="n">${levelInfo(r.xp).L}</td><td class="n">${r.xp}</td><td class="n">${r.solved}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  // 관리자 데이터 화면: 문제 JSON(팩) 올리기. 같은 제목이 있으면 그 번호에 덮어쓴다(제출 기록 유지)
  function viewDataOnline() {
    const packs = window.NOJ_PACKS || [];
    view.innerHTML = `
      <h1>데이터 (관리자)</h1>
      <p class="sub">서버에 문제 ${db.problems.length}개가 있습니다.</p>
      <h2>문제 올리기</h2>
      <p class="sub">문제 JSON 파일(<code>noj-seed.json</code> 또는 <code>{"problems":[…]}</code>, 문제 배열)을 고르세요. 제목이 같은 문제는 같은 번호에 덮어씁니다. 정답·해설은 관리자만 읽을 수 있는 표에 따로 저장됩니다.</p>
      <div class="row"><input type="file" id="file" accept=".json,application/json">${packs.length ? `<button class="btn ghost" id="packs" type="button">이 사이트에 들어 있는 팩 ${packs.length}개 올리기</button>` : ''}</div>
      <p id="pmsg" class="sub" aria-live="polite"></p>
      <h2>문제 내보내기</h2>
      <div class="row"><button class="btn ghost" id="exp" type="button">정답 포함 JSON 복사</button><span id="emsg" class="ok"></span></div>
      <h2>내 풀이 기록 가져오기 (로컬 버전에서)</h2>
      <p class="sub">로컬 버전(아티팩트)의 <b>데이터 → JSON 복사</b>로 복사한 내용을 아래에 붙여 넣거나, <b>파일로 저장</b>한 파일을 고르세요. 문제는 <b>제목</b>으로 맞춰 지금 로그인한 계정의 기록으로 옮깁니다. 같은 기록을 두 번 가져와도 겹치지 않습니다.</p>
      <textarea id="imptxt" rows="4" placeholder='{"version":1, "problems":[…], "submissions":[…]}' style="width:100%"></textarea>
      <div class="row"><button class="btn pri" id="impgo" type="button">붙여 넣은 기록 가져오기</button><input type="file" id="impfile" accept=".json,application/json"></div>
      <p id="imsg" class="sub" aria-live="polite"></p>`;
    const pmsg = document.getElementById('pmsg');
    const imsg = document.getElementById('imsg');
    async function importSubs(text) {
      const j = JSON.parse(text);
      if (!Array.isArray(j.submissions) || !Array.isArray(j.problems)) throw new Error('submissions·problems가 든 로컬 데이터(JSON 복사 결과)가 아닙니다.');
      const title = new Map(j.problems.map((p) => [Number(p.id), p.title]));
      const server = new Map(db.problems.map((p) => [p.title, p.id]));
      const have = new Set(db.submissions.map((x) => x.pid + '@' + x.at));
      const ok = new Set(['AC', 'WA', 'SIGFIG', 'FORMAT']);
      let miss = 0, dup = 0;
      const rows = [];
      for (const x of j.submissions) {
        if (x.part != null || !ok.has(x.verdict)) continue;
        const pid = server.get(title.get(Number(x.pid)));
        if (pid == null) { miss++; continue; }
        const at = Number(x.at) || Date.now();
        if (have.has(pid + '@' + at)) { dup++; continue; }
        have.add(pid + '@' + at);
        rows.push({ user_id: ON.user.id, problem_id: pid, answer: x.answer ?? '', verdict: x.verdict, parts: Array.isArray(x.parts) ? x.parts.map((v) => (typeof v === 'string' ? v : v && v.verdict)) : null, created_at: new Date(at).toISOString() });
      }
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await sb.from('submissions').insert(rows.slice(i, i + 500));
        if (error) throw error;
        imsg.textContent = `가져오는 중… ${Math.min(i + 500, rows.length)}/${rows.length}`;
      }
      await loadMe(); await refreshStats(); drawMe();
      const solved = new Set(rows.filter((r) => r.verdict === 'AC').map((r) => r.problem_id)).size;
      imsg.className = 'ok';
      imsg.textContent = `제출 ${rows.length}건을 가져왔습니다(맞힌 문제 ${solved}개).${dup ? ` 이미 있던 ${dup}건은 건너뛰었습니다.` : ''}${miss ? ` 서버에 같은 제목의 문제가 없어 ${miss}건은 옮기지 못했습니다.` : ''}`;
    }
    const runImp = (t) => { imsg.className = 'sub'; importSubs(t).catch((e) => { imsg.className = 'err'; imsg.textContent = '실패: ' + (e.message || e); }); };
    document.getElementById('impgo').onclick = () => runImp(document.getElementById('imptxt').value);
    document.getElementById('impfile').onchange = async (e) => { const f = e.target.files[0]; if (f) runImp(await f.text()); };
    async function upload(list) {
      let done = 0;
      const items = list.map((raw) => {
        const same = db.problems.find((x) => x.title === raw.title);
        const q = normalizeProblem({ ...raw, id: same ? same.id : db.nextPid++, createdAt: Date.now() });
        return { q, ...splitProblem(q) };
      });
      for (let i = 0; i < items.length; i += 200) {
        const chunk = items.slice(i, i + 200);
        const r1 = await sb.from('problems').upsert(chunk.map((x) => ({ id: x.q.id, data: x.data, updated_at: new Date().toISOString() })));
        if (r1.error) throw r1.error;
        const r2 = await sb.from('problem_keys').upsert(chunk.map((x) => ({ problem_id: x.q.id, answers: x.answers, solution: x.solution })));
        if (r2.error) throw r2.error;
        done += chunk.length;
        pmsg.textContent = `올리는 중… ${done}/${items.length}`;
      }
      await loadProblems();
      pmsg.textContent = `${items.length}문제를 올렸습니다. 서버의 문제는 이제 ${db.problems.length}개입니다.`;
    }
    const run = (list) => upload(list).catch((e) => { pmsg.textContent = '실패: ' + (e.message || e); });
    document.getElementById('file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        const list = Array.isArray(j) ? j : Array.isArray(j.problems) ? j.problems : Array.isArray(j.packs) ? j.packs.flatMap((p) => p.problems) : null;
        if (!list) throw new Error('문제 목록을 찾지 못했습니다.');
        run(list);
      } catch (err) { pmsg.textContent = '파일을 읽지 못했습니다: ' + err.message; }
    };
    const pb = document.getElementById('packs');
    if (pb) pb.onclick = () => run(packs.flatMap((p) => p.problems));
    document.getElementById('exp').onclick = async () => {
      const em = document.getElementById('emsg');
      em.textContent = '정답을 불러오는 중…';
      try {
        const keys = await pageAll(() => sb.from('problem_keys').select('problem_id, answers, solution').order('problem_id'));
        const km = new Map(keys.map((k) => [Number(k.problem_id), k]));
        const full = db.problems.map((p) => { const q = JSON.parse(JSON.stringify(p)); const k = km.get(p.id); if (k) { if (q.type === 'multi') q.parts.forEach((x, i) => { x.answers = k.answers[i] || []; }); else q.answers = k.answers; q.solution = k.solution; } delete q._sol; delete q._keys; return q; });
        await navigator.clipboard.writeText(JSON.stringify({ problems: full }, null, 1));
        em.textContent = `${full.length}문제를 복사했습니다.`;
      } catch (e) { em.textContent = '실패: ' + (e.message || e); }
    };
  }

  /* ───────── 라우팅 ───────── */

  let viewKeys = null;
  /* 마이페이지(백준식): 요약 · 잔디 달력 · 티어/분야 분포 · 맞은/못 푼 문제 번호 */
  // rows: [{ pid, first (처음 맞힌 시각 ms | null), tries, acs }]
  function rowsFromSubs(subs) {
    const m = new Map();
    for (const s of subs) {
      if (s.part != null) continue;
      const r = m.get(s.pid) || { pid: s.pid, first: null, tries: 0, acs: 0 };
      if (!s.migrated) r.tries++;
      if (s.verdict === 'AC') { r.acs++; if (r.first == null || s.at < r.first) r.first = s.at; }
      m.set(s.pid, r);
    }
    return [...m.values()];
  }
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function streaks(days) {
    // days: Set of 'YYYY-MM-DD' (푼 날). 현재 연속은 오늘 또는 어제까지 이어진 경우만 센다
    const keys = [...days].sort();
    let best = 0, run = 0, prev = null;
    for (const k of keys) {
      const t = new Date(k + 'T00:00:00').getTime();
      run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
      best = Math.max(best, run); prev = t;
    }
    let cur = 0;
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d))) { cur++; d.setDate(d.getDate() - 1); }
    return { cur, best };
  }
  function grassHtml(perDay) {
    const end = new Date(); end.setHours(0, 0, 0, 0);
    const start = new Date(end); start.setDate(start.getDate() - 364 - start.getDay()); // 일요일부터
    const lvl = (n) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);
    let cols = '', months = '', lastM = -1, w = 0;
    for (const d = new Date(start); d <= end; w++) {
      let cells = '';
      if (d.getMonth() !== lastM && d.getDate() <= 7) { months += `<span style="grid-column:${w + 1}">${d.getMonth() + 1}월</span>`; lastM = d.getMonth(); }
      for (let i = 0; i < 7; i++, d.setDate(d.getDate() + 1)) {
        if (d > end) { cells += '<i class="g-x"></i>'; continue; }
        const k = dayKey(d), n = perDay.get(k) || 0;
        cells += `<i class="g${lvl(n)}" title="${k} · ${n ? n + '문제 해결' : '해결 없음'}"></i>`;
      }
      cols += `<div class="gcol">${cells}</div>`;
    }
    return `<div class="grass scroll"><div class="gmon" style="grid-template-columns:repeat(${w},1fr)">${months}</div><div class="gbody">${cols}</div></div>
      <div class="glegend">적음 <i class="g0"></i><i class="g1"></i><i class="g2"></i><i class="g3"></i><i class="g4"></i> 많음</div>`;
  }

  /* ───────── 마이페이지 꾸미기: 배경 그림과 상태 메시지 ───────── */
  // 색은 남이 보는 화면에 그대로 들어가므로, 안전한 꼴만 허용한다
  function safeColor(c) {
    const v = String(c || '').trim();
    return /^#[0-9a-f]{3}$|^#[0-9a-f]{6}$|^[a-z]{3,20}$/i.test(v) ? v : '';
  }
  const STATUS_COLORS = ['', '#dd4124', '#e67e22', '#009874', '#0076c0', '#6f42c1', '#d6336c', '#555555'];
  // 동그란 프로필 사진. 사진이 없으면 닉네임 첫 글자를 보여 준다
  function avaHtml(url, name, cls) {
    const n = String(name || '?').trim();
    const ini = n ? [...n][0] : '?';
    const k = 'ava' + (cls ? ' ' + cls : '');
    return url
      ? `<span class="${k}"><img src="${esc(url)}" alt=""></span>`
      : `<span class="${k} noimg" data-i="${esc(ini)}">${esc(ini)}</span>`;
  }
  function decoFormHtml(d) {
    return `<div class="udec" id="udec" hidden>
      <div class="field"><span class="lbl">프로필 사진</span>
        <div class="row"><span id="dcavpv">${avaHtml(d.avatar, d.name, 'big')}</span>
          <button type="button" class="btn ghost" id="dcav">사진 고르기</button>
          <input type="file" id="dcavfile" accept="image/*" hidden>
          <button type="button" class="btn ghost" id="dcavdel"${d.avatar ? '' : ' hidden'}>사진 지우기</button>
          <span class="sub" id="dcavmsg">정사각형에 가까운 그림이 좋습니다. 랭킹에도 함께 보입니다.</span></div></div>
      <div class="field"><span class="lbl">배경 그림</span>
        <div class="row"><button type="button" class="btn ghost" id="dcup">그림 고르기</button>
          <input type="file" id="dcfile" accept="image/*" hidden>
          <button type="button" class="btn ghost" id="dcdel"${d.banner ? '' : ' hidden'}>배경 지우기</button>
          <span class="sub" id="dcmsg">가로로 넓은 그림이 잘 어울립니다.</span></div></div>
      <div class="field"><label for="dcst">상태 메시지 <span class="sub" style="font-weight:400">(이름 아래에 보입니다 · 80자까지)</span></label>
        <input type="text" id="dcst" maxlength="80" value="${esc(d.status)}" placeholder="예: 유기화학 정복 중">
        <div class="row dcrow">
          <span class="sub">색</span>
          ${STATUS_COLORS.map((c) => `<button type="button" class="dcsw ${safeColor(d.color) === c || (!safeColor(d.color) && !c) ? 'on' : ''}" data-c="${c}" style="${c ? `background:${c}` : ''}" title="${c || '기본색'}">${c ? '' : '기본'}</button>`).join('')}
          <input type="color" id="dccol" value="${safeColor(d.color) && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#0076c0'}" aria-label="색 직접 고르기">
        </div>
        <p class="ustatus" id="dcpv">${esc(d.status) || '미리보기'}</p></div>
      <div class="row"><button type="button" class="btn pri" id="dcsave">저장</button>
        <button type="button" class="btn ghost" id="dcclose">닫기</button><span class="msg" id="dcout"></span></div>
    </div>`;
  }
  function wireDeco(d, redraw) {
    const $ = (x) => document.getElementById(x);
    const box = $('udec'), open = $('udeco');
    if (!box || !open) return;
    const cur = { banner: d.banner, status: d.status, color: safeColor(d.color), avatar: d.avatar || '' };
    open.addEventListener('click', () => { box.hidden = !box.hidden; if (!box.hidden) $('dcst').focus(); });
    $('dcclose').addEventListener('click', () => { box.hidden = true; });
    const pv = () => {
      const t = $('dcst').value.trim();
      $('dcpv').textContent = t || '미리보기';
      $('dcpv').style.color = cur.color || '';
      $('dcpv').classList.toggle('empty', !t);
    };
    $('dcst').addEventListener('input', pv);
    box.querySelectorAll('.dcsw').forEach((b) => { b.onclick = () => {
      cur.color = safeColor(b.dataset.c);
      box.querySelectorAll('.dcsw').forEach((x) => x.classList.toggle('on', x === b));
      pv();
    }; });
    $('dccol').addEventListener('input', () => {
      cur.color = safeColor($('dccol').value);
      box.querySelectorAll('.dcsw').forEach((x) => x.classList.remove('on'));
      pv();
    });
    pv();
    const avaPv = () => { $('dcavpv').innerHTML = avaHtml(cur.avatar, d.name, 'big'); $('dcavdel').hidden = !cur.avatar; };
    $('dcav').addEventListener('click', () => $('dcavfile').click());
    $('dcavfile').addEventListener('change', async () => {
      const f = $('dcavfile').files && $('dcavfile').files[0];
      $('dcavfile').value = '';
      if (!f) return;
      const m = $('dcavmsg');
      m.className = 'sub'; m.textContent = '올리는 중…';
      try {
        cur.avatar = await uploadImage(f, { bucket: 'profile-images', dir: ON.user ? ON.user.id : 'local', maxW: 320, sql: 'profile.sql' });
        avaPv();
        m.textContent = '올렸습니다. 저장을 누르면 반영됩니다.';
      } catch (e) { m.className = 'err'; m.textContent = e.message || String(e); }
    });
    $('dcavdel').addEventListener('click', () => {
      cur.avatar = ''; avaPv();
      $('dcavmsg').className = 'sub'; $('dcavmsg').textContent = '사진을 지웁니다. 저장을 누르세요.';
    });
    $('dcup').addEventListener('click', () => $('dcfile').click());
    $('dcfile').addEventListener('change', async () => {
      const f = $('dcfile').files && $('dcfile').files[0];
      $('dcfile').value = '';
      if (!f) return;
      const msg = $('dcmsg');
      msg.className = 'sub'; msg.textContent = '올리는 중…';
      try {
        cur.banner = await uploadImage(f, { bucket: 'profile-images', dir: ON.user ? ON.user.id : 'local', maxW: 1600, sql: 'profile.sql' });
        $('dcdel').hidden = false;
        msg.textContent = '올렸습니다. 저장을 누르면 반영됩니다.';
      } catch (e) { msg.className = 'err'; msg.textContent = e.message || String(e); }
    });
    $('dcdel').addEventListener('click', () => { cur.banner = ''; $('dcdel').hidden = true; $('dcmsg').className = 'sub'; $('dcmsg').textContent = '배경을 지웁니다. 저장을 누르세요.'; });
    $('dcsave').addEventListener('click', async () => {
      const out = $('dcout');
      const row = { avatar: cur.avatar || '', banner: cur.banner || '', status: $('dcst').value.trim().slice(0, 80), status_color: cur.color || '' };
      out.className = 'msg'; out.textContent = '저장하는 중…';
      if (ON.on) {
        const { error } = await sb.from('profiles').update(row).eq('id', ON.user.id);
        if (error) {
          out.className = 'err';
          out.textContent = /column|schema cache/i.test(error.message) ? '프로필 칸이 아직 없습니다. profile.sql을 한 번 실행하세요.' : '저장 실패: ' + error.message;
          return;
        }
        if (ON.profile) Object.assign(ON.profile, row);
      } else {
        db.me = { avatar: row.avatar, banner: row.banner, status: row.status, color: row.status_color };
        save();
      }
      redraw();
    });
  }

  async function viewUser(uid) {
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    let name = '내 기록', rows, rank = null, isMe = true, isAdm = false;
    let deco = { avatar: '', banner: '', status: '', color: '', name: '' };
    let aIds = [];
    if (ON.on) {
      if (uid === 'me') { if (!ON.user) { location.hash = 'login'; return; } uid = ON.user.id; }
      isMe = !!ON.user && ON.user.id === uid;
      const [{ data: prof }, { data: sol, error }, { data: rk }, { data: adm }, aw] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
        sb.rpc('user_solved', { uid }),
        sb.rpc('ranking', { lim: 1000 }),
        sb.rpc('admin_ids'),
        sb.from('user_awards').select('award_id').eq('user_id', uid),
      ]);
      aIds = (((aw && aw.data) || [])).map((r) => Number(r.award_id));
      if (location.hash !== here) return;
      if (error) { view.innerHTML = `<h1>마이페이지</h1><p class="err">${esc(error.message)}</p>`; return; }
      if (!prof) { view.innerHTML = '<h1>사용자를 찾을 수 없습니다</h1><p><a href="#rank">랭킹으로</a></p>'; return; }
      name = prof.nickname;
      deco = { avatar: prof.avatar || '', banner: prof.banner || '', status: prof.status || '', color: prof.status_color || '', name: prof.nickname };
      isAdm = (adm || []).includes(uid);
      rows = (sol || []).map((r) => ({ pid: Number(r.problem_id), first: r.first_ac ? Date.parse(r.first_ac) : null, tries: r.tries, acs: r.acs }));
      const i = (rk || []).findIndex((r) => r.user_id === uid);
      if (i >= 0) rank = i + 1;
    } else { rows = rowsFromSubs(db.submissions); deco = { ...deco, ...(db.me || {}), name: name }; aIds = myAwardIds(); }
    const byId = new Map(db.problems.map((p) => [p.id, p]));
    rows = rows.filter((r) => byId.has(r.pid));
    const solved = rows.filter((r) => r.first != null).sort((a, b) => a.pid - b.pid);
    const failed = rows.filter((r) => r.first == null).sort((a, b) => a.pid - b.pid);
    const solvedSet = new Set(solved.map((r) => r.pid));
    const bonus = bookBonus(solvedSet) + awardBonus(aIds);
    const xp = solved.reduce((s, r) => s + diffOf(byId.get(r.pid)).xp, 0) + bonus;
    const v = levelInfo(xp);
    const tries = rows.reduce((s, r) => s + r.tries, 0), acs = rows.reduce((s, r) => s + r.acs, 0);
    const perDay = new Map();
    for (const r of solved) { const k = dayKey(r.first); perDay.set(k, (perDay.get(k) || 0) + 1); }
    const st = streaks(new Set(perDay.keys()));
    const yearAgo = Date.now() - 365 * 864e5;
    const inYear = solved.filter((r) => r.first >= yearAgo).length;
    // 티어 분포
    const tierRows = DIFFS.map((d) => {
      const all = db.problems.filter((p) => diffOf(p).k === d.k).length;
      const got = solved.filter((r) => diffOf(byId.get(r.pid)).k === d.k).length;
      return `<tr><td>${diffLabel(d)}</td><td class="n">${got}</td><td class="n sub">/ ${all}</td><td class="barc"><div class="pbar"><i class="${d.c}" style="width:${all ? (got / all) * 100 : 0}%"></i></div></td><td class="n">${got * d.xp} XP</td></tr>`;
    }).join('');
    // 분야 분포(대분류 → 소분류)
    const cnt = new Map();
    for (const r of solved) for (const t of byId.get(r.pid).tags) cnt.set(t, (cnt.get(t) || 0) + 1);
    const majors = Object.keys(TX.TAXO);
    const maxSub = Math.max(1, ...[...cnt].filter(([t]) => !TX.isMajor(t)).map(([, n]) => n));
    const fieldHtml = majors.map((M) => {
      const subs = TX.TAXO[M].map((t) => [t, cnt.get(t) || 0]);
      return `<div class="fld"><div class="fldh"><b>${esc(M)}</b><span class="sub">${cnt.get(M) || 0}문제</span></div>
        ${subs.map(([t, n]) => `<div class="fldr"><button type="button" class="tag" data-tag="${esc(t)}">${esc(t)}</button><div class="pbar"><i style="width:${(n / maxSub) * 100}%"></i></div><span class="n">${n}</span></div>`).join('')}</div>`;
    }).join('');
    const pidLink = (r) => { const p = byId.get(r.pid); const d = diffOf(p); return `<a class="pidl ${r.first != null ? 'okl' : 'nol'}" href="#p-${p.id}" title="${esc(p.title)} · ${d.name}${r.first != null ? ' · ' + dayKey(r.first) + ' 해결' : ' · 시도 ' + r.tries + '회'}"><span class="dot ${d.c}"></span>${p.id}</a>`; };
    const canDeco = isMe && (!ON.on || !!ON.profile);
    view.innerHTML = `
      ${deco.banner ? `<div class="ubanner"><img src="${esc(deco.banner)}" alt=""></div>` : ''}
      <div class="uhead">
        ${avaHtml(deco.avatar, name, 'big')}
        <div><h1>${esc(name)}${isAdm ? '<span class="admtag">(관리자)</span>' : ''}${isMe && ON.on ? ' <span class="badge AC">나</span>' : ''}</h1>
          ${deco.status ? `<p class="ustatus"${safeColor(deco.color) ? ` style="color:${safeColor(deco.color)}"` : ''}>${esc(deco.status)}</p>` : ''}
          <p class="sub">${ON.on ? (rank ? `랭킹 ${rank}위 · ` : '') : '이 브라우저의 기록 · '}Lv ${v.L} · ${xp} XP${bonus ? ` <span class="okx">(배지 +${bonus})</span>` : ''}</p></div>
        <div class="row">${canDeco ? '<button type="button" class="btn ghost" id="udeco">프로필 꾸미기</button>' : ''}${isMe && ON.on ? '<a class="btn ghost" href="#login">계정 설정</a>' : ''}</div>
      </div>
      ${canDeco ? decoFormHtml(deco) : ''}
      <div class="ustats">
        <div><b>${solved.length}</b><span>맞은 문제</span></div>
        <div><b>${failed.length}</b><span>시도했지만 못 푼 문제</span></div>
        <div><b>${tries}</b><span>제출</span></div>
        <div><b>${tries ? Math.round((acs / tries) * 1000) / 10 : 0}%</b><span>정답 비율</span></div>
        <div><b>${st.cur}일</b><span>현재 연속 해결</span></div>
        <div><b>${st.best}일</b><span>최장 연속 해결</span></div>
      </div>
      <div class="xpbar big" title="다음 레벨까지 ${v.hi - v.xp} XP"><i style="width:${Math.round(v.frac * 100)}%"></i></div>
      <h2>문제 해결 달력 <span class="sub">최근 1년 ${inYear}문제</span></h2>
      ${grassHtml(perDay)}
      <div class="ucols">
        <section><h2>티어별</h2><div class="scroll"><table class="tiers"><tbody>${tierRows}</tbody></table></div></section>
        <section><h2>분야별</h2><div class="fields">${fieldHtml}</div></section>
      </div>
      <h2>맞은 문제 <span class="sub">${solved.length}</span></h2>
      <div class="pids">${solved.map(pidLink).join('') || '<p class="sub">아직 없습니다.</p>'}</div>
      <h2>시도했지만 맞지 못한 문제 <span class="sub">${failed.length}</span></h2>
      <div class="pids">${failed.map(pidLink).join('') || '<p class="sub">없습니다.</p>'}</div>
      ${badgeHtml(solvedSet, aIds)}`;
    if (canDeco) wireDeco(deco, () => viewUser(uid));
    const g = view.querySelector('.grass'); if (g) g.scrollLeft = g.scrollWidth; // 좁은 화면에서는 최근 날짜부터 보이게
  }


  /* ───────── 게시판: 자유 글·건의, 잠금글(글쓴이+관리자), 관리자 공지 ───────── */
  const BOARD = { kind: '', page: 0, per: 20 };
  const BKIND = { free: '자유', ask: '건의' };
  const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
  const when = (t) => {
    const d = new Date(t), now = Date.now(), gap = now - d.getTime();
    if (gap < 6e4) return '방금';
    if (gap < 36e5) return Math.floor(gap / 6e4) + '분 전';
    if (gap < 864e5 && d.getDate() === new Date().getDate()) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return dayKey(d.getTime());
  };
  const canWrite = () => ON.user && ON.profile;
  const armBtn = (btn, label, fn) => btn.addEventListener('click', () => {
    if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.textContent = '한 번 더 누르면 삭제'; return; }
    delete btn.dataset.armed; btn.textContent = label; fn();
  });
  function boardGuard(title) {
    if (!ON.on) { view.innerHTML = `<h1>${title}</h1><p class="sub">게시판은 온라인(로그인) 버전에서만 쓸 수 있습니다. 이 주소는 로컬 모드입니다.</p>`; return false; }
    return true;
  }

  async function viewBoard() {
    if (!boardGuard('게시판')) return;
    const tabs = [['', '전체'], ['free', '자유'], ['ask', '건의']].map(([k, n]) =>
      `<button type="button" class="pg ${BOARD.kind === k ? 'on' : ''}" data-k="${k}">${n}</button>`).join('');
    view.innerHTML = `<h1>게시판</h1>
      <p class="sub">자유롭게 글을 쓰거나 관리자에게 건의할 수 있습니다. 글을 쓸 때 <b>잠금</b>을 걸면 글쓴이와 관리자만 볼 수 있습니다.</p>
      <div class="row bdbar"><nav class="pager" aria-label="분류">${tabs}</nav>
        ${canWrite() ? '<a class="btn pri" href="#board-new">글쓰기</a>' : `<a class="btn ghost" href="#login">${ON.user ? '닉네임 정하기' : '로그인'} 후 글쓰기</a>`}</div>
      <div id="blist"><p class="sub">불러오는 중…</p></div>`;
    view.querySelectorAll('.bdbar .pg').forEach((b) => { b.onclick = () => { BOARD.kind = b.dataset.k; BOARD.page = 0; viewBoard(); }; });
    const here = location.hash;
    const kind = BOARD.kind || null;
    const [{ data, error }, { data: cnt }] = await Promise.all([
      sb.rpc('board_list', { kind_in: kind, lim: BOARD.per, off: BOARD.page * BOARD.per }),
      sb.rpc('board_count', { kind_in: kind }),
    ]);
    if (location.hash !== here) return;
    const box = document.getElementById('blist');
    if (!box) return;
    if (error) { box.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
    const rows = data || [];
    if (!rows.length) { box.innerHTML = '<p class="sub">아직 글이 없습니다. 첫 글을 남겨 보세요.</p>'; return; }
    const pages = Math.max(1, Math.ceil((cnt || rows.length) / BOARD.per));
    box.innerHTML = `<div class="scroll"><table class="board"><thead><tr>
        <th class="n">번호</th><th>제목</th><th>글쓴이</th><th class="n hide-s">날짜</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="${r.notice ? 'notice' : ''}">
        <td class="n">${r.notice ? '<span class="badge AC">공지</span>' : r.id}</td>
        <td><span class="kindb">${BKIND[r.kind] || ''}</span> <a href="#board-${r.id}">${r.locked ? '🔒 ' : ''}${esc(r.title)}</a>${r.comments ? ` <span class="cmtn">[${r.comments}]</span>` : ''}</td>
        <td>${r.nickname ? `<a href="#user-${r.author}">${esc(r.nickname)}</a>` : '(탈퇴)'}</td>
        <td class="n hide-s">${when(r.created_at)}</td></tr>`).join('')}
      </tbody></table></div>
      ${pages > 1 ? `<nav class="pager" id="bpg" aria-label="쪽">${Array.from({ length: pages }, (_, i) =>
        `<button type="button" class="pg ${i === BOARD.page ? 'on' : ''}" data-pg="${i}">${i + 1}</button>`).join('')}</nav>` : ''}`;
    box.querySelectorAll('#bpg .pg').forEach((b) => { b.onclick = () => { BOARD.page = +b.dataset.pg; viewBoard(); }; });
  }

  async function viewPost(id) {
    if (!boardGuard('글')) return;
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const [{ data: p, error }, { data: cs }] = await Promise.all([
      sb.from('posts').select('id, author, kind, title, body, locked, notice, created_at, updated_at, profiles(nickname)').eq('id', id).maybeSingle(),
      sb.from('comments').select('id, author, body, created_at, profiles(nickname)').eq('post_id', id).order('id'),
    ]);
    if (location.hash !== here) return;
    if (error) { view.innerHTML = `<h1>글</h1><p class="err">${esc(error.message)}</p>`; return; }
    if (!p) { view.innerHTML = '<h1>글</h1><p class="sub">없는 글이거나, 글쓴이와 관리자만 볼 수 있는 잠금글입니다. <a href="#board">목록으로</a></p>'; return; }
    const mine = ON.user && ON.user.id === p.author;
    const nick = (x) => (x && x.profiles && x.profiles.nickname) || '(탈퇴)';
    view.innerHTML = `
      <h1>${p.notice ? '<span class="badge AC">공지</span> ' : ''}${p.locked ? '🔒 ' : ''}${esc(p.title)}</h1>
      <p class="sub"><span class="kindb">${BKIND[p.kind] || ''}</span> <a href="#user-${p.author}">${esc(nick(p))}</a> · ${when(p.created_at)}${p.updated_at && p.updated_at !== p.created_at ? ' (수정됨)' : ''}${p.locked ? ' · 글쓴이와 관리자만 볼 수 있습니다' : ''}</p>
      <div class="postbody">${nl2br(p.body)}</div>
      <div class="row">
        <a class="btn ghost" href="#board">목록</a>
        ${mine || ON.admin ? `<a class="btn ghost" href="#board-edit-${p.id}">수정</a><button class="btn ghost" id="bdel" type="button">삭제</button>` : ''}
      </div>
      <h2>댓글 <span class="sub">${(cs || []).length}</span></h2>
      <div class="cmts">${(cs || []).map((c) => `<div class="cmt"><p class="sub"><a href="#user-${c.author}">${esc(nick(c))}</a> · ${when(c.created_at)}${ON.user && (ON.user.id === c.author || ON.admin) ? ` · <button type="button" class="link cdel" data-id="${c.id}">삭제</button>` : ''}</p><div>${nl2br(c.body)}</div></div>`).join('') || '<p class="sub">아직 댓글이 없습니다.</p>'}</div>
      ${canWrite() ? `<form id="cform" class="cform"><textarea id="cbody" rows="3" placeholder="댓글 쓰기" maxlength="5000"></textarea>
        <div class="row"><button class="btn pri" type="submit">댓글 남기기</button><span class="msg" id="cmsg"></span></div></form>`
      : `<p class="sub"><a href="#login">${ON.user ? '닉네임을 정하면' : '로그인하면'}</a> 댓글을 쓸 수 있습니다.</p>`}`;
    const del = document.getElementById('bdel');
    if (del) armBtn(del, '삭제', async () => {
      const { error: e } = await sb.from('posts').delete().eq('id', p.id);
      if (e) { del.textContent = '삭제 실패: ' + e.message; return; }
      location.hash = 'board';
    });
    view.querySelectorAll('.cdel').forEach((b) => { b.onclick = async () => {
      const { error: e } = await sb.from('comments').delete().eq('id', b.dataset.id);
      if (e) { b.textContent = '실패: ' + e.message; return; }
      viewPost(id);
    }; });
    const f = document.getElementById('cform');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const body = document.getElementById('cbody').value.trim();
      const msg = document.getElementById('cmsg');
      if (!body) { msg.textContent = '내용을 적어 주세요.'; return; }
      msg.textContent = '남기는 중…';
      const { error: er } = await sb.from('comments').insert({ post_id: +id, author: ON.user.id, body });
      if (er) { msg.textContent = '실패: ' + er.message; return; }
      viewPost(id);
    };
  }

  async function viewPostEdit(id) {
    if (!boardGuard('글쓰기')) return;
    if (!canWrite()) { location.hash = 'login'; return; }
    let p = null;
    if (id) {
      view.innerHTML = '<p class="sub">불러오는 중…</p>';
      const { data, error } = await sb.from('posts').select('id, author, kind, title, body, locked, notice').eq('id', id).maybeSingle();
      if (error || !data) { view.innerHTML = `<h1>수정</h1><p class="err">${esc(error ? error.message : '없는 글입니다.')}</p>`; return; }
      p = data;
      if (p.author !== ON.user.id && !ON.admin) { view.innerHTML = '<h1>수정</h1><p class="sub">내가 쓴 글만 고칠 수 있습니다.</p>'; return; }
    }
    view.innerHTML = `<h1>${p ? '글 수정' : '글쓰기'}</h1>
      <form id="pform" class="pform">
        <div class="row">
          <label>분류 <select id="pkind">
            <option value="free"${p && p.kind === 'free' ? ' selected' : ''}>자유</option>
            <option value="ask"${p && p.kind === 'ask' ? ' selected' : ''}>건의</option></select></label>
          <label class="chk"><input type="checkbox" id="plock"${p && p.locked ? ' checked' : ''}> 잠금 (글쓴이와 관리자만 보기)</label>
          ${ON.admin ? `<label class="chk"><input type="checkbox" id="pnotice"${p && p.notice ? ' checked' : ''}> 공지로 올리기</label>` : ''}
        </div>
        <input id="ptitle" placeholder="제목" maxlength="120" value="${p ? esc(p.title) : ''}">
        <textarea id="pbody" rows="12" placeholder="내용" maxlength="20000">${p ? esc(p.body) : ''}</textarea>
        <div class="row"><button class="btn pri" type="submit">${p ? '저장' : '올리기'}</button>
          <a class="btn ghost" href="${p ? '#board-' + p.id : '#board'}">취소</a><span class="msg" id="pmsg"></span></div>
      </form>`;
    document.getElementById('pform').onsubmit = async (e) => {
      e.preventDefault();
      const msg = document.getElementById('pmsg');
      const notice = !!(ON.admin && document.getElementById('pnotice') && document.getElementById('pnotice').checked);
      const row = {
        kind: document.getElementById('pkind').value,
        title: document.getElementById('ptitle').value.trim(),
        body: document.getElementById('pbody').value,
        locked: !notice && document.getElementById('plock').checked,
        notice,
      };
      if (!row.title) { msg.textContent = '제목을 적어 주세요.'; return; }
      if (notice && document.getElementById('plock').checked) msg.textContent = '공지는 잠글 수 없어 잠금을 풀었습니다. ';
      msg.textContent += '저장하는 중…';
      const q = p ? sb.from('posts').update(row).eq('id', p.id).select('id').maybeSingle()
                  : sb.from('posts').insert({ ...row, author: ON.user.id }).select('id').maybeSingle();
      const { data, error } = await q;
      if (error) { msg.textContent = '실패: ' + error.message; return; }
      location.hash = 'board-' + ((data && data.id) || (p && p.id));
    };
  }


  /* ───────── 문제집: 문제를 묶어 두고, 다 풀면 배지와 보너스 XP ───────── */
  const BADGES = ['🏅', '🥇', '🏆', '⭐', '🔥', '🧪', '⚗️', '🔬', '💎', '🌟', '🧬', '🪐'];
  const AWARD_BADGES = ['🎖️', '👑', '🛠️', '🏅', '🥇', '🏆', '⭐', '🌟', '🔥', '🧪', '⚗️', '💎'];
  function normBook(b) {
    return {
      id: +b.id, title: String(b.title || '문제집'), description: String(b.description || ''),
      problem_ids: (Array.isArray(b.problem_ids) ? b.problem_ids : []).map(Number).filter((n) => n > 0),
      bonus_xp: Math.max(0, +b.bonus_xp || 0), badge: String(b.badge || '🏅').slice(0, 8),
      sort: +b.sort || 0,
    };
  }
  const books = () => (db.books = Array.isArray(db.books) ? db.books : []);
  const getB = (id) => books().find((b) => b.id === +id);
  const solvedPids = () => new Set(db.problems.filter((p) => statsOf(p.id).solved).map((p) => p.id));
  function bookProgress(b, set) {
    const ids = b.problem_ids.filter((id) => getP(id));
    const done = ids.filter((id) => set.has(id)).length;
    return { ids, done, total: ids.length, ok: ids.length > 0 && done === ids.length, frac: ids.length ? done / ids.length : 0 };
  }
  const bookBonus = (set) => books().reduce((s, b) => s + (bookProgress(b, set).ok ? b.bonus_xp : 0), 0);
  async function loadBooks() {
    if (!ON.on) { books(); return; }
    const { data, error } = await sb.from('books').select('id, title, description, problem_ids, bonus_xp, badge, sort').order('sort').order('id');
    if (error) { db.books = []; if (!/does not exist|schema cache/i.test(error.message)) console.warn('문제집을 불러오지 못했습니다:', error.message); return; }
    db.books = (data || []).map(normBook);
  }

  function viewBooks() {
    const set = solvedPids();
    const list = books().slice().sort((a, b) => a.sort - b.sort || a.id - b.id);
    const canEdit = !ON.on || ON.admin;
    view.innerHTML = `
      <h1>문제집</h1>
      <p class="sub">묶음을 다 풀면 배지와 보너스 XP를 받습니다. 배지는 마이페이지 아래에 모입니다.</p>
      ${canEdit ? '<div class="row"><a class="btn pri" href="#book-new">문제집 만들기</a></div>' : ''}
      ${!list.length ? '<p class="sub">아직 문제집이 없습니다.</p>' : `<div class="bklist">${list.map((b) => {
        const g = bookProgress(b, set);
        return `<a class="bkcard ${g.ok ? 'done' : ''}" href="#book-${b.id}">
          <span class="bkb">${esc(b.badge)}</span>
          <span class="bkt"><b>${esc(b.title)}</b>${b.description ? `<span class="sub bkd">${renderInline(b.description.split('\n')[0])}</span>` : ''}
            <span class="pbar"><i style="width:${(g.frac * 100).toFixed(1)}%"></i></span>
            <span class="sub">${g.done} / ${g.total} 문제 · 보너스 ${b.bonus_xp} XP${g.ok ? ' · <b class="okx">완료</b>' : ''}</span></span></a>`;
      }).join('')}</div>`}`;
  }

  function viewBook(id) {
    const b = getB(id);
    if (!b) { view.innerHTML = '<h1>문제집을 찾을 수 없습니다</h1><p><a href="#books">목록으로</a></p>'; return; }
    const set = solvedPids();
    const g = bookProgress(b, set);
    const canEdit = !ON.on || ON.admin;
    const rows = g.ids.map((id2) => {
      const p = getP(id2), d = diffOf(p), ok = set.has(id2);
      return `<tr class="${ok ? 'solved' : ''}"><td class="n"><a href="#p-${p.id}">${p.id}</a></td><td>${diffBadge(p)}</td>
        <td><a href="#p-${p.id}">${esc(p.title)}</a></td><td class="n">${d.xp} XP</td><td class="n">${ok ? '<span class="badge AC">해결</span>' : '–'}</td></tr>`;
    }).join('');
    view.innerHTML = `
      <h1><span class="bkb big ${g.ok ? '' : 'off'}">${esc(b.badge)}</span> ${esc(b.title)}</h1>
      ${b.description ? `<div class="stmt">${renderStatement(b.description)}</div>` : ''}
      <div class="bkprog"><div class="pbar"><i style="width:${(g.frac * 100).toFixed(1)}%"></i></div>
        <p class="sub">${g.done} / ${g.total} 문제 · 다 풀면 보너스 ${b.bonus_xp} XP${g.ok ? ' · <b class="okx">받았습니다</b>' : ''}</p></div>
      <div class="row"><a class="btn ghost" href="#books">목록</a>${canEdit ? `<a class="btn ghost" href="#book-edit-${b.id}">수정</a>` : ''}</div>
      <div class="scroll"><table><thead><tr><th class="n">번호</th><th>난이도</th><th>제목</th><th class="n">XP</th><th class="n">상태</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="sub">문제가 없습니다.</td></tr>'}</tbody></table></div>`;
  }

  function viewBookEdit(id) {
    const orig = id ? getB(id) : null;
    if (id && !orig) { view.innerHTML = '<h1>문제집을 찾을 수 없습니다</h1>'; return; }
    const b = orig ? JSON.parse(JSON.stringify(orig)) : normBook({ id: 0, title: '', bonus_xp: 100, badge: '🏅' });
    let chosen = b.problem_ids.slice();
    view.innerHTML = `
      <h1>${orig ? '문제집 수정' : '문제집 만들기'}</h1>
      <form class="form" id="bf" novalidate>
        <div class="field"><label for="bt">이름</label><input type="text" id="bt" value="${esc(b.title)}" placeholder="예: 열역학 입문 10제" required></div>
        <div class="field"><label for="bd">설명 <span class="sub" style="font-weight:400">(본문과 같은 표기를 쓸 수 있습니다)</span></label>
          <textarea id="bd" style="min-height:80px">${esc(b.description)}</textarea></div>
        <div class="two">
          <div class="field"><label for="bx">보너스 XP</label><input type="number" id="bx" min="0" step="10" value="${b.bonus_xp}"></div>
          <div class="field"><span class="lbl">배지</span>
            <div class="bdpick">${BADGES.map((e) => `<button type="button" class="bdb ${b.badge === e ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}
              <input type="text" id="bb" value="${esc(b.badge)}" maxlength="8" aria-label="배지 문자"></div></div>
        </div>
        <div class="field"><span class="lbl">문제 고르기 <span class="sub" style="font-weight:400">(제목이나 번호로 찾아 누르면 담깁니다)</span></span>
          <div class="row"><input type="search" id="bq" placeholder="제목·번호·태그로 찾기" aria-label="문제 찾기"></div>
          <div class="bkpick"><div id="bres" class="bkres"></div>
            <div class="bksel"><p class="sub" id="bcnt"></p><div id="bchosen" class="pids"></div></div></div>
          <p class="help">담은 문제를 다시 누르면 빠집니다. 번호를 직접 넣으려면 쉼표로 적고 ‘번호로 담기’를 누르세요.</p>
          <div class="row"><input type="text" id="bids" placeholder="예: 1001, 1002, 1005" aria-label="문제 번호"><button type="button" class="btn ghost" id="badd">번호로 담기</button></div></div>
        <p id="bmsg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">저장</button>
          <a class="btn ghost" href="${orig ? '#book-' + orig.id : '#books'}">취소</a>
          ${orig ? '<button type="button" class="btn ghost danger" id="bdel">삭제</button>' : ''}</div>
      </form>`;
    const $ = (x) => document.getElementById(x);
    const drawChosen = () => {
      $('bcnt').textContent = `담은 문제 ${chosen.length}개`;
      $('bchosen').innerHTML = chosen.map((pid) => {
        const p = getP(pid);
        return `<button type="button" class="pidl okl" data-pid="${pid}" title="${p ? esc(p.title) : '없는 문제'} · 눌러서 빼기"><span class="dot ${p ? diffOf(p).c : ''}"></span>${pid}</button>`;
      }).join('') || '<span class="sub">아직 없습니다.</span>';
      $('bchosen').querySelectorAll('[data-pid]').forEach((el) => { el.onclick = () => { chosen = chosen.filter((x) => x !== +el.dataset.pid); drawChosen(); search(); }; });
    };
    const search = () => {
      const q = $('bq').value.trim().toLowerCase();
      const hit = db.problems.filter((p) => !q || String(p.id).includes(q) || p.title.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q))).slice(0, 60);
      $('bres').innerHTML = hit.map((p) => `<button type="button" class="bkrow ${chosen.includes(p.id) ? 'on' : ''}" data-pid="${p.id}">
        <span class="n">${p.id}</span><span class="dot ${diffOf(p).c}" title="${esc(diffOf(p).name)}"></span><span class="bkrt">${esc(p.title)}</span>
        <span class="sub">${chosen.includes(p.id) ? '담음' : ''}</span></button>`).join('') || '<p class="sub">찾는 문제가 없습니다.</p>';
      $('bres').querySelectorAll('[data-pid]').forEach((el) => { el.onclick = () => {
        const pid = +el.dataset.pid;
        chosen = chosen.includes(pid) ? chosen.filter((x) => x !== pid) : [...chosen, pid];
        drawChosen(); search();
      }; });
    };
    $('bq').addEventListener('input', search);
    search(); drawChosen();
    view.querySelectorAll('.bdb').forEach((el) => { el.onclick = () => { $('bb').value = el.dataset.e; view.querySelectorAll('.bdb').forEach((x) => x.classList.toggle('on', x === el)); }; });
    $('badd').addEventListener('click', () => {
      const ids = $('bids').value.split(/[^0-9]+/).map(Number).filter((n) => n > 0 && getP(n));
      chosen = [...new Set([...chosen, ...ids])];
      $('bids').value = '';
      drawChosen(); search();
    });
    const del = $('bdel');
    if (del) armBtn(del, '삭제', async () => {
      if (ON.on) {
        const { error } = await sb.from('books').delete().eq('id', orig.id);
        if (error) { $('bmsg').textContent = '삭제 실패: ' + error.message; return; }
      }
      db.books = books().filter((x) => x.id !== orig.id);
      save();
      location.hash = 'books';
    });
    $('bf').onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('bmsg');
      const row = {
        title: $('bt').value.trim(), description: $('bd').value,
        problem_ids: chosen, bonus_xp: Math.max(0, +$('bx').value || 0),
        badge: ($('bb').value || '🏅').slice(0, 8), sort: b.sort,
      };
      if (!row.title) { msg.textContent = '이름을 적어 주세요.'; return; }
      if (!row.problem_ids.length) { msg.textContent = '문제를 하나 이상 담아 주세요.'; return; }
      msg.className = 'sub'; msg.textContent = '저장하는 중…';
      if (ON.on) {
        const q = orig ? sb.from('books').update(row).eq('id', orig.id).select('id').maybeSingle()
                       : sb.from('books').insert(row).select('id').maybeSingle();
        const { data, error } = await q;
        if (error) { msg.className = 'err'; msg.textContent = /does not exist|schema cache/i.test(error.message) ? 'books 표가 없습니다. books.sql을 한 번 실행하세요.' : '저장 실패: ' + error.message; return; }
        await loadBooks();
        location.hash = 'book-' + ((data && data.id) || (orig && orig.id));
        return;
      }
      if (orig) Object.assign(orig, normBook({ ...row, id: orig.id }));
      else books().push(normBook({ ...row, id: Math.max(0, ...books().map((x) => x.id)) + 1 }));
      save();
      location.hash = orig ? 'book-' + orig.id : 'books';
    };
  }

  /* ───────── 수여 배지: 관리자가 만들어 사람에게 직접 주는 배지(문제를 풀지 않아도 XP가 붙는다) ───────── */
  function normAward(a) {
    return {
      id: +a.id, title: String(a.title || '배지'), description: String(a.description || ''),
      xp: Math.max(0, +a.xp || 0), badge: String(a.badge || '🎖️').slice(0, 8), sort: +a.sort || 0,
    };
  }
  const awards = () => (db.awards = Array.isArray(db.awards) ? db.awards : []);
  const getA = (id) => awards().find((a) => a.id === +id);
  const myAwardIds = () => (db.myAwards = Array.isArray(db.myAwards) ? db.myAwards : []);
  function awardBonus(ids) {
    const s = new Set((ids || []).map(Number));
    return awards().reduce((n, a) => n + (s.has(a.id) ? a.xp : 0), 0);
  }
  async function loadAwards() {
    if (!ON.on) { awards(); myAwardIds(); return; }
    const [{ data, error }, mine] = await Promise.all([
      sb.from('awards').select('id, title, description, xp, badge, sort').order('sort').order('id'),
      ON.user ? sb.from('user_awards').select('award_id').eq('user_id', ON.user.id) : Promise.resolve({ data: [] }),
    ]);
    if (error) {
      db.awards = []; db.myAwards = [];
      if (!/does not exist|schema cache/i.test(error.message)) console.warn('배지를 불러오지 못했습니다:', error.message);
      return;
    }
    db.awards = (data || []).map(normAward);
    db.myAwards = (((mine && mine.data) || [])).map((r) => Number(r.award_id));
  }
  const awardsOf = async (uid) => {
    if (!ON.on) return myAwardIds();
    const { data } = await sb.from('user_awards').select('award_id').eq('user_id', uid);
    return (data || []).map((r) => Number(r.award_id));
  };

  function viewAwards() {
    const list = awards().slice().sort((a, b) => a.sort - b.sort || a.id - b.id);
    const canEdit = !ON.on || ON.admin;
    const mine = new Set(myAwardIds());
    view.innerHTML = `
      <h1>배지</h1>
      <p class="sub">관리자가 직접 주는 배지입니다. 받으면 적힌 XP가 그대로 더해지고, 마이페이지와 랭킹에 반영됩니다.</p>
      ${canEdit ? '<div class="row"><a class="btn pri" href="#award-new">배지 만들기</a></div>' : ''}
      ${!list.length ? `<p class="sub">아직 배지가 없습니다.${canEdit ? '' : ''}</p>` : `<div class="bklist">${list.map((a) => `
        <a class="bkcard ${mine.has(a.id) ? 'done' : ''}" href="#award-${a.id}">
          <span class="bkb">${esc(a.badge)}</span>
          <span class="bkt"><b>${esc(a.title)}</b>${a.description ? `<span class="sub bkd">${renderInline(a.description.split('\n')[0])}</span>` : ''}
            <span class="sub">+${a.xp} XP${mine.has(a.id) ? ' · <b class="okx">받았습니다</b>' : ''}</span></span></a>`).join('')}</div>`}
      <p class="help">문제집 배지(다 풀면 자동으로 받는 것)는 <a href="#books">문제집</a>에 있습니다.</p>`;
  }

  async function viewAward(id) {
    const a = getA(id);
    if (!a) { view.innerHTML = '<h1>배지를 찾을 수 없습니다</h1><p><a href="#awards">목록으로</a></p>'; return; }
    const canEdit = !ON.on || ON.admin;
    const here = location.hash;
    let holders = [], people = [];
    if (ON.on) {
      view.innerHTML = '<p class="sub">불러오는 중…</p>';
      const [{ data: hs, error }, { data: rk }] = await Promise.all([
        sb.from('user_awards').select('user_id, granted_at').eq('award_id', a.id),
        canEdit ? sb.rpc('ranking', { lim: 1000 }) : Promise.resolve({ data: [] }),
      ]);
      if (location.hash !== here) return;
      if (error && !/does not exist|schema cache/i.test(error.message)) { view.innerHTML = `<h1>배지</h1><p class="err">${esc(error.message)}</p>`; return; }
      const nick = new Map((rk || []).map((r) => [r.user_id, r.nickname]));
      holders = (hs || []).map((h) => ({ uid: h.user_id, nickname: nick.get(h.user_id) || '', at: h.granted_at }));
      people = (rk || []).map((r) => ({ uid: r.user_id, nickname: r.nickname }));
      if (!canEdit && holders.length) {
        const { data: rk2 } = await sb.rpc('ranking', { lim: 1000 });
        const n2 = new Map((rk2 || []).map((r) => [r.user_id, r.nickname]));
        holders = holders.map((h) => ({ ...h, nickname: h.nickname || n2.get(h.uid) || '(알 수 없음)' }));
      }
    } else if (myAwardIds().includes(a.id)) {
      holders = [{ uid: 'me', nickname: '나', at: null }];
    }
    const has = new Set(holders.map((h) => h.uid));
    const mineHas = ON.on ? (!!ON.user && has.has(ON.user.id)) : has.has('me');
    view.innerHTML = `
      <h1><span class="bkb big ${mineHas ? '' : 'off'}">${esc(a.badge)}</span> ${esc(a.title)}</h1>
      ${a.description ? `<div class="stmt">${renderStatement(a.description)}</div>` : ''}
      <p class="sub">받으면 <b>+${a.xp} XP</b>${mineHas ? ' · <b class="okx">받았습니다</b>' : ''}</p>
      <div class="row"><a class="btn ghost" href="#awards">목록</a>${canEdit ? `<a class="btn ghost" href="#award-edit-${a.id}">수정</a>` : ''}
        ${!ON.on ? `<button type="button" class="btn ghost" id="amine">${mineHas ? '나에게서 거두기' : '나에게 주기'}</button>` : ''}</div>
      <h2>받은 사람 <span class="sub">${holders.length}명</span></h2>
      <div class="bdgs">${holders.map((h) => `<a class="bdg on" href="${h.uid === 'me' ? '#user-me' : '#user-' + h.uid}">
        <span class="bdge">${esc(a.badge)}</span><span class="bdgt">${esc(h.nickname || '(알 수 없음)')}</span>
        <span class="sub">${h.at ? dayKey(Date.parse(h.at)) : ''}</span></a>`).join('') || '<p class="sub">아직 없습니다.</p>'}</div>
      ${canEdit && ON.on ? `
        <h2>주기 · 거두기</h2>
        <p class="sub">닉네임으로 찾아 누르면 바로 주고, 다시 누르면 거둡니다.</p>
        <div class="row"><input type="search" id="aq" placeholder="닉네임으로 찾기" aria-label="사람 찾기"></div>
        <div id="ares" class="bkres"></div>
        <p id="amsg" class="err" aria-live="polite"></p>` : ''}`;
    const mineBtn = document.getElementById('amine');
    if (mineBtn) mineBtn.onclick = () => {
      db.myAwards = mineHas ? myAwardIds().filter((x) => x !== a.id) : [...myAwardIds(), a.id];
      save(); drawMe(); viewAward(a.id);
    };
    if (!(canEdit && ON.on)) return;
    const q = document.getElementById('aq'), res = document.getElementById('ares'), msg = document.getElementById('amsg');
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const hit = people.filter((p) => !s || p.nickname.toLowerCase().includes(s)).slice(0, 60);
      res.innerHTML = hit.map((p) => `<button type="button" class="bkrow ${has.has(p.uid) ? 'on' : ''}" data-uid="${esc(p.uid)}">
        <span class="bkrt">${esc(p.nickname)}</span><span class="sub">${has.has(p.uid) ? '가지고 있음 · 눌러서 거두기' : '눌러서 주기'}</span></button>`).join('')
        || '<p class="sub">찾는 사람이 없습니다.</p>';
      res.querySelectorAll('[data-uid]').forEach((el) => { el.onclick = () => toggle(el.dataset.uid); });
    };
    const toggle = async (uid) => {
      msg.className = 'sub'; msg.textContent = '저장하는 중…';
      const { error } = has.has(uid)
        ? await sb.from('user_awards').delete().eq('user_id', uid).eq('award_id', a.id)
        : await sb.from('user_awards').insert({ user_id: uid, award_id: a.id, granted_by: ON.user ? ON.user.id : null });
      if (error) { msg.className = 'err'; msg.textContent = (/does not exist|schema cache/i.test(error.message) ? 'user_awards 표가 없습니다. awards.sql을 한 번 실행하세요.' : '실패: ' + error.message); return; }
      await loadAwards(); drawMe();
      viewAward(a.id);
    };
    q.addEventListener('input', draw);
    draw();
  }

  function viewAwardEdit(id) {
    const orig = id ? getA(id) : null;
    if (id && !orig) { view.innerHTML = '<h1>배지를 찾을 수 없습니다</h1>'; return; }
    const a = orig ? { ...orig } : normAward({ id: 0, title: '', xp: 100, badge: '🎖️' });
    view.innerHTML = `
      <h1>${orig ? '배지 수정' : '배지 만들기'}</h1>
      <p class="sub">문제를 풀지 않아도 주는 배지입니다. 받은 사람의 XP에 그대로 더해집니다.</p>
      <form class="form" id="af" novalidate>
        <div class="field"><label for="at">이름</label><input type="text" id="at" value="${esc(a.title)}" placeholder="예: 관리자" required></div>
        <div class="field"><label for="ad">설명 <span class="sub" style="font-weight:400">(본문과 같은 표기를 쓸 수 있습니다)</span></label>
          <textarea id="ad" style="min-height:80px">${esc(a.description)}</textarea></div>
        <div class="two">
          <div class="field"><label for="ax">XP</label><input type="number" id="ax" min="0" step="10" value="${a.xp}">
            <p class="help">0 이상만 넣을 수 있습니다.</p></div>
          <div class="field"><span class="lbl">그림</span>
            <div class="bdpick">${AWARD_BADGES.map((e) => `<button type="button" class="bdb ${a.badge === e ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}
              <input type="text" id="ab" value="${esc(a.badge)}" maxlength="8" aria-label="배지 문자"></div></div>
        </div>
        <p id="afmsg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">저장</button>
          <a class="btn ghost" href="${orig ? '#award-' + orig.id : '#awards'}">취소</a>
          ${orig ? '<button type="button" class="btn ghost danger" id="adel">삭제</button>' : ''}</div>
      </form>`;
    const $ = (x) => document.getElementById(x);
    view.querySelectorAll('.bdb').forEach((el) => { el.onclick = () => { $('ab').value = el.dataset.e; view.querySelectorAll('.bdb').forEach((x) => x.classList.toggle('on', x === el)); }; });
    const del = $('adel');
    if (del) armBtn(del, '삭제', async () => {
      if (ON.on) {
        const { error } = await sb.from('awards').delete().eq('id', orig.id);
        if (error) { $('afmsg').textContent = '삭제 실패: ' + error.message; return; }
      }
      db.awards = awards().filter((x) => x.id !== orig.id);
      db.myAwards = myAwardIds().filter((x) => x !== orig.id);
      save(); drawMe();
      location.hash = 'awards';
    });
    $('af').onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('afmsg');
      const row = {
        title: $('at').value.trim(), description: $('ad').value,
        xp: Math.max(0, Math.round(+$('ax').value || 0)), badge: ($('ab').value || '🎖️').slice(0, 8), sort: a.sort,
      };
      if (!row.title) { msg.textContent = '이름을 적어 주세요.'; return; }
      msg.className = 'sub'; msg.textContent = '저장하는 중…';
      if (ON.on) {
        const q = orig ? sb.from('awards').update(row).eq('id', orig.id).select('id').maybeSingle()
                       : sb.from('awards').insert(row).select('id').maybeSingle();
        const { data, error } = await q;
        if (error) { msg.className = 'err'; msg.textContent = /does not exist|schema cache/i.test(error.message) ? 'awards 표가 없습니다. awards.sql을 한 번 실행하세요.' : '저장 실패: ' + error.message; return; }
        await loadAwards(); drawMe();
        location.hash = 'award-' + ((data && data.id) || (orig && orig.id));
        return;
      }
      let nid = orig ? orig.id : Math.max(0, ...awards().map((x) => x.id)) + 1;
      if (orig) Object.assign(orig, normAward({ ...row, id: orig.id }));
      else awards().push(normAward({ ...row, id: nid }));
      save(); drawMe();
      location.hash = 'award-' + nid;
    };
  }

  /* ───────── 고르기 상자 (문제·사람을 검색해서 담는다) ───────── */
  function pickerHtml(pre, label, ph, help) {
    return `<div class="field"><span class="lbl">${label}</span>
      <div class="row"><input type="search" id="${pre}q" placeholder="${esc(ph)}" aria-label="${esc(label)}"></div>
      <div class="bkpick"><div id="${pre}res" class="bkres"></div>
        <div class="bksel"><p class="sub" id="${pre}cnt"></p><div id="${pre}sel" class="pids"></div></div></div>
      ${help ? `<p class="help">${help}</p>` : ''}</div>`;
  }
  function wirePicker(pre, all, chosen, fmtRow, fmtChip) {
    const $ = (x) => document.getElementById(x);
    const same = (a, b) => String(a) === String(b);
    const draw = () => {
      const s = $(pre + 'q').value.trim().toLowerCase();
      const hit = all.filter((x) => !s || x.text.toLowerCase().includes(s) || String(x.key).includes(s)).slice(0, 60);
      $(pre + 'res').innerHTML = hit.map((x) => `<button type="button" class="bkrow ${chosen.some((k) => same(k, x.key)) ? 'on' : ''}" data-k="${esc(String(x.key))}">${fmtRow(x, chosen.some((k) => same(k, x.key)))}</button>`).join('')
        || '<p class="sub">찾는 것이 없습니다.</p>';
      $(pre + 'res').querySelectorAll('[data-k]').forEach((el) => { el.onclick = () => toggle(el.dataset.k); });
      $(pre + 'cnt').textContent = `담은 것 ${chosen.length}개`;
      $(pre + 'sel').innerHTML = chosen.map((k) => {
        const x = all.find((y) => same(y.key, k)) || { key: k, text: String(k) };
        return `<button type="button" class="pidl okl" data-k="${esc(String(k))}" title="눌러서 빼기">${fmtChip(x)}</button>`;
      }).join('') || '<span class="sub">아직 없습니다.</span>';
      $(pre + 'sel').querySelectorAll('[data-k]').forEach((el) => { el.onclick = () => toggle(el.dataset.k); });
    };
    const toggle = (k) => {
      const x = all.find((y) => same(y.key, k));
      const key = x ? x.key : k;
      const i = chosen.findIndex((c) => same(c, key));
      if (i >= 0) chosen.splice(i, 1); else chosen.push(key);
      draw();
    };
    $(pre + 'q').addEventListener('input', draw);
    draw();
  }
  const probItems = () => db.problems.map((p) => ({ key: p.id, text: `${p.id} ${p.title}`, p }));
  const probRow = (x) => `<span class="n">${x.p.id}</span><span class="dot ${diffOf(x.p).c}"></span><span class="bkrt">${esc(x.p.title)}</span>`;
  const probChip = (x) => `<span class="dot ${x.p ? diffOf(x.p).c : ''}"></span>${x.key}`;
  const personRow = (x, on) => `<span class="bkrt">${esc(x.text)}</span><span class="sub">${on ? '담음 · 눌러서 빼기' : '눌러서 담기'}</span>`;
  const personChip = (x) => esc(x.text);

  /* 기한 표시 */
  function dueText(ts) {
    if (!ts) return '기한 없음';
    const t = Date.parse(ts);
    if (!t) return '기한 없음';
    const d = new Date(t), p = (n) => String(n).padStart(2, '0');
    const when = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    const left = Math.ceil((t - Date.now()) / 864e5);
    if (t < Date.now()) return `${when} 마감 · 지났습니다`;
    if (left <= 1) return `${when}까지 · 오늘까지`;
    if (left <= 7) return `${when}까지 · ${left}일 남음`;
    return `${when}까지`;
  }
  const toLocalInput = (ts) => {
    if (!ts) return '';
    const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  async function peopleList() {
    if (!ON.on) return [];
    const { data } = await sb.rpc('ranking', { lim: 1000 });
    return (data || []).map((r) => ({ key: r.user_id, text: r.nickname }));
  }
  async function solvedCounts(pids) {
    if (!ON.on || !pids.length) return new Map();
    const { data, error } = await sb.rpc('solved_counts', { pids });
    if (error) return new Map();
    return new Map((data || []).map((r) => [r.user_id, r.done]));
  }
  const notReady = (what, file) => `<p class="err">${what} 표가 아직 없습니다. <code>${file}</code>을 Supabase에서 한 번 실행해 주세요.</p>`;
  const missing = (e) => e && /does not exist|schema cache/i.test(e.message || '');

  /* ───────── 숙제: 관리자가 사람을 골라 문제와 기한을 준다 ───────── */
  async function loadHw() {
    const [{ data: hs, error }, { data: ts }] = await Promise.all([
      sb.from('homeworks').select('id, title, description, problem_ids, due_at, created_by, created_at'),
      sb.from('homework_targets').select('homework_id, user_id'),
    ]);
    if (error) return { error };
    const by = new Map();
    for (const t of ts || []) { const k = Number(t.homework_id); by.set(k, [...(by.get(k) || []), t.user_id]); }
    const list = (hs || []).map((h) => ({
      id: Number(h.id), title: h.title, description: h.description || '',
      problem_ids: (h.problem_ids || []).map(Number), due_at: h.due_at, created_by: h.created_by,
      targets: by.get(Number(h.id)) || [],
    })).sort((a, b) => (Date.parse(a.due_at || 0) || 9e15) - (Date.parse(b.due_at || 0) || 9e15) || b.id - a.id);
    return { list };
  }
  const hwProgress = (h, set) => {
    const ids = h.problem_ids.filter((id) => getP(id));
    const done = ids.filter((id) => set.has(id)).length;
    return { ids, done, total: ids.length, frac: ids.length ? done / ids.length : 0, ok: ids.length > 0 && done === ids.length };
  };
  function hwCard(h, set, mineTag) {
    const g = hwProgress(h, set);
    const late = h.due_at && Date.parse(h.due_at) < Date.now() && !g.ok;
    return `<a class="bkcard ${g.ok ? 'done' : ''}" href="#hw-${h.id}">
      <span class="bkb">${g.ok ? '✅' : late ? '⏰' : '📘'}</span>
      <span class="bkt"><b>${esc(h.title)}</b>${mineTag || ''}
        <span class="pbar"><i style="width:${(g.frac * 100).toFixed(1)}%"></i></span>
        <span class="sub">${g.done} / ${g.total} 문제 · ${esc(dueText(h.due_at))}${g.ok ? ' · <b class="okx">다 했습니다</b>' : ''}</span></span></a>`;
  }

  async function viewHw() {
    if (!ON.on) { view.innerHTML = '<h1>숙제</h1><p class="sub">숙제는 서버에 연결된 사이트에서 쓰는 기능입니다. 이 화면은 이 브라우저에만 저장하는 연습용입니다.</p>'; return; }
    if (!ON.user) { view.innerHTML = '<h1>숙제</h1><p class="sub">로그인하면 받은 숙제를 볼 수 있습니다.</p><div class="row"><a class="btn pri" href="#login">로그인</a></div>'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const r = await loadHw();
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>숙제</h1>${missing(r.error) ? notReady('숙제', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const set = solvedPids();
    const mine = r.list.filter((h) => h.targets.includes(ON.user.id));
    const others = ON.admin ? r.list.filter((h) => !h.targets.includes(ON.user.id)) : [];
    view.innerHTML = `
      <h1>숙제</h1>
      <p class="sub">관리자가 사람을 골라 문제와 기한을 정해 주는 묶음입니다. 숙제의 문제를 풀면 자동으로 채워집니다.</p>
      ${ON.admin ? '<div class="row"><a class="btn pri" href="#hw-new">숙제 내기</a></div>' : ''}
      <h2>내가 받은 숙제 <span class="sub">${mine.length}개</span></h2>
      ${mine.length ? `<div class="bklist">${mine.map((h) => hwCard(h, set)).join('')}</div>` : '<p class="sub">받은 숙제가 없습니다.</p>'}
      ${ON.admin ? `<h2>내가 낸 다른 숙제 <span class="sub">${others.length}개</span></h2>
        ${others.length ? `<div class="bklist">${others.map((h) => hwCard(h, set, `<span class="sub bkd">받은 사람 ${h.targets.length}명</span>`)).join('')}</div>` : '<p class="sub">없습니다.</p>'}` : ''}`;
  }

  async function viewHwOne(id) {
    if (!ON.on || !ON.user) { location.hash = 'hw'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const r = await loadHw();
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>숙제</h1>${missing(r.error) ? notReady('숙제', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const h = r.list.find((x) => x.id === +id);
    if (!h) { view.innerHTML = '<h1>숙제를 찾을 수 없습니다</h1><p class="sub">내가 받은 숙제만 볼 수 있습니다. <a href="#hw">목록으로</a></p>'; return; }
    const set = solvedPids();
    const g = hwProgress(h, set);
    let board = '';
    if (ON.admin && h.targets.length) {
      const [people, counts] = await Promise.all([peopleList(), solvedCounts(g.ids)]);
      if (location.hash !== here) return;
      const nick = new Map(people.map((p) => [p.key, p.text]));
      board = `<h2>받은 사람 <span class="sub">${h.targets.length}명</span></h2>
        <div class="scroll"><table><thead><tr><th>닉네임</th><th class="n">푼 문제</th><th>진행</th><th class="n">상태</th></tr></thead><tbody>
        ${h.targets.map((uid) => {
          const done = counts.get(uid) || 0;
          const ok = g.total > 0 && done >= g.total;
          return `<tr class="${ok ? 'solved' : ''}"><td><a href="#user-${uid}">${esc(nick.get(uid) || '(알 수 없음)')}</a></td>
            <td class="n">${done} / ${g.total}</td>
            <td class="barc"><div class="pbar"><i style="width:${g.total ? (done / g.total) * 100 : 0}%"></i></div></td>
            <td class="n">${ok ? '<span class="badge AC">완료</span>' : '–'}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
    const rows = g.ids.map((pid) => {
      const p = getP(pid), d = diffOf(p), ok = set.has(pid);
      return `<tr class="${ok ? 'solved' : ''}"><td class="n"><a href="#p-${p.id}">${p.id}</a></td><td>${diffBadge(p)}</td>
        <td><a href="#p-${p.id}">${esc(p.title)}</a></td><td class="n">${d.xp} XP</td><td class="n">${ok ? '<span class="badge AC">해결</span>' : '–'}</td></tr>`;
    }).join('');
    view.innerHTML = `
      <h1>${g.ok ? '✅' : '📘'} ${esc(h.title)}</h1>
      ${h.description ? `<div class="stmt">${renderStatement(h.description)}</div>` : ''}
      <div class="bkprog"><div class="pbar"><i style="width:${(g.frac * 100).toFixed(1)}%"></i></div>
        <p class="sub">${g.done} / ${g.total} 문제 · ${esc(dueText(h.due_at))}${g.ok ? ' · <b class="okx">다 했습니다</b>' : ''}</p></div>
      <div class="row"><a class="btn ghost" href="#hw">목록</a>${ON.admin ? `<a class="btn ghost" href="#hw-edit-${h.id}">수정</a>` : ''}</div>
      <div class="scroll"><table><thead><tr><th class="n">번호</th><th>난이도</th><th>제목</th><th class="n">XP</th><th class="n">상태</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="sub">문제가 없습니다.</td></tr>'}</tbody></table></div>
      ${board}`;
  }

  async function viewHwEdit(id) {
    if (!ON.on || !ON.admin) { view.innerHTML = '<h1>관리자 전용</h1><p class="sub">숙제는 관리자만 낼 수 있습니다. <a href="#hw">숙제 보기</a></p>'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const [r, people] = await Promise.all([loadHw(), peopleList()]);
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>숙제</h1>${missing(r.error) ? notReady('숙제', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const orig = id ? r.list.find((x) => x.id === +id) : null;
    if (id && !orig) { view.innerHTML = '<h1>숙제를 찾을 수 없습니다</h1>'; return; }
    const chosen = orig ? orig.problem_ids.slice() : [];
    const who = orig ? orig.targets.slice() : [];
    view.innerHTML = `
      <h1>${orig ? '숙제 수정' : '숙제 내기'}</h1>
      <form class="form" id="hf" novalidate>
        <div class="field"><label for="ht">제목</label><input type="text" id="ht" value="${esc(orig ? orig.title : '')}" placeholder="예: 12월 셋째 주 숙제" required></div>
        <div class="field"><label for="hd">설명 <span class="sub" style="font-weight:400">(본문과 같은 표기를 쓸 수 있습니다)</span></label>
          <textarea id="hd" style="min-height:80px">${esc(orig ? orig.description : '')}</textarea></div>
        <div class="field"><label for="hdue">기한</label><input type="datetime-local" id="hdue" value="${toLocalInput(orig && orig.due_at)}">
          <p class="help">비워 두면 기한 없는 숙제가 됩니다.</p></div>
        ${pickerHtml('hp', '문제 고르기', '제목·번호·태그로 찾기', '담은 문제를 다시 누르면 빠집니다.')}
        ${pickerHtml('hu', '받을 사람 고르기', '닉네임으로 찾기', '고른 사람에게만 이 숙제가 보입니다.')}
        <p id="hmsg2" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">저장</button>
          <a class="btn ghost" href="${orig ? '#hw-' + orig.id : '#hw'}">취소</a>
          ${orig ? '<button type="button" class="btn ghost danger" id="hdel">삭제</button>' : ''}</div>
      </form>`;
    wirePicker('hp', probItems(), chosen, probRow, probChip);
    wirePicker('hu', people, who, personRow, personChip);
    const $ = (x) => document.getElementById(x);
    const del = $('hdel');
    if (del) armBtn(del, '삭제', async () => {
      const { error } = await sb.from('homeworks').delete().eq('id', orig.id);
      if (error) { $('hmsg2').textContent = '삭제 실패: ' + error.message; return; }
      location.hash = 'hw';
    });
    $('hf').onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('hmsg2');
      const title = $('ht').value.trim();
      if (!title) { msg.className = 'err'; msg.textContent = '제목을 적어 주세요.'; return; }
      if (!chosen.length) { msg.className = 'err'; msg.textContent = '문제를 하나 이상 담아 주세요.'; return; }
      if (!who.length) { msg.className = 'err'; msg.textContent = '받을 사람을 하나 이상 골라 주세요.'; return; }
      const dueRaw = $('hdue').value;
      const row = {
        title, description: $('hd').value, problem_ids: chosen.map(Number),
        due_at: dueRaw ? new Date(dueRaw).toISOString() : null,
      };
      msg.className = 'sub'; msg.textContent = '저장하는 중…';
      let hid = orig ? orig.id : null;
      if (orig) {
        const { error } = await sb.from('homeworks').update(row).eq('id', orig.id);
        if (error) { msg.className = 'err'; msg.textContent = '저장 실패: ' + error.message; return; }
      } else {
        const { data, error } = await sb.from('homeworks').insert({ ...row, created_by: ON.user.id }).select('id').maybeSingle();
        if (error) { msg.className = 'err'; msg.textContent = missing(error) ? 'homeworks 표가 없습니다. study.sql을 한 번 실행하세요.' : '저장 실패: ' + error.message; return; }
        hid = data && data.id;
      }
      await sb.from('homework_targets').delete().eq('homework_id', hid);
      if (who.length) {
        const { error } = await sb.from('homework_targets').insert(who.map((uid) => ({ homework_id: hid, user_id: uid })));
        if (error) { msg.className = 'err'; msg.textContent = '받을 사람 저장 실패: ' + error.message; return; }
      }
      location.hash = 'hw-' + hid;
    };
  }

  /* ───────── 그룹: 여러 사람이 함께 쓰는 문제집과 목표 ───────── */
  async function loadGroups() {
    const [{ data: gs, error }, { data: ms }] = await Promise.all([
      sb.from('groups').select('id, name, description, book_ids, problem_ids, goal, goal_count, goal_due, owner, created_at'),
      sb.from('group_members').select('group_id, user_id'),
    ]);
    if (error) return { error };
    const by = new Map();
    for (const m of ms || []) { const k = Number(m.group_id); by.set(k, [...(by.get(k) || []), m.user_id]); }
    const list = (gs || []).map((g) => ({
      id: Number(g.id), name: g.name, description: g.description || '',
      book_ids: (g.book_ids || []).map(Number), problem_ids: (g.problem_ids || []).map(Number),
      goal: g.goal || '', goal_count: +g.goal_count || 0, goal_due: g.goal_due, owner: g.owner,
      members: by.get(Number(g.id)) || [],
    })).sort((a, b) => b.id - a.id);
    return { list };
  }
  function groupPids(g) {
    const ids = new Set(g.problem_ids.filter((id) => getP(id)));
    for (const bid of g.book_ids) { const b = getB(bid); if (b) for (const pid of b.problem_ids) if (getP(pid)) ids.add(pid); }
    return [...ids].sort((a, b) => a - b);
  }
  const groupTarget = (g, total) => (g.goal_count > 0 ? Math.min(g.goal_count, total || g.goal_count) : total);

  async function viewGroups() {
    if (!ON.on) { view.innerHTML = '<h1>그룹</h1><p class="sub">그룹은 서버에 연결된 사이트에서 여러 사람이 함께 쓰는 기능입니다.</p>'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const r = await loadGroups();
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>그룹</h1>${missing(r.error) ? notReady('그룹', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const me = ON.user ? ON.user.id : null;
    const mine = r.list.filter((g) => me && (g.members.includes(me) || g.owner === me));
    const rest = r.list.filter((g) => !mine.includes(g));
    const card = (g) => {
      const pids = groupPids(g);
      return `<a class="bkcard" href="#group-${g.id}">
        <span class="bkb">👥</span>
        <span class="bkt"><b>${esc(g.name)}</b>${g.description ? `<span class="sub bkd">${renderInline(g.description.split('\n')[0])}</span>` : ''}
          <span class="sub">사람 ${g.members.length}명 · 문제 ${pids.length}개${g.goal ? ` · 목표 ${esc(g.goal)}` : ''}${g.goal_due ? ` · ${esc(dueText(g.goal_due))}` : ''}</span></span></a>`;
    };
    view.innerHTML = `
      <h1>그룹</h1>
      <p class="sub">함께 풀 문제집과 목표를 정해 두고, 누가 어디까지 했는지 한눈에 봅니다. 누구나 만들 수 있고 사람을 골라 넣을 수 있습니다.</p>
      ${ON.user ? '<div class="row"><a class="btn pri" href="#group-new">그룹 만들기</a></div>'
        : '<div class="row"><a class="btn pri" href="#login">로그인</a><span class="sub">로그인하면 그룹을 만들 수 있습니다.</span></div>'}
      <h2>내 그룹 <span class="sub">${mine.length}개</span></h2>
      ${mine.length ? `<div class="bklist">${mine.map(card).join('')}</div>` : '<p class="sub">아직 속한 그룹이 없습니다.</p>'}
      <h2>모든 그룹 <span class="sub">${rest.length}개</span></h2>
      ${rest.length ? `<div class="bklist">${rest.map(card).join('')}</div>` : '<p class="sub">없습니다.</p>'}`;
  }

  async function viewGroup(id) {
    if (!ON.on) { location.hash = 'groups'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const r = await loadGroups();
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>그룹</h1>${missing(r.error) ? notReady('그룹', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const g = r.list.find((x) => x.id === +id);
    if (!g) { view.innerHTML = '<h1>그룹을 찾을 수 없습니다</h1><p><a href="#groups">목록으로</a></p>'; return; }
    const pids = groupPids(g);
    const [people, counts] = await Promise.all([peopleList(), solvedCounts(pids)]);
    if (location.hash !== here) return;
    const nick = new Map(people.map((p) => [p.key, p.text]));
    const me = ON.user ? ON.user.id : null;
    const canEdit = !!me && (g.owner === me || ON.admin);
    const target = groupTarget(g, pids.length);
    const rows = g.members.map((uid) => {
      const done = counts.get(uid) || 0;
      const ok = target > 0 && done >= target;
      return { uid, done, ok };
    }).sort((a, b) => b.done - a.done);
    const total = rows.reduce((n, x) => n + x.done, 0);
    const bookNames = g.book_ids.map((bid) => getB(bid)).filter(Boolean);
    const set = solvedPids();
    view.innerHTML = `
      <h1>👥 ${esc(g.name)}</h1>
      ${g.description ? `<div class="stmt">${renderStatement(g.description)}</div>` : ''}
      <p class="sub">만든 사람 ${g.owner ? `<a href="#user-${g.owner}">${esc(nick.get(g.owner) || '(알 수 없음)')}</a>` : '(알 수 없음)'} · 사람 ${g.members.length}명 · 함께 풀 문제 ${pids.length}개</p>
      ${g.goal || g.goal_count || g.goal_due ? `<div class="bkprog">
        <p class="sub"><b>목표</b> ${g.goal ? esc(g.goal) : `문제 ${target}개 풀기`}${g.goal_count ? ` · 한 사람당 ${g.goal_count}문제` : ''} · ${esc(dueText(g.goal_due))}</p>
        <div class="pbar"><i style="width:${rows.length && target ? Math.min(100, (rows.filter((x) => x.ok).length / rows.length) * 100) : 0}%"></i></div>
        <p class="sub">목표를 채운 사람 ${rows.filter((x) => x.ok).length} / ${rows.length}명 · 그룹 전체 ${total}문제</p></div>` : ''}
      <div class="row"><a class="btn ghost" href="#groups">목록</a>${canEdit ? `<a class="btn ghost" href="#group-edit-${g.id}">수정</a>` : ''}
        ${me && g.members.includes(me) && !canEdit ? '<button type="button" class="btn ghost" id="gleave">나가기</button>' : ''}</div>
      <h2>사람별 진행 <span class="sub">${rows.length}명</span></h2>
      <div class="scroll"><table><thead><tr><th>닉네임</th><th class="n">푼 문제</th><th>진행</th><th class="n">목표</th></tr></thead><tbody>
        ${rows.map((x) => `<tr class="${x.ok ? 'solved' : ''}"><td><a href="#user-${x.uid}">${esc(nick.get(x.uid) || '(알 수 없음)')}</a>${x.uid === g.owner ? '<span class="admtag">(방장)</span>' : ''}</td>
          <td class="n">${x.done} / ${target || pids.length}</td>
          <td class="barc"><div class="pbar"><i style="width:${target ? Math.min(100, (x.done / target) * 100) : 0}%"></i></div></td>
          <td class="n">${x.ok ? '<span class="badge AC">달성</span>' : '–'}</td></tr>`).join('') || '<tr><td colspan="4" class="sub">아직 사람이 없습니다.</td></tr>'}
      </tbody></table></div>
      ${bookNames.length ? `<h2>함께 보는 문제집</h2><div class="bklist">${bookNames.map((b) => {
        const pr = bookProgress(b, set);
        return `<a class="bkcard ${pr.ok ? 'done' : ''}" href="#book-${b.id}"><span class="bkb">${esc(b.badge)}</span>
          <span class="bkt"><b>${esc(b.title)}</b><span class="pbar"><i style="width:${(pr.frac * 100).toFixed(1)}%"></i></span>
          <span class="sub">내 진행 ${pr.done} / ${pr.total}</span></span></a>`;
      }).join('')}</div>` : ''}
      <h2>함께 풀 문제 <span class="sub">${pids.length}개</span></h2>
      <div class="pids">${pids.map((pid) => { const p = getP(pid), d = diffOf(p);
        return `<a class="pidl ${set.has(pid) ? 'okl' : 'nol'}" href="#p-${pid}" title="${esc(p.title)} · ${d.name}"><span class="dot ${d.c}"></span>${pid}</a>`;
      }).join('') || '<p class="sub">아직 없습니다.</p>'}</div>`;
    const lv = document.getElementById('gleave');
    if (lv) armBtn(lv, '나가기', async () => {
      const { error } = await sb.from('group_members').delete().eq('group_id', g.id).eq('user_id', me);
      if (error) { alert('나가지 못했습니다: ' + error.message); return; }
      location.hash = 'groups';
    });
  }

  async function viewGroupEdit(id) {
    if (!ON.on || !ON.user) { view.innerHTML = '<h1>그룹</h1><p class="sub">로그인하면 그룹을 만들 수 있습니다.</p><div class="row"><a class="btn pri" href="#login">로그인</a></div>'; return; }
    view.innerHTML = '<p class="sub">불러오는 중…</p>';
    const here = location.hash;
    const [r, people] = await Promise.all([loadGroups(), peopleList()]);
    if (location.hash !== here) return;
    if (r.error) { view.innerHTML = `<h1>그룹</h1>${missing(r.error) ? notReady('그룹', 'study.sql') : `<p class="err">${esc(r.error.message)}</p>`}`; return; }
    const orig = id ? r.list.find((x) => x.id === +id) : null;
    if (id && !orig) { view.innerHTML = '<h1>그룹을 찾을 수 없습니다</h1>'; return; }
    const me = ON.user.id;
    if (orig && !(orig.owner === me || ON.admin)) { view.innerHTML = '<h1>그룹</h1><p class="sub">만든 사람과 관리자만 고칠 수 있습니다.</p>'; return; }
    const chosen = orig ? orig.problem_ids.slice() : [];
    const who = orig ? orig.members.slice() : [me];
    const bks = books().slice().sort((a, b) => a.sort - b.sort || a.id - b.id);
    let bids = orig ? orig.book_ids.slice() : [];
    view.innerHTML = `
      <h1>${orig ? '그룹 수정' : '그룹 만들기'}</h1>
      <form class="form" id="gf" novalidate>
        <div class="field"><label for="gn">이름</label><input type="text" id="gn" value="${esc(orig ? orig.name : '')}" placeholder="예: 화학 스터디" required></div>
        <div class="field"><label for="gd">설명</label><textarea id="gd" style="min-height:70px">${esc(orig ? orig.description : '')}</textarea></div>
        ${bks.length ? `<div class="field"><span class="lbl">공동 문제집</span>
          <div class="choice">${bks.map((b) => `<label><input type="checkbox" class="gbk" value="${b.id}"${bids.includes(b.id) ? ' checked' : ''}> ${esc(b.badge)} ${esc(b.title)} <span class="sub" style="margin:0">${b.problem_ids.length}문제</span></label>`).join('')}</div>
          <p class="help">고른 문제집의 문제가 그룹의 함께 풀 문제에 들어갑니다.</p></div>` : ''}
        ${pickerHtml('gp', '문제 더 담기 (문제집 말고 낱개로)', '제목·번호·태그로 찾기', '')}
        <div class="two">
          <div class="field"><label for="gg">목표</label><input type="text" id="gg" maxlength="200" value="${esc(orig ? orig.goal : '')}" placeholder="예: 이번 주에 10문제"></div>
          <div class="field"><label for="gc">한 사람당 목표 문제 수</label><input type="number" id="gc" min="0" step="1" value="${orig ? orig.goal_count : 0}">
            <p class="help">0이면 함께 풀 문제 전체가 목표가 됩니다.</p></div>
        </div>
        <div class="field"><label for="gdue">목표 기한</label><input type="datetime-local" id="gdue" value="${toLocalInput(orig && orig.goal_due)}"></div>
        ${pickerHtml('gu', '사람 고르기', '닉네임으로 찾기', '만든 사람은 자동으로 들어갑니다.')}
        <p id="gmsg" class="err" aria-live="polite"></p>
        <div class="row"><button class="btn pri" type="submit">저장</button>
          <a class="btn ghost" href="${orig ? '#group-' + orig.id : '#groups'}">취소</a>
          ${orig ? '<button type="button" class="btn ghost danger" id="gdel">삭제</button>' : ''}</div>
      </form>`;
    wirePicker('gp', probItems(), chosen, probRow, probChip);
    wirePicker('gu', people, who, personRow, personChip);
    const $ = (x) => document.getElementById(x);
    view.querySelectorAll('.gbk').forEach((el) => { el.onchange = () => { bids = [...view.querySelectorAll('.gbk')].filter((x) => x.checked).map((x) => +x.value); }; });
    const del = $('gdel');
    if (del) armBtn(del, '삭제', async () => {
      const { error } = await sb.from('groups').delete().eq('id', orig.id);
      if (error) { $('gmsg').textContent = '삭제 실패: ' + error.message; return; }
      location.hash = 'groups';
    });
    $('gf').onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('gmsg');
      const name = $('gn').value.trim();
      if (!name) { msg.className = 'err'; msg.textContent = '이름을 적어 주세요.'; return; }
      const dueRaw = $('gdue').value;
      const row = {
        name, description: $('gd').value, book_ids: bids, problem_ids: chosen.map(Number),
        goal: $('gg').value.trim().slice(0, 200), goal_count: Math.max(0, Math.round(+$('gc').value || 0)),
        goal_due: dueRaw ? new Date(dueRaw).toISOString() : null,
      };
      if (!row.book_ids.length && !row.problem_ids.length) { msg.className = 'err'; msg.textContent = '문제집이나 문제를 하나 이상 골라 주세요.'; return; }
      msg.className = 'sub'; msg.textContent = '저장하는 중…';
      let gid = orig ? orig.id : null;
      if (orig) {
        const { error } = await sb.from('groups').update(row).eq('id', orig.id);
        if (error) { msg.className = 'err'; msg.textContent = '저장 실패: ' + error.message; return; }
      } else {
        const { data, error } = await sb.from('groups').insert({ ...row, owner: me }).select('id').maybeSingle();
        if (error) { msg.className = 'err'; msg.textContent = missing(error) ? 'groups 표가 없습니다. study.sql을 한 번 실행하세요.' : '저장 실패: ' + error.message; return; }
        gid = data && data.id;
      }
      const list = [...new Set([me, ...who])];
      await sb.from('group_members').delete().eq('group_id', gid);
      const { error: e2 } = await sb.from('group_members').insert(list.map((uid) => ({ group_id: gid, user_id: uid })));
      if (e2) { msg.className = 'err'; msg.textContent = '사람 저장 실패: ' + e2.message; return; }
      location.hash = 'group-' + gid;
    };
  }

  /* 마이페이지 배지 칸 */
  function badgeHtml(set, awardIds) {
    const list = books().slice().sort((a, b) => a.sort - b.sort || a.id - b.id);
    const mine = new Set((awardIds || []).map(Number));
    const given = awards().filter((a) => mine.has(a.id)).sort((a, b) => a.sort - b.sort || a.id - b.id);
    const givenHtml = given.length ? `<h2>받은 배지 <span class="sub">${given.length}개 · +${given.reduce((n, a) => n + a.xp, 0)} XP</span></h2>
      <div class="bdgs">${given.map((a) => `<a class="bdg on" href="#award-${a.id}" title="${esc(a.title)} · +${a.xp} XP">
        <span class="bdge">${esc(a.badge)}</span><span class="bdgt">${esc(a.title)}</span>
        <span class="sub">+${a.xp} XP</span></a>`).join('')}</div>` : '';
    if (!list.length) return givenHtml;
    const got = list.filter((b) => bookProgress(b, set).ok);
    return givenHtml + `<h2>문제집 배지 <span class="sub">${got.length} / ${list.length}</span></h2>
      <div class="bdgs">${list.map((b) => {
        const g = bookProgress(b, set);
        return `<a class="bdg ${g.ok ? 'on' : 'off'}" href="#book-${b.id}" title="${esc(b.title)} · ${g.done}/${g.total}${g.ok ? ' · 완료' : ''}">
          <span class="bdge">${esc(b.badge)}</span><span class="bdgt">${esc(b.title)}</span>
          <span class="sub">${g.ok ? `+${b.bonus_xp} XP` : `${g.done} / ${g.total}`}</span></a>`;
      }).join('')}</div>`;
  }

  document.addEventListener('keydown', (e) => { if (viewKeys) viewKeys(e); });

  /* ───────── 홈 화면 ───────── */
  function hTime(t) {
    const d = typeof t === 'number' ? t : Date.parse(t);
    if (!d) return '';
    const diff = (Date.now() - d) / 1000;
    if (diff < 60) return '방금';
    if (diff < 3600) return Math.floor(diff / 60) + '분 전';
    if (diff < 86400) return Math.floor(diff / 3600) + '시간 전';
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + '일 전';
    const x = new Date(d);
    return `${x.getFullYear()}.${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')}`;
  }

  async function viewHome() {
    const here = location.hash;
    const set = solvedPids();
    const v = levelInfo(myXp());
    const tried = db.problems.filter((p) => { const st = statsOf(p.id); return st.tried && !st.solved; }).length;
    const recent = db.problems.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || b.id - a.id).slice(0, 8);
    const bks = books().slice().sort((a, b) => a.sort - b.sort || a.id - b.id);
    const todo = bks.filter((b) => !bookProgress(b, set).ok).slice(0, 3);
    const bkCards = (todo.length ? todo : bks.slice(0, 3)).map((b) => {
      const pr = bookProgress(b, set);
      return `<a class="hbk" href="#book-${b.id}"><span class="hbke">${esc(b.badge)}</span>
        <span class="hbkt"><b>${esc(b.title)}</b><span class="sub">${pr.done}/${pr.total} 문제 · 보너스 ${b.bonus_xp} XP</span>
        <span class="pbar"><i style="width:${Math.round(pr.frac * 100)}%"></i></span></span></a>`;
    }).join('');
    const meCard = ON.on && !ON.user
      ? `<div class="hmeb"><p class="sub">로그인하면 푼 문제가 서버에 저장되고 랭킹에 올라갑니다.</p>
         <div class="row"><a class="btn pri" href="#login">로그인</a><a class="btn ghost" href="#signup">회원가입</a></div></div>`
      : `<a class="hmeb" href="#user-me">
          ${ON.on ? avaHtml(ON.profile && ON.profile.avatar, ON.profile ? ON.profile.nickname : '?', 'big') : ''}
          <span class="hmet"><b>${ON.on ? esc((ON.profile && ON.profile.nickname) || '닉네임 정하기') : '내 기록'}</b>
            <span class="sub">Lv ${v.L} · ${v.xp} XP · 해결 ${set.size}문제</span>
            <span class="xpbar big"><i style="width:${Math.round(v.frac * 100)}%"></i></span>
            <span class="sub">다음 레벨까지 ${v.hi - v.xp} XP</span></span></a>`;
    view.innerHTML = `
      <section class="hero">
        <h1>화학 문제를 풀고 티어를 올리세요</h1>
        <p class="sub">수치·화학식·반응식·구조식을 자동 채점합니다. 전체 <b>${db.problems.length}</b>문제 · 내가 푼 문제 <b>${set.size}</b>개${tried ? ` · 다시 볼 문제 <b>${tried}</b>개` : ''}</p>
        <form class="hform" id="hform"><input type="search" id="hq3" placeholder="문제 번호, 제목, 태그로 검색" aria-label="문제 검색"><button class="btn pri" type="submit">검색</button></form>
        <div class="hquick"><a href="#problems">문제 목록</a><a href="#books">문제집</a><a href="#wrong">오답 노트</a><a class="onl" href="#rank">랭킹</a><a class="onl" href="#board">게시판</a></div>
      </section>
      <p class="hnote"><b>AI에게 답을 물어보고 옮겨 적지 마세요.</b> 스스로 손으로 풀어야 실력이 늘고, 시험장에는 AI가 없습니다.
        막히면 답을 받아 오는 대신 <a href="#wrong">오답 노트</a>를 다시 보거나, 맞힌 뒤 열리는 해설을 읽고, <a class="onl" href="#board">게시판</a>에 물어보세요.</p>
      <div class="hcols">
        <div class="hmain">
          ${ON.on && ON.user ? '<section class="hcard" id="hhw" hidden><h2>내 숙제 <a class="hmore" href="#hw">모두 보기</a></h2><div id="hhwb"></div></section>' : ''}
          ${ON.on ? '<section class="hcard"><h2>공지</h2><div id="hnotice"><p class="sub">불러오는 중…</p></div></section>' : ''}
          <section class="hcard"><h2>새로 올라온 문제 <a class="hmore" href="#problems">모두 보기</a></h2>
            <div class="scroll"><table><thead><tr><th class="n">번호</th><th>난이도</th><th>제목</th><th class="n hide-s">정답 비율</th></tr></thead><tbody>
            ${recent.map((p) => { const st = statsOf(p.id); return `<tr class="${st.solved ? 'solved' : st.total ? 'tried' : ''}">
              <td class="n"><a href="#p-${p.id}">${p.id}</a></td><td>${diffBadge(p)}</td>
              <td><a href="#p-${p.id}">${esc(p.title)}</a>${st.solved ? ' <span class="badge AC">해결</span>' : ''}</td>
              <td class="n hide-s">${pct(st.rate)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="sub">아직 문제가 없습니다.</td></tr>'}
            </tbody></table></div></section>
          ${bkCards ? `<section class="hcard"><h2>문제집 <a class="hmore" href="#books">모두 보기</a></h2><div class="hbks">${bkCards}</div></section>` : ''}
        </div>
        <aside class="hside">
          <section class="hcard hme"><h2>내 정보</h2>${meCard}</section>
          <section class="hcard"><h2>티어</h2>
            <div class="htiers">${DIFFS.map((d) => { const all = db.problems.filter((p) => diffOf(p).k === d.k).length; const got = db.problems.filter((p) => diffOf(p).k === d.k && set.has(p.id)).length;
              return `<div class="htier">${diffLabel(d)}<span class="pbar"><i class="${d.c}" style="width:${all ? (got / all) * 100 : 0}%"></i></span><span class="n sub">${got}/${all}</span></div>`; }).join('')}</div></section>
          ${ON.on ? '<section class="hcard"><h2>랭킹 <a class="hmore" href="#rank">모두 보기</a></h2><div id="hrank"><p class="sub">불러오는 중…</p></div></section>' : ''}
          ${ON.on ? '<section class="hcard"><h2>최근 글 <a class="hmore" href="#board">게시판</a></h2><div id="hposts"><p class="sub">불러오는 중…</p></div></section>' : ''}
        </aside>
      </div>`;
    document.getElementById('hform').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('hq3').value.trim();
      if (/^\d+$/.test(q) && getP(q)) { location.hash = 'p-' + q; return; }
      F.q = q; F.diffs.clear(); F.kinds.clear(); F.tags.clear(); F.status = ''; F.set = ''; F.page = 0;
      location.hash = 'problems';
    });
    if (!ON.on) return;
    const [{ data: posts }, { data: rk }, { data: pics }] = await Promise.all([
      sb.rpc('board_list', { kind_in: null, lim: 12, off: 0 }).then((r) => r, () => ({ data: null })),
      sb.rpc('ranking', { lim: 5 }),
      sb.from('profiles').select('id, avatar'),
    ]);
    if (location.hash !== here) return;
    const ava = new Map((pics || []).map((x) => [x.id, x.avatar || '']));
    const nb = document.getElementById('hnotice');
    if (nb) {
      const notices = (posts || []).filter((x) => x.notice).slice(0, 4);
      nb.innerHTML = notices.length
        ? `<ul class="hlist">${notices.map((x) => `<li><a href="#board-${x.id}">${esc(x.title)}</a><span class="sub">${hTime(x.created_at)}</span></li>`).join('')}</ul>`
        : '<p class="sub">아직 공지가 없습니다.</p>';
    }
    const rb = document.getElementById('hrank');
    if (rb) {
      rb.innerHTML = (rk || []).length
        ? `<ol class="hrank">${(rk || []).map((r, i) => `<li><span class="hrn">${i + 1}</span>${avaHtml(ava.get(r.user_id), r.nickname)}<a href="#user-${r.user_id}">${esc(r.nickname)}</a><span class="sub">${r.xp} XP</span></li>`).join('')}</ol>`
        : '<p class="sub">아직 기록이 없습니다.</p>';
    }
    const hb = document.getElementById('hhw');
    if (hb && ON.user) {
      const r = await loadHw().catch(() => ({ error: { message: 'x' } }));
      if (location.hash === here && r.list) {
        const set = solvedPids();
        const mine = r.list.filter((h) => h.targets.includes(ON.user.id) && !hwProgress(h, set).ok);
        if (mine.length) {
          hb.hidden = false;
          document.getElementById('hhwb').innerHTML = `<ul class="hlist">${mine.slice(0, 5).map((h) => {
            const g = hwProgress(h, set);
            const late = h.due_at && Date.parse(h.due_at) < Date.now();
            return `<li><a href="#hw-${h.id}">${esc(h.title)}</a><span class="sub ${late ? 'okx' : ''}">${g.done}/${g.total} · ${esc(dueText(h.due_at))}</span></li>`;
          }).join('')}</ul>`;
        }
      }
    }
    const pb = document.getElementById('hposts');
    if (pb) {
      const list = (posts || []).filter((x) => !x.notice).slice(0, 5);
      pb.innerHTML = list.length
        ? `<ul class="hlist">${list.map((x) => `<li><a href="#board-${x.id}">${esc(x.title)}</a>${x.comments ? `<span class="hcmt">${x.comments}</span>` : ''}<span class="sub">${esc(x.nickname || '')} · ${hTime(x.created_at)}</span></li>`).join('')}</ul>`
        : '<p class="sub">아직 글이 없습니다.</p>';
    }
  }

  function route() {
    viewKeys = null;
    document.body.classList.remove('drawer-open');
    drawMe();
    const h = location.hash.slice(1) || 'home';
    let m;
    NaturalEditor.active = null;
    const canEdit = !ON.on || ON.admin;
    document.body.classList.toggle('noadm', !canEdit);
    document.body.classList.toggle('online', ON.on);
    const nav = h === 'home' ? 'home' : h === 'rank' || h.startsWith('user-') ? 'rank' : h === 'login' || h === 'signup' ? 'login' : h === 'wrong' ? 'wrong' : h.startsWith('award') ? 'awards' : h.startsWith('hw') ? 'hw' : h.startsWith('group') ? 'groups' : h.startsWith('book') ? 'books' : h.startsWith('board') ? 'board' : h.startsWith('status') ? 'status' : h === 'new' || h.startsWith('edit') ? 'new' : h === 'data' ? 'data' : 'problems';
    document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === nav));
    if (!canEdit && (h === 'book-new' || /^book-edit-/.test(h))) { view.innerHTML = '<h1>관리자 전용</h1><p class="sub">문제집은 관리자만 만들 수 있습니다. <a href="#books">문제집 보기</a></p>'; return; }
    if (!canEdit && (h === 'award-new' || /^award-edit-/.test(h))) { view.innerHTML = '<h1>관리자 전용</h1><p class="sub">배지는 관리자만 만들 수 있습니다. <a href="#awards">배지 보기</a></p>'; return; }
    if (!canEdit && (h === 'new' || h === 'data' || /^edit-/.test(h))) { view.innerHTML = '<h1>관리자 전용</h1><p class="sub">문제 만들기·수정·데이터는 관리자만 쓸 수 있습니다.</p>'; return; }
    if (h === 'home') viewHome();
    else if (h === 'login' || h === 'signup') viewLogin();
    else if (h === 'rank') viewRank();
    else if ((m = h.match(/^user-([\w-]+)$/))) viewUser(m[1]);
    else if ((m = h.match(/^p-(\d+)$/))) viewProblem(m[1]);
    else if ((m = h.match(/^status(?:-(\d+))?$/))) viewStatus(m[1]);
    else if (h === 'new') viewEdit(null);
    else if ((m = h.match(/^edit-(\d+)$/))) viewEdit(m[1]);
    else if (h === 'data') (ON.on ? viewDataOnline : viewData)();
    else if (h === 'wrong') viewWrong();
    else if (h === 'books') viewBooks();
    else if (h === 'book-new') viewBookEdit(null);
    else if ((m = h.match(/^book-edit-(\d+)$/))) viewBookEdit(m[1]);
    else if ((m = h.match(/^book-(\d+)$/))) viewBook(m[1]);
    else if (h === 'hw') viewHw();
    else if (h === 'hw-new') viewHwEdit(null);
    else if ((m = h.match(/^hw-edit-(\d+)$/))) viewHwEdit(m[1]);
    else if ((m = h.match(/^hw-(\d+)$/))) viewHwOne(m[1]);
    else if (h === 'groups') viewGroups();
    else if (h === 'group-new') viewGroupEdit(null);
    else if ((m = h.match(/^group-edit-(\d+)$/))) viewGroupEdit(m[1]);
    else if ((m = h.match(/^group-(\d+)$/))) viewGroup(m[1]);
    else if (h === 'awards') viewAwards();
    else if (h === 'award-new') viewAwardEdit(null);
    else if ((m = h.match(/^award-edit-(\d+)$/))) viewAwardEdit(m[1]);
    else if ((m = h.match(/^award-(\d+)$/))) viewAward(m[1]);
    else if (h === 'board') viewBoard();
    else if (h === 'board-new') viewPostEdit(null);
    else if ((m = h.match(/^board-edit-(\d+)$/))) viewPostEdit(m[1]);
    else if ((m = h.match(/^board-(\d+)$/))) viewPost(m[1]);
    else viewList();
    window.scrollTo(0, 0);
  }
  if (window.Calc) window.Calc.boot();   // 계산기 (오른쪽 아래 버튼으로 열고 닫는다)
  window.addEventListener('hashchange', route);
  if (ON.on) bootOnline().then((ok) => { if (ok) route(); });
  else route();
}
