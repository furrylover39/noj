// @ts-nocheck
// NOJ 서버 채점 함수 (Supabase Edge Function 'grade').
// 이 파일은 build.sh가 judge.js를 아래 JUDGE 자리표시에 넣어 functions/grade/index.ts로 만든다. 직접 고치지 말 것.
//
// 요청: POST { problem_id, answer }  (헤더 Authorization: Bearer <로그인 토큰>)
// 응답: { verdict, message, parts, id, at, solution? }
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import * as OCL from 'npm:openchemlib@9.26.0';

const module = { exports: {} };
(function (module, window) {
/*
 * 화학 저지 채점 엔진 (DOM 비의존, 브라우저·Node 공용)
 *
 * 답안 문자열은 "선형 표기"를 사용한다.
 *   위첨자  ^{...}   예) 6.02×10^{23}, SO_{4}^{2-}
 *   아래첨자 _{...}   예) H_{2}SO_{4}
 * 유니코드 첨자(₂, ²⁻ 등)와 평문(H2SO4, 6.02E23)도 받아들인다.
 */
(function (g) {
  'use strict';

  const ELEMENTS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn ' +
    'Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm ' +
    'Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu ' +
    'Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ');
  const ELSET = new Set(ELEMENTS);

  class InputError extends Error {}
  const fail = (msg) => { throw new InputError(msg); };

  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

  /* 유니코드 첨자를 선형 표기로 바꾸고, 각종 빼기 기호를 '-'로 통일 */
  function normalizeUnicode(s) {
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (SUBS.includes(s[i])) {
        let r = '';
        while (i < s.length && SUBS.includes(s[i])) r += SUBS.indexOf(s[i++]);
        out += '_{' + r + '}';
      } else if (SUPS.includes(s[i]) || s[i] === '⁺' || s[i] === '⁻') {
        let r = '';
        while (i < s.length && (SUPS.includes(s[i]) || s[i] === '⁺' || s[i] === '⁻')) {
          const c = s[i++];
          r += c === '⁺' ? '+' : c === '⁻' ? '-' : SUPS.indexOf(c);
        }
        out += '^{' + r + '}';
      } else {
        out += s[i++];
      }
    }
    return out.replace(/[−–—]/g, '-').replace(/\s+/g, '');
  }

  /* ───────────────────────── 수치 ───────────────────────── */

  function tokenizeNumeric(s) {
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
      if (m) {
        toks.push({ t: 'n', v: parseFloat(m[0]) });
        i += m[0].length;
        continue;
      }
      const c = s[i];
      if ('+-*/^(){}√'.includes(c)) { toks.push({ t: c }); i++; continue; }
      if (c === ',') fail("쉼표(,)는 쓸 수 없습니다. 소수점은 '.'을 사용하세요.");
      if (c === '_') fail('수치 답안에는 아래첨자를 쓸 수 없습니다.');
      fail(`알 수 없는 기호 '${c}'`);
    }
    return toks;
  }

  /*
   * 문법 (우선순위 낮은 것부터)
   *   expr  := term (('+'|'-') term)*
   *   term  := unary (('*'|'/') unary)*
   *   unary := ('+'|'-') unary | power
   *   power := primary ('^' unary)?          // 오른쪽 결합, -2^2 = -(2^2)
   *   primary := number | '(' expr ')' | '{' expr '}' | '√' primary
   */
  function evalNumeric(s) {
    const toks = tokenizeNumeric(s);
    if (!toks.length) fail('답을 입력하세요.');
    let p = 0;
    const peek = () => toks[p] && toks[p].t;
    const eat = (t) => { if (peek() !== t) fail(t === ')' || t === '}' ? '괄호가 닫히지 않았습니다.' : `'${t}'가 필요합니다.`); p++; };
    function expr() {
      let v = term();
      while (peek() === '+' || peek() === '-') { const op = toks[p++].t; const r = term(); v = op === '+' ? v + r : v - r; }
      return v;
    }
    function term() {
      let v = unary();
      while (peek() === '*' || peek() === '/') { const op = toks[p++].t; const r = unary(); v = op === '*' ? v * r : v / r; }
      return v;
    }
    function unary() {
      if (peek() === '-') { p++; return -unary(); }
      if (peek() === '+') { p++; return unary(); }
      return power();
    }
    function power() {
      const b = primary();
      if (peek() === '^') { p++; return Math.pow(b, unary()); }
      return b;
    }
    function primary() {
      const t = peek();
      if (t === 'n') return toks[p++].v;
      if (t === '(') { p++; const v = expr(); eat(')'); return v; }
      if (t === '{') { p++; const v = expr(); eat('}'); return v; }
      if (t === '√') { p++; const v = primary(); if (v < 0) fail('음수의 제곱근은 쓸 수 없습니다.'); return Math.sqrt(v); }
      if (t === undefined) fail('식이 끝나지 않았습니다.');
      fail(`'${t}' 앞에 수가 필요합니다.`);
    }
    const v = expr();
    if (p < toks.length) fail(`'${toks[p].t === 'n' ? toks[p].v : toks[p].t}' 위치에서 해석할 수 없습니다. 곱셈 기호(×)를 확인하세요.`);
    if (!Number.isFinite(v)) fail('값이 유한한 수가 아닙니다 (0으로 나누기 등).');
    return v;
  }

  /*
   * 유효숫자: 입력이 "가수" 또는 "가수×10^n", "가수E n" 꼴일 때만 판정한다.
   * 소수점 없는 정수의 끝자리 0(예: 1200)은 모호하므로 [최소, 최대] 범위로 돌려준다.
   */
  function sigFigInfo(s) {
    const m = s.match(/^[+-]?(\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+|\*10\^(?:\{[+-]?\d+\}|[+-]?\d+))?$/);
    if (!m) return null;
    const man = m[1];
    if (man.includes('.')) {
      const d = man.replace('.', '').replace(/^0+/, '');
      if (!d) return null;
      return { min: d.length, max: d.length };
    }
    const d = man.replace(/^0+/, '');
    if (!d) return null;
    const trailing = d.length - d.replace(/0+$/, '').length;
    return { min: d.length - trailing, max: d.length };
  }

  function prepNumeric(input) {
    return normalizeUnicode(String(input)).replace(/[×✕⋅·*]/g, '*').replace(/÷/g, '/');
  }

  function parseNumber(input) {
    const s = prepNumeric(input);
    return { value: evalNumeric(s), sig: sigFigInfo(s) };
  }

  /* 허용 범위: |x − a| ≤ max(절대오차, 상대오차 × |a|) */
  function withinTolerance(x, a, relTol, absTol) {
    const tol = Math.max(absTol || 0, (relTol || 0) * Math.abs(a));
    const fp = 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(x)); // 부동소수 반올림 보정
    return Math.abs(x - a) <= tol + fp;
  }

  function gradeNumeric(input, problem) {
    let sub;
    try { sub = parseNumber(input); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    const cfg = problem.numeric || {};
    const ok = problem.answers.some((a) => {
      try { return withinTolerance(sub.value, parseNumber(a).value, cfg.relTol, cfg.absTol); } catch (e) { return false; }
    });
    if (!ok) return { verdict: 'WA', value: sub.value };
    if (cfg.sigFigs) {
      if (!sub.sig) return { verdict: 'SIGFIG', value: sub.value, message: '유효숫자를 판정할 수 있도록 수 하나(예: 1.20×10^3)로 입력하세요.' };
      if (cfg.sigFigs < sub.sig.min || cfg.sigFigs > sub.sig.max) {
        return { verdict: 'SIGFIG', value: sub.value, message: `값은 범위 안이지만 유효숫자 개수가 다릅니다 (입력: ${sub.sig.min === sub.sig.max ? sub.sig.min : sub.sig.min + '~' + sub.sig.max}개).` };
      }
    }
    return { verdict: 'AC', value: sub.value };
  }

  /* ───────────────────────── 화학식 ───────────────────────── */

  function addScaled(into, from, k) {
    for (const [el, n] of from) into.set(el, (into.get(el) || 0) + n * k);
  }

  /*
   * 문법
   *   formula := part ('·' part)* charge?
   *   part    := 계수? group+
   *   group   := (원소 | '(' group+ ')' | '[' group+ ']') 개수?
   *   개수    := 자연수 | _{자연수}
   *   charge  := ^{n+} ^{n-} ^{+n} ^{-n} ^{+} ^{-} | 맨 끝의 + 또는 -
   */
  function parseFormula(input) {
    const s = normalizeUnicode(String(input)).replace(/[·•∙⋅*.]/g, '·');
    if (!s) fail('답을 입력하세요.');
    let i = 0;

    function readCount() {
      if (s.startsWith('_{', i)) {
        const j = s.indexOf('}', i);
        if (j < 0) fail('아래첨자가 닫히지 않았습니다.');
        const inner = s.slice(i + 2, j);
        if (!/^\d+$/.test(inner)) fail(`아래첨자 '${inner}'는 자연수가 아닙니다.`);
        i = j + 1;
        return checkPositive(parseInt(inner, 10));
      }
      if (s[i] === '_') {
        const m = s.slice(i + 1).match(/^\d+/);
        if (!m) fail('아래첨자 뒤에 수가 필요합니다.');
        i += 1 + m[0].length;
        return checkPositive(parseInt(m[0], 10));
      }
      const m = s.slice(i).match(/^\d+/);
      if (m) { i += m[0].length; return checkPositive(parseInt(m[0], 10)); }
      return 1;
    }
    function checkPositive(n) { if (n < 1) fail('개수는 1 이상이어야 합니다.'); return n; }

    function parseSeq(closer) {
      const counts = new Map();
      let text = '';
      let any = false;
      while (i < s.length) {
        const c = s[i];
        if (c === closer) break;
        let unit, utext;
        if (c === '(' || c === '[') {
          const close = c === '(' ? ')' : ']';
          i++;
          const inner = parseSeq(close);
          if (s[i] !== close) fail(`'${c}'에 대응하는 '${close}'가 없습니다.`);
          i++;
          unit = inner.counts; utext = c + inner.text + close;
        } else if (/[A-Z]/.test(c)) {
          const two = c + (s[i + 1] || '');
          let sym;
          if (/[a-z]/.test(s[i + 1] || '') && ELSET.has(two)) sym = two;
          else if (ELSET.has(c)) sym = c;
          else fail(`알 수 없는 원소 기호 '${/[a-z]/.test(s[i + 1] || '') ? two : c}'`);
          i += sym.length;
          if (/[a-z]/.test(s[i] || '')) fail(`알 수 없는 원소 기호 '${sym + s[i]}'`);
          unit = new Map([[sym, 1]]); utext = sym;
        } else if (/[a-z]/.test(c)) {
          fail(`원소 기호는 대문자로 시작해야 합니다 ('${c}').`);
        } else if (c === ')' || c === ']') {
          fail(`'${c}'에 대응하는 여는 괄호가 없습니다.`);
        } else {
          break;
        }
        const n = readCount();
        addScaled(counts, unit, n);
        text += utext + (n > 1 ? n : '');
        any = true;
      }
      if (!any) fail('비어 있는 부분이 있습니다.');
      return { counts, text };
    }

    const total = new Map();
    const parts = [];
    for (;;) {
      let coef = 1;
      const m = s.slice(i).match(/^\d+/);
      if (m) { coef = checkPositive(parseInt(m[0], 10)); i += m[0].length; }
      const seq = parseSeq(null);
      addScaled(total, seq.counts, coef);
      parts.push((coef > 1 ? coef : '') + seq.text);
      if (s[i] === '·') { i++; continue; }
      break;
    }

    let charge = 0;
    if (i < s.length) {
      let cs;
      if (s.startsWith('^{', i)) {
        const j = s.indexOf('}', i);
        if (j < 0) fail('위첨자가 닫히지 않았습니다.');
        cs = s.slice(i + 2, j); i = j + 1;
      } else if (s[i] === '^') {
        cs = s.slice(i + 1); i = s.length;
      } else if (s[i] === '+' || s[i] === '-') {
        cs = s.slice(i); i = s.length;
        if (cs.length !== 1) fail('2 이상의 전하는 위첨자로 입력하세요 (예: SO₄²⁻ → xⁿ 버튼).');
      } else {
        fail(`'${s[i]}' 위치에서 해석할 수 없습니다.`);
      }
      const m = cs.match(/^(\d*)([+-])$/) || cs.match(/^([+-])(\d*)$/);
      if (!m) fail(`전하 '${cs}'를 해석할 수 없습니다 (예: 2+, 3-).`);
      const sign = cs.includes('-') ? -1 : 1;
      const mag = cs.replace(/[+-]/g, '');
      charge = sign * (mag ? parseInt(mag, 10) : 1);
      if (charge === 0) fail('전하는 0일 수 없습니다.');
      if (i < s.length) fail('전하 뒤에는 아무것도 올 수 없습니다.');
    }

    const chargeText = charge ? '^{' + (Math.abs(charge) > 1 ? Math.abs(charge) : '') + (charge > 0 ? '+' : '-') + '}' : '';
    return { counts: total, charge, exact: parts.join('·') + chargeText, hill: hill(total) + chargeText };
  }

  /* 힐 표기: 탄소가 있으면 C, H 다음 나머지를 알파벳순, 없으면 전부 알파벳순 */
  function hill(counts) {
    const keys = [...counts.keys()];
    let order;
    if (counts.has('C')) {
      order = ['C'].concat(counts.has('H') ? ['H'] : [], keys.filter((k) => k !== 'C' && k !== 'H').sort());
    } else {
      order = keys.sort();
    }
    return order.map((k) => k + (counts.get(k) > 1 ? counts.get(k) : '')).join('');
  }

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  function empiricalKey(f) {
    let d = 0;
    for (const n of f.counts.values()) d = gcd(d, n);
    if (f.charge) d = gcd(d, Math.abs(f.charge));
    const scaled = new Map([...f.counts].map(([k, n]) => [k, n / d]));
    return hill(scaled) + '|' + f.charge / d;
  }

  const FORMULA_MODES = {
    exact: '표기 일치 (CH₃COOH ≠ C₂H₄O₂)',
    molecular: '원소 조성 일치 (CH₃COOH = C₂H₄O₂)',
    empirical: '실험식 일치 (C₆H₁₂O₆ = CH₂O)',
  };

  function formulaKey(f, mode) {
    if (mode === 'exact') return f.exact;
    if (mode === 'empirical') return empiricalKey(f);
    return f.hill;
  }

  function gradeFormula(input, problem) {
    let sub;
    try { sub = parseFormula(input); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    const mode = (problem.formula && problem.formula.mode) || 'molecular';
    const key = formulaKey(sub, mode);
    const ok = problem.answers.some((a) => {
      try { return formulaKey(parseFormula(a), mode) === key; } catch (e) { return false; }
    });
    return { verdict: ok ? 'AC' : 'WA', formula: sub };
  }


  /* ───────────────────────── 반응식 ───────────────────────── */

  /* 유리수 [분자, 분모] */
  const rat = (n, d) => { if (d < 0) { n = -n; d = -d; } const k = gcd(Math.abs(n), d) || 1; return [n / k, d / k]; };
  function parseCoef(t) {
    if (!t) return [1, 1];
    if (t.includes('/')) { const [a, b] = t.split('/'); if (!+b) fail(`계수 '${t}'를 해석할 수 없습니다.`); return rat(+a, +b); }
    if (t.includes('.')) { const d = Math.pow(10, t.split('.')[1].length); return rat(Math.round(+t * d), d); }
    return [+t, 1];
  }
  const ARROWS = ['<=>', '<->', '⇌', '⇄', '↔', '->', '→', '⟶', '='];
  const STATE = /\((aq|s|l|g|ℓ)\)/g;

  /* 화학종 하나: 상태 표시 제거, 전자(e⁻) 처리 */
  function parseSpecies(t) {
    const s = t.replace(STATE, '');
    if (/^e(\^\{?-1?\}?|-)?$/.test(s)) return { key: 'e-', counts: new Map(), charge: -1, exact: 'e^{-}' };
    const f = parseFormula(s);
    return { key: f.hill, counts: f.counts, charge: f.charge, exact: f.exact };
  }

  function splitSide(side) {
    const parts = [];
    let depth = 0, cur = '';
    for (let i = 0; i < side.length; i++) {
      const c = side[i];
      if (c === '{') depth++;
      if (c === '}') depth--;
      if (c === '§' || (c === '+' && depth === 0 && cur && /[A-Z0-9(\[e½]/.test(side[i + 1] || '') && !/[\^]$/.test(cur))) {
        parts.push(cur); cur = ''; continue;
      }
      cur += c;
    }
    parts.push(cur);
    return parts;
  }

  /*
   * 반응식: "2H2 + O2 -> 2H2O", "Cu^{2+}(aq) + 2e^{-} → Cu(s)".
   * 반환: { sides:[[{coef:[n,d], key, ...}], [...]], arrow }
   */
  function parseReaction(input) {
    let s = String(input).replace(/½/g, '1/2').replace(/\s\+\s/g, '§');
    s = normalizeUnicode(s.replace(/§/g, '\u0000')).replace(/\u0000/g, '§');
    if (!s) fail('답을 입력하세요.');
    let arrow = null, at = -1;
    for (const a of ARROWS) { const k = s.indexOf(a); if (k >= 0) { arrow = a; at = k; break; } }
    if (at < 0) fail('화살표(→ 또는 ->)가 필요합니다.');
    const L = s.slice(0, at), R = s.slice(at + arrow.length);
    for (const a of ARROWS) if (R.includes(a) && a !== '=') fail('화살표는 하나만 쓸 수 있습니다.');
    const side = (txt, name) => {
      if (!txt) fail(`${name}이 비어 있습니다.`);
      return splitSide(txt).map((tok) => {
        if (!tok) fail(`${name}에 비어 있는 항이 있습니다 ('+' 위치 확인).`);
        const m = tok.match(/^(\d+\/\d+|\d*\.\d+|\d+)?(.*)$/);
        const coef = parseCoef(m[1]);
        if (coef[0] <= 0) fail('계수는 양수여야 합니다.');
        const sp = parseSpecies(m[2] || fail(`'${tok}'에 화학종이 없습니다.`));
        return Object.assign({ coef }, sp);
      });
    };
    return { sides: [side(L, '반응물'), side(R, '생성물')], arrow: arrow === '=' ? '->' : arrow };
  }

  /* 원자·전하 보존 검사. 어긋난 원소 목록(전하는 'charge') */
  function reactionImbalance(r) {
    const tot = new Map();
    const add = (k, v) => tot.set(k, (tot.get(k) || 0) + v);
    r.sides.forEach((side, si) => side.forEach((t) => {
      const w = (si ? -1 : 1) * t.coef[0] / t.coef[1];
      for (const [el, n] of t.counts) add(el, n * w);
      add('charge', t.charge * w);
    }));
    return [...tot].filter(([, v]) => Math.abs(v) > 1e-9).map(([k]) => k);
  }

  function sideMap(side) {
    const m = new Map();
    for (const t of side) { const o = m.get(t.key) || [0, 1]; m.set(t.key, rat(o[0] * t.coef[1] + t.coef[0] * o[1], o[1] * t.coef[1])); }
    return m;
  }

  /* mode: 'proportional'(배수 허용, 기본) | 'lowest'(가장 간단한 정수비) | 'exact'(정답 계수 그대로) */
  function reactionMatch(sub, ans, mode) {
    let ratio = null;
    for (let k = 0; k < 2; k++) {
      const a = sideMap(ans.sides[k]), b = sideMap(sub.sides[k]);
      if (a.size !== b.size) return false;
      for (const [key, ca] of a) {
        const cb = b.get(key);
        if (!cb) return false;
        const r = rat(cb[0] * ca[1], cb[1] * ca[0]);
        if (!ratio) ratio = r;
        else if (r[0] !== ratio[0] || r[1] !== ratio[1]) return false;
      }
    }
    if (mode === 'exact') return ratio[0] === 1 && ratio[1] === 1;
    if (mode === 'lowest') {
      const all = sub.sides.flat().map((t) => t.coef);
      if (all.some((c) => c[1] !== 1)) return false;
      return all.reduce((d, c) => gcd(d, c[0]), 0) === 1;
    }
    return true;
  }

  const REACTION_MODES = {
    proportional: '계수비 일치 (배수·분수 계수 허용)',
    lowest: '가장 간단한 정수비만 정답',
    exact: '정답에 적은 계수 그대로',
  };

  function gradeReaction(input, problem) {
    let sub;
    try { sub = parseReaction(input); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    const mode = (problem.reaction && problem.reaction.mode) || 'proportional';
    const ok = problem.answers.some((a) => { try { return reactionMatch(sub, parseReaction(a), mode); } catch (e) { return false; } });
    if (ok) return { verdict: 'AC' };
    const bad = reactionImbalance(sub);
    return { verdict: 'WA', message: bad.length ? '입력한 반응식이 맞지 않습니다: ' + bad.map((k) => (k === 'charge' ? '전하' : k)).join(', ') + ' 보존 안 됨' : undefined };
  }

  /* ───────────────────────── 구조식 (OpenChemLib) ───────────────────────── */

  let OCL = null;
  function setOCL(lib) { OCL = lib; }
  function ocl() { return OCL || g.OCL || fail('구조 채점 모듈(OpenChemLib)을 불러오지 못했습니다.'); }

  /* SMILES·molfile → 정규 ID 코드. stereo=false면 입체 정보를 지운다 */
  function structureKey(src, stereo) {
    const L = ocl();
    const t = String(src || '').trim();
    if (!t) fail('구조를 그리세요.');
    let m;
    const isMol = /M\s+END/.test(t);
    if (!isMol) {
      let d = 0;
      for (const c of t) { if (c === '(') d++; if (c === ')' && --d < 0) break; }
      if (d !== 0) fail('SMILES의 괄호가 맞지 않습니다.');
    }
    try { m = isMol ? L.Molecule.fromMolfile(String(src)) : L.Molecule.fromSmiles(t); } catch (e) { fail('구조를 해석할 수 없습니다.'); }
    if (!m.getAllAtoms()) fail('구조를 그리세요.');
    if (stereo === false) m.stripStereoInformation();
    return m.getIDCode();
  }

  function gradeStructure(input, problem) {
    const stereo = !(problem.structure && problem.structure.stereo === false);
    let key;
    try { key = structureKey(input, stereo); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    const ok = problem.answers.some((a) => { try { return structureKey(a, stereo) === key; } catch (e) { return false; } });
    return { verdict: ok ? 'AC' : 'WA' };
  }

  /* 객관식: 번호 하나(1, ①)를 정답 번호와 비교 */
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨';
  function parseChoice(input, count) {
    const s = String(input).replace(/\s+/g, '');
    const n = CIRCLED.includes(s) && s.length === 1 ? CIRCLED.indexOf(s) + 1 : /^\d+$/.test(s) ? +s : NaN;
    if (!Number.isInteger(n) || n < 1 || n > (count || 9)) fail(`1부터 ${count || 9} 사이의 번호 하나를 고르세요.`);
    return n;
  }
  /* 복수 선택: "1,3" → [1,3] (정렬·중복 제거) */
  function parseChoiceSet(input, count) {
    const items = String(input).split(/[,\s·]+/).filter(Boolean);
    if (!items.length) fail('번호를 하나 이상 고르세요.');
    return [...new Set(items.map((x) => parseChoice(x, count)))].sort((a, b) => a - b);
  }
  function gradeChoice(input, problem) {
    const count = (problem.choice && problem.choice.count) || 5;
    if (problem.choice && problem.choice.multi) {
      let got;
      try { got = parseChoiceSet(input, count).join(','); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
      return { verdict: problem.answers.some((a) => { try { return parseChoiceSet(a, count).join(',') === got; } catch (e) { return false; } }) ? 'AC' : 'WA' };
    }
    let n;
    try { n = parseChoice(input, count); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    return { verdict: problem.answers.some((a) => +a === n) ? 'AC' : 'WA' };
  }

  /* 단어·문장: 유니코드 정규화(NFKC) 뒤 앞뒤 공백과 끝 문장부호를 떼고 비교.
     옵션에 따라 띄어쓰기 전체 무시, 영문 대소문자 무시 */
  function normText(s, cfg) {
    let t = String(s).normalize('NFKC').trim().replace(/[.。!?！？]+$/, '').trim();
    if (!cfg || cfg.ignoreCase !== false) t = t.toLowerCase();
    t = (!cfg || cfg.ignoreSpace !== false) ? t.replace(/\s+/g, '') : t.replace(/\s+/g, ' ');
    return t;
  }
  function gradeText(input, problem) {
    const cfg = problem.text || {};
    const k = normText(input, cfg);
    if (!k) return { verdict: 'FORMAT', message: '답을 입력하세요.' };
    return { verdict: problem.answers.some((a) => normText(a, cfg) === k) ? 'AC' : 'WA' };
  }

  /* 소문항(여러 정답칸): inputs는 칸마다의 답 배열. 모든 칸이 맞아야 정답 */
  function gradeMulti(inputs, problem) {
    const parts = problem.parts || [];
    const arr = Array.isArray(inputs) ? inputs : [];
    const results = parts.map((part, i) => {
      const v = arr[i] == null ? '' : String(arr[i]).trim();
      if (!v) return { verdict: 'WA', message: '답을 입력하지 않음' };
      try { return grade(v, part); } catch (e) { return { verdict: 'FORMAT', message: e.message }; }
    });
    const ok = results.filter((r) => r.verdict === 'AC').length;
    if (ok === parts.length) return { verdict: 'AC', parts: results };
    const label = (i) => (parts[i].label || '(' + (i + 1) + ')');
    const fmt = results.findIndex((r) => r.verdict === 'FORMAT' || r.verdict === 'SIGFIG');
    const verdict = results.every((r) => r.verdict === 'AC' || r.verdict === 'SIGFIG') ? 'SIGFIG' : 'WA';
    return { verdict, parts: results, message: `소문항 ${parts.length}개 중 ${ok}개 맞음` + (fmt >= 0 && verdict === 'WA' ? ` · ${label(fmt)} ${results[fmt].message || ''}` : '') };
  }

  function grade(input, problem) {
    if (problem.type === 'multi') return gradeMulti(input, problem);
    if (problem.type === 'choice') return gradeChoice(input, problem);
    if (problem.type === 'text') return gradeText(input, problem);
    if (problem.type === 'reaction') return gradeReaction(input, problem);
    if (problem.type === 'structure') return gradeStructure(input, problem);
    return problem.type === 'formula' ? gradeFormula(input, problem) : gradeNumeric(input, problem);
  }

  /* ───────────────────────── 표시용 ───────────────────────── */

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /*
   * 선형 표기 → HTML. chem=true면 원소·닫는 괄호 뒤의 숫자를 아래첨자로 표시.
   * '*'는 ×, '-'는 −로 바꾸어 보여준다(수식 모드).
   */
  function toHtml(str, chem) {
    if (chem) return toHtmlRaw(String(str).replace(/\^(\d*[+\-−])/g, '^{$1}').replace(/(?<!\{\d*)([A-Za-z\d)\]])([+\-−])(?=$|[\s,)\]}])/g, '$1^{$2}').replace(/<=>|<->/g, '⇌').replace(/->/g, '→'), chem).replace(/(\S)\+(?=\s*[A-Z0-9(e½])/g, '$1 + ').replace(/\s*([→⇌])\s*/g, ' $1 ');
    return toHtmlRaw(str, chem);
  }
  function toHtmlRaw(str, chem) {
    const s = String(str);
    let i = 0;
    function seq(stop, inBox) {
      let out = '';
      let prev = '';
      while (i < s.length && s[i] !== stop) {
        const c = s[i];
        if ((c === '^' || c === '_') && s[i + 1] === '{') {
          i += 2;
          const inner = seq('}', true);
          i++;
          out += c === '^' ? '<sup>' + inner + '</sup>' : '<sub>' + inner + '</sub>';
          prev = c === '_' ? 'L' : '';
          continue;
        }
        if (chem && !inBox && /\d/.test(c) && /[A-Za-z)\]]/.test(prev)) {
          let r = '';
          while (i < s.length && /\d/.test(s[i])) r += s[i++];
          out += '<sub>' + r + '</sub>';
          prev = 'L';
          continue;
        }
        if (!chem && c === '*') out += '×';
        else if (c === '-') out += '−';
        else if (c === '·' || (chem && (c === '*' || c === '.'))) out += '·';
        else out += esc(c);
        prev = c;
        i++;
      }
      return out;
    }
    let html = '';
    while (i < s.length) { html += seq(undefined, false); if (i < s.length) { html += esc(s[i]); i++; } }
    return html;
  }

  /* 수를 a × 10^b 꼴의 HTML로 */
  function numberHtml(v) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e-3 && a < 1e6) return esc(String(+v.toPrecision(10)));
    const [m, e] = v.toExponential(9).split('e');
    return esc(String(+m)) + ' × 10<sup>' + esc(String(+e)).replace('-', '−') + '</sup>';
  }

  const api = {
    ELEMENTS, ELSET, FORMULA_MODES, InputError,
    normalizeUnicode, parseNumber, sigFigInfo, withinTolerance, gradeNumeric,
    parseFormula, hill, gradeFormula, parseReaction, reactionImbalance, gradeReaction, REACTION_MODES, setOCL, structureKey, gradeStructure, gradeMulti, CIRCLED, parseChoice, parseChoiceSet, gradeChoice, normText, gradeText, grade, toHtml, numberHtml, esc,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.Judge = api;
})(this);

})(module, undefined);
const J = module.exports;
J.setOCL(OCL);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// 서비스 키: 예전 이름(SUPABASE_SERVICE_ROLE_KEY) 또는 새 키 목록(SUPABASE_SECRET_KEYS)
function secretKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { const m = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return m.default || Object.values(m)[0]; } catch (e) { return undefined; }
}
const COOL = [0, 10, 30, 60, 120, 300]; // 찍기 방지 대기(초): 객관식이 든 문제를 못 맞힌 상태에서 연속으로 틀릴 때

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'POST만 받습니다.' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL'), secretKey(), { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: ud, error: ue } = await admin.auth.getUser(jwt);
  if (ue || !ud || !ud.user) return reply({ error: '로그인이 필요합니다.' }, 401);
  const uid = ud.user.id;

  let body;
  try { body = await req.json(); } catch (e) { return reply({ error: '요청 형식 오류' }, 400); }
  const pid = Number(body.problem_id);
  const answer = body.answer;
  if (!Number.isInteger(pid)) return reply({ error: '문제 번호 오류' }, 400);
  if (JSON.stringify(answer ?? '').length > 200000) return reply({ error: '답이 너무 깁니다.' }, 400);

  const [{ data: prob }, { data: key }] = await Promise.all([
    admin.from('problems').select('data').eq('id', pid).maybeSingle(),
    admin.from('problem_keys').select('answers, solution').eq('problem_id', pid).maybeSingle(),
  ]);
  if (!prob || !key) return reply({ error: '문제를 찾을 수 없습니다.' }, 404);
  const p = structuredClone(prob.data);
  if (p.type === 'multi') p.parts = (p.parts || []).map((q, i) => ({ ...q, answers: (key.answers[i] || []).map(String) }));
  else p.answers = (key.answers || []).map(String);

  // 찍기 방지
  const hasChoice = p.type === 'choice' || (p.type === 'multi' && p.parts.some((q) => q.type === 'choice'));
  if (hasChoice) {
    const { data: mine } = await admin.from('submissions').select('verdict, created_at').eq('user_id', uid).eq('problem_id', pid).order('id');
    if (mine && mine.length && !mine.some((x) => x.verdict === 'AC')) {
      const wait = COOL[Math.min(mine.length, COOL.length - 1)] * 1000;
      const left = Math.ceil((new Date(mine[mine.length - 1].created_at).getTime() + wait - Date.now()) / 1000);
      if (left > 0) return reply({ error: `찍기 방지: ${left}초 뒤에 다시 제출할 수 있습니다.`, wait: left }, 429);
    }
  }

  let r;
  try { r = J.grade(p.type === 'multi' ? (Array.isArray(answer) ? answer.map(String) : []) : String(answer ?? ''), p); }
  catch (e) { r = { verdict: 'FORMAT', message: String(e && e.message || e) }; }
  const row = { user_id: uid, problem_id: pid, answer, verdict: r.verdict, parts: r.parts ? r.parts.map((x) => x.verdict) : null };
  const { data: ins, error: ie } = await admin.from('submissions').insert(row).select('id, created_at').single();
  if (ie) return reply({ error: '기록 저장 실패: ' + ie.message }, 500);
  return reply({
    verdict: r.verdict, message: r.message || '', parts: r.parts ? r.parts.map((x) => ({ verdict: x.verdict, message: x.message || '' })) : null,
    id: ins.id, at: ins.created_at, solution: r.verdict === 'AC' ? key.solution || '' : undefined,
  });
});
