/*
 * 웹 계산기 (TI-Nspire CX II 방식)
 *
 * 화면 오른쪽 아래 🖩 버튼으로 열고 닫는다. 입력은 사이트의 수식 입력기(NaturalEditor)를
 * 그대로 쓰므로 분수·지수·루트가 보이는 그대로 들어간다. 결과는 정확값(분수·π 배수)을
 * 찾으면 함께 보여 주고, 아니면 12자리 유효숫자로 적는다.
 *
 * 공개 API: Calc.toggle(), Calc.open(), Calc.close(), Calc.evalText(src, env)
 */
(function (g) {
  'use strict';

  const PREF = 'chem-oj:calc';
  const DEG = Math.PI / 180;

  /* ───────── 상수 ───────── */
  const CONST = {
    pi: Math.PI, π: Math.PI, e: Math.E,
    R: 8.314462618,            // J/(mol·K)
    Ratm: 0.0820573660809596,  // L·atm/(mol·K)
    Na: 6.02214076e23, NA: 6.02214076e23,
    F: 96485.33212,            // C/mol
    kB: 1.380649e-23, h: 6.62607015e-34, hbar: 1.054571817e-34,
    c: 299792458, me: 9.1093837015e-31, mp: 1.67262192369e-27,
    u: 1.66053906660e-27, eV: 1.602176634e-19, qe: 1.602176634e-19,
    g0: 9.80665, atm: 101325, Rinf: 10973731.568160,
  };

  const fact = (n) => {
    if (n < 0 || Math.abs(n - Math.round(n)) > 1e-9) throw new Error('계승은 0 이상 정수만 됩니다');
    if (n > 170) throw new Error('너무 큽니다');
    let r = 1;
    for (let i = 2; i <= Math.round(n); i++) r *= i;
    return r;
  };
  const nCr = (n, r) => fact(n) / (fact(r) * fact(n - r));
  const nPr = (n, r) => fact(n) / fact(n - r);
  const gcd2 = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { [a, b] = [b, a % b]; } return a; };

  /* ───────── 식 해석기 ───────── */
  // 선형 표기(수식 입력기가 내보내는 ^{…}, {a}/{b}, √{…}, ×, ÷, π)와 보통 ASCII를 함께 받는다
  function tokenize(src) {
    const s = String(src).replace(/\s+/g, ' ');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ' ') { i++; continue; }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        if (/[eE]/.test(s[j] || '') && /[0-9+-]/.test(s[j + 1] || '')) { j++; if (/[+-]/.test(s[j])) j++; while (j < s.length && /[0-9]/.test(s[j])) j++; }
        out.push({ t: 'num', v: parseFloat(s.slice(i, j)) });
        i = j; continue;
      }
      if (/[A-Za-zα-ωΑ-Ω_]/.test(ch)) {
        let j = i;
        while (j < s.length && /[A-Za-z0-9α-ωΑ-Ω_]/.test(s[j])) j++;
        out.push({ t: 'id', v: s.slice(i, j) });
        i = j; continue;
      }
      if (ch === 'π') { out.push({ t: 'id', v: 'π' }); i++; continue; }
      if (ch === '√') { out.push({ t: 'op', v: '√' }); i++; continue; }
      if (ch === '×' || ch === '·' || ch === '∙' || ch === '*') { out.push({ t: 'op', v: '*' }); i++; continue; }
      if (ch === '÷') { out.push({ t: 'op', v: '/' }); i++; continue; }
      if (ch === '−' || ch === '–') { out.push({ t: 'op', v: '-' }); i++; continue; }
      if (ch === '→') { out.push({ t: 'op', v: '→' }); i++; continue; }
      if (ch === '°') { out.push({ t: 'op', v: '°' }); i++; continue; }
      if (s.startsWith(':=', i)) { out.push({ t: 'op', v: ':=' }); i += 2; continue; }
      if (s.startsWith('->', i)) { out.push({ t: 'op', v: '→' }); i += 2; continue; }
      if (s.startsWith('**', i)) { out.push({ t: 'op', v: '^' }); i += 2; continue; }
      if ('+-*/^(){}[],!|'.includes(ch)) { out.push({ t: 'op', v: ch }); i++; continue; }
      throw new Error(`알 수 없는 글자: ${ch}`);
    }
    return out;
  }

  const FN1 = {
    sin: (x, m) => Math.sin(m), cos: (x, m) => Math.cos(m), tan: (x, m) => Math.tan(m),
  };

  function parse(src, env) {
    const toks = tokenize(src);
    let p = 0;
    const deg = env.deg;
    const peek = () => toks[p];
    const eat = (v) => { const t = toks[p]; if (t && t.t === 'op' && t.v === v) { p++; return true; } return false; };
    const ang = (x) => (deg ? x * DEG : x);          // 각도 입력
    const unang = (x) => (deg ? x / DEG : x);        // 각도 결과

    const FNS = {
      sin: (a) => Math.sin(ang(a)), cos: (a) => Math.cos(ang(a)), tan: (a) => Math.tan(ang(a)),
      asin: (a) => unang(Math.asin(a)), acos: (a) => unang(Math.acos(a)), atan: (a) => unang(Math.atan(a)),
      arcsin: (a) => unang(Math.asin(a)), arccos: (a) => unang(Math.acos(a)), arctan: (a) => unang(Math.atan(a)),
      sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
      asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
      ln: Math.log, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs,
      sign: Math.sign, floor: Math.floor, ceil: Math.ceil, int: Math.trunc,
      log: (a, b) => (b == null ? Math.log10(a) : Math.log(a) / Math.log(b)),
      log10: Math.log10, log2: Math.log2,
      round: (a, b) => (b == null ? Math.round(a) : Math.round(a * 10 ** b) / 10 ** b),
      min: (...a) => Math.min(...a), max: (...a) => Math.max(...a),
      nCr: (n, r) => nCr(n, r), nPr: (n, r) => nPr(n, r), ncr: (n, r) => nCr(n, r), npr: (n, r) => nPr(n, r),
      gcd: (a, b) => gcd2(a, b), lcm: (a, b) => Math.abs(a * b) / gcd2(a, b), mod: (a, b) => ((a % b) + b) % b,
      pH: (a) => -Math.log10(a), pOH: (a) => -Math.log10(a), p: (a) => -Math.log10(a),
    };

    function args() {
      const list = [];
      if (!eat('(')) throw new Error('함수 뒤에는 괄호가 와야 합니다');
      if (eat(')')) return list;
      for (;;) {
        list.push(expr());
        if (eat(',')) continue;
        if (eat(')')) break;
        throw new Error('괄호를 닫아 주세요');
      }
      return list;
    }

    function primary() {
      const t = peek();
      if (!t) throw new Error('식이 끝나지 않았습니다');
      if (t.t === 'num') { p++; return t.v; }
      if (t.t === 'op' && (t.v === '-' || t.v === '+')) { p++; const v = unary(); return t.v === '-' ? -v : v; }
      if (t.t === 'op' && t.v === '√') { p++; return Math.sqrt(power()); }
      if (t.t === 'op' && (t.v === '(' || t.v === '{' || t.v === '[')) {
        p++;
        const nxt = peek();
        if (nxt && nxt.t === 'op' && (nxt.v === ')' || nxt.v === '}' || nxt.v === ']')) throw new Error('빈 칸이 있습니다');
        const v = expr();
        if (!(eat(')') || eat('}') || eat(']'))) throw new Error('괄호를 닫아 주세요');
        return v;
      }
      if (t.t === 'op' && t.v === '|') { p++; const v = expr(); if (!eat('|')) throw new Error('| 를 닫아 주세요'); return Math.abs(v); }
      if (t.t === 'id') {
        p++;
        const name = t.v;
        const nx = peek();
        if (nx && nx.t === 'op' && nx.v === '(' && (FNS[name] || FNS[name.toLowerCase()])) {
          const f = FNS[name] || FNS[name.toLowerCase()];
          return f(...args());
        }
        if (Object.prototype.hasOwnProperty.call(env.vars, name)) return env.vars[name];
        if (Object.prototype.hasOwnProperty.call(CONST, name)) return CONST[name];
        const low = Object.keys(CONST).find((k) => k.toLowerCase() === name.toLowerCase());
        if (low) return CONST[low];
        throw new Error(`모르는 이름: ${name}`);
      }
      throw new Error('식을 읽을 수 없습니다');
    }

    function postfix() {
      let v = primary();
      for (;;) {
        if (eat('!')) { v = fact(v); continue; }
        if (eat('°')) { v = v * DEG; continue; }
        break;
      }
      return v;
    }

    function power() {
      const base = postfix();
      if (eat('^')) return Math.pow(base, unary());
      return base;
    }

    function unary() {
      if (eat('-')) return -unary();
      if (eat('+')) return unary();
      return power();
    }

    const startsValue = () => {
      const t = peek();
      if (!t) return false;
      if (t.t === 'num' || t.t === 'id') return true;
      return t.t === 'op' && (t.v === '(' || t.v === '{' || t.v === '√');
    };

    function term() {
      let v = unary();
      for (;;) {
        if (eat('*')) { v *= unary(); continue; }
        if (eat('/')) { v /= unary(); continue; }
        if (startsValue()) { v *= unary(); continue; }   // 2π, 3(4+5) 처럼 붙여 쓴 곱
        break;
      }
      return v;
    }

    function expr() {
      let v = term();
      for (;;) {
        if (eat('+')) { v += term(); continue; }
        if (eat('-')) { v -= term(); continue; }
        break;
      }
      return v;
    }

    // 저장: name := 식  /  식 → name
    let store = null;
    if (toks.length > 2 && toks[0].t === 'id' && toks[1].t === 'op' && toks[1].v === ':=') { store = toks[0].v; p = 2; }
    const v = expr();
    if (p < toks.length) {
      if (eat('→')) {
        const t = peek();
        if (!t || t.t !== 'id') throw new Error('→ 뒤에는 이름을 적어 주세요');
        store = t.v; p++;
      }
    }
    if (p < toks.length) throw new Error('식에 남는 부분이 있습니다');
    if (!isFinite(v)) throw new Error(Number.isNaN(v) ? '계산할 수 없습니다' : '값이 너무 큽니다');
    if (store) {
      if (Object.prototype.hasOwnProperty.call(CONST, store)) throw new Error(`${store} 는 정해진 상수라 바꿀 수 없습니다`);
      env.vars[store] = v;
    }
    return { v, store };
  }


  /* ───────── LaTeX → 계산식 ───────── */
  const LFN = new Set(['sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
    'asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh', 'ln', 'log', 'exp', 'min', 'max', 'abs', 'gcd', 'mod', 'round']);
  function latexToCalc(lx) {
    const s = String(lx || '');
    let i = 0;
    function group() {
      if (s[i] !== '{') { return s[i] ? latexToCalc(s[i++]) : ''; }
      i++;
      let d = 1;
      const st = i;
      while (i < s.length && d) { if (s[i] === '{') d++; else if (s[i] === '}') d--; if (d) i++; }
      const inner = s.slice(st, i);
      i++;
      return latexToCalc(inner);
    }
    function optArg() {
      if (s[i] !== '[') return null;
      const st = ++i;
      while (i < s.length && s[i] !== ']') i++;
      const v = s.slice(st, i); i++;
      return latexToCalc(v);
    }
    function cmd(name) {
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') { const a = group(), b = group(); return `((${a})/(${b}))`; }
      if (name === 'sqrt') { const n = optArg(); const a = group(); return n ? `((${a})^(1/(${n})))` : `sqrt(${a})`; }
      if (['mathrm', 'mathit', 'mathbf', 'mathsf', 'text', 'textrm', 'operatorname', 'mathup', 'textup'].includes(name)) return group();
      if (name === 'placeholder') { optArg(); group(); return '()'; }
      if (['times', 'cdot', 'cdotp', 'ast', 'bullet', 'centerdot'].includes(name)) return '*';
      if (name === 'div') return '/';
      if (name === 'pi') return 'pi';
      if (name === 'exponentialE') return 'e';
      if (name === 'degree' || name === 'circ') return '°';
      if (name === 'rightarrow' || name === 'to' || name === 'longrightarrow') return '→';
      if (['left', 'right', 'bigl', 'bigr', 'displaystyle', 'limits', 'quad', 'qquad'].includes(name)) return '';
      if (name === '%' || name === '&' || name === '$') return '';
      if (name === ',' || name === ';' || name === ':' || name === ' ' || name === '!') return ' ';
      if (LFN.has(name)) return name;
      return name;   // 모르는 이름은 그대로 두고, 해석기가 상수·변수로 찾아본다
    }
    let out = '';
    while (i < s.length) {
      const c = s[i];
      if (c === '\\') {
        i++;
        let name = '';
        if (/[A-Za-z]/.test(s[i])) { while (i < s.length && /[A-Za-z]/.test(s[i])) name += s[i++]; }
        else name = s[i++] || '';
        out += cmd(name);
        continue;
      }
      if (c === '^') { i++; out += '^(' + group() + ')'; continue; }
      if (c === '_') { i++; out += group(); continue; }        // 아래첨자는 이름에 이어 붙인다 (k_B → kB)
      if (c === '{') { out += '(' + group() + ')'; continue; }
      if (c === '}') { i++; continue; }
      if (c === '~') { out += ' '; i++; continue; }
      out += c; i++;
    }
    return out;
  }

  function evalText(src, env) { return parse(src, env); }

  /* ───────── 결과 꾸미기 ───────── */
  function fmtNum(v, sig) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e12 || a < 1e-6) {
      const s = v.toExponential(Math.max(0, (sig || 12) - 1)).replace(/\.?0+e/, 'e');
      const [m, ex] = s.split('e');
      return { mant: m, exp: +ex };
    }
    let s = v.toPrecision(sig || 12);
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    if (s.includes('e')) { const [m, ex] = s.split('e'); return { mant: m, exp: +ex }; }
    return s;
  }
  const numLatex = (v, sig) => {
    const f = fmtNum(v, sig);
    return typeof f === 'string' ? f : `${f.mant}\\times10^{${f.exp}}`;
  };
  const numText = (v, sig) => {
    const f = fmtNum(v, sig);
    return typeof f === 'string' ? f : `${f.mant}e${f.exp}`;
  };

  // 분수나 π 배수로 딱 떨어지면 정확값을 찾는다 (분모 10000 이하)
  function ratio(x) {
    if (!isFinite(x) || x === 0) return null;
    let [h1, h0, k1, k0] = [1, 0, 0, 1];
    let b = x;
    for (let i = 0; i < 30; i++) {
      const a = Math.floor(b);
      [h1, h0] = [a * h1 + h0, h1];
      [k1, k0] = [a * k1 + k0, k1];
      if (k1 > 1000) return null;
      if (Math.abs(x - h1 / k1) <= Math.abs(x) * 1e-13) return k1 === 1 ? null : { n: h1, d: k1 };
      const f = b - a;
      if (f < 1e-13) return null;
      b = 1 / f;
    }
    return null;
  }
  function exactLatex(v) {
    if (Math.abs(v) < 1e-12) return null;
    if (Math.abs(v) < 1e10 && Math.abs(v - Math.round(v)) < Math.abs(v) * 1e-13) return null; // 정수는 그대로
    const r = ratio(v);
    if (r && r.d <= 100 && Math.abs(r.n) <= 10000) return `${r.n < 0 ? '-' : ''}\\frac{${Math.abs(r.n)}}{${r.d}}`;
    const rp = ratio(v / Math.PI);
    if (rp && Math.abs(rp.n) < 1000 && rp.d < 1000) { const n = Math.abs(rp.n); return `${rp.n < 0 ? '-' : ''}\\frac{${n === 1 ? '' : n}\\pi}{${rp.d}}`; }
    if (Math.abs(v / Math.PI - Math.round(v / Math.PI)) < 1e-13 && Math.abs(v / Math.PI) < 1000) {
      const k = Math.round(v / Math.PI);
      return k === 1 ? '\\pi' : k === -1 ? '-\\pi' : `${k}\\pi`;
    }
    if (v > 0) {                              // √2, √2/2 꼴
      const sq = v * v;
      if (Math.abs(sq - Math.round(sq)) < sq * 1e-13 && Math.round(sq) <= 10000) return `\\sqrt{${Math.round(sq)}}`;
      const rs = ratio(sq);
      if (rs && rs.d <= 50 && rs.n <= 1000) {
        const inner = rs.n * rs.d;
        if (inner <= 1e6) return `\\frac{\\sqrt{${inner}}}{${rs.d}}`;
      }
    }
    return null;
  }

  const kat = (lx) => {
    try { return g.katex ? g.katex.renderToString(lx, { throwOnError: false, displayMode: false }) : esc(lx); }
    catch (e) { return esc(lx); }
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ───────── 키 배치 (TI-Nspire 방식) ───────── */
  const K = (label, act, cls, title) => ({ label, act, cls: cls || '', title: title || '' });
  const I = (lx) => ({ ins: lx });
  const TABS = {
    main: {
      name: '기본',
      rows: [
        [K('x²', I('^{2}'), 'f'), K('^', I('^{#?}'), 'f', '거듭제곱'), K('√', I('\\sqrt{#?}'), 'f'), K('π', I('\\pi'), 'f'), K('(', I('(')), K(')', I(')'))],
        [K('sin', I('\\sin(#?)'), 'f'), K('cos', I('\\cos(#?)'), 'f'), K('tan', I('\\tan(#?)'), 'f'), K('ln', I('\\ln(#?)'), 'f'), K('log', I('\\log(#?)'), 'f'), K('eˣ', I('e^{#?}'), 'f')],
        [K('7', I('7')), K('8', I('8')), K('9', I('9')), K('×', I('\\times'), 'o'), K('÷', I('\\div'), 'o'), K('⌫', { cmd: 'deleteBackward' }, 'o', '지우기')],
        [K('4', I('4')), K('5', I('5')), K('6', I('6')), K('+', I('+'), 'o'), K('−', I('-'), 'o'), K('C', { clear: 1 }, 'o', '입력 지우기')],
        [K('1', I('1')), K('2', I('2')), K('3', I('3')), K('a/b', I('\\frac{#@}{#?}'), 'o', '분수'), K('EE', I('\\times10^{#?}'), 'o', '10의 거듭제곱'), K('(-)', I('-'), 'o', '음수 부호')],
        [K('0', I('0')), K('.', I('.')), K(',', I(',')), K('ans', I('ans'), 'o', '바로 앞 결과'), K('enter', { run: 1 }, 'go w2', '계산')],
      ],
    },
    fn: {
      name: '함수',
      rows: [
        [K('sin⁻¹', I('\\arcsin(#?)'), 'f'), K('cos⁻¹', I('\\arccos(#?)'), 'f'), K('tan⁻¹', I('\\arctan(#?)'), 'f'), K('sinh', I('\\sinh(#?)'), 'f'), K('cosh', I('\\cosh(#?)'), 'f'), K('tanh', I('\\tanh(#?)'), 'f')],
        [K('10ˣ', I('10^{#?}'), 'f'), K('eˣ', I('e^{#?}'), 'f'), K('x⁻¹', I('^{-1}'), 'f'), K('ⁿ√', I('\\sqrt[#?]{#@}'), 'f', 'n제곱근'), K('|x|', I('abs(#?)'), 'f'), K('n!', I('!'), 'f')],
        [K('nCr', I('nCr(#?,#?)'), 'f'), K('nPr', I('nPr(#?,#?)'), 'f'), K('gcd', I('gcd(#?,#?)'), 'f'), K('mod', I('mod(#?,#?)'), 'f'), K('round', I('round(#?,#?)'), 'f'), K('log₂', I('log2(#?)'), 'f')],
        [K('pH', I('pH(#?)'), 'f', '−log₁₀'), K('min', I('min(#?,#?)'), 'f'), K('max', I('max(#?,#?)'), 'f'), K('°', I('°'), 'f', '도 단위'), K(':=', I(':='), 'o', '변수에 저장'), K('→', I('\\rightarrow'), 'o', '값을 변수에 저장')],
        [K('x', I('x'), 'o'), K('y', I('y'), 'o'), K('a', I('a'), 'o'), K('b', I('b'), 'o'), K('n', I('n'), 'o'), K('⌫', { cmd: 'deleteBackward' }, 'o')],
      ],
    },
    cst: {
      name: '상수',
      rows: [
        [K('R', I('R'), 'f', '기체 상수 8.314462618 J/(mol·K)'), K('R(atm)', I('Ratm'), 'f', '0.082057 L·atm/(mol·K)'), K('N<sub>A</sub>', I('Na'), 'f', '6.02214076×10²³ /mol')],
        [K('F', I('F'), 'f', '패러데이 상수 96485.33 C/mol'), K('k<sub>B</sub>', I('kB'), 'f', '1.380649×10⁻²³ J/K'), K('h', I('h'), 'f', '6.62607015×10⁻³⁴ J·s')],
        [K('ħ', I('hbar'), 'f', '1.054571817×10⁻³⁴ J·s'), K('c', I('c'), 'f', '299792458 m/s'), K('e<sub>charge</sub>', I('qe'), 'f', '1.602176634×10⁻¹⁹ C')],
        [K('m<sub>e</sub>', I('me'), 'f', '9.1093837×10⁻³¹ kg'), K('m<sub>p</sub>', I('mp'), 'f', '1.67262192×10⁻²⁷ kg'), K('u', I('u'), 'f', '원자 질량 단위 1.66053907×10⁻²⁷ kg')],
        [K('eV', I('eV'), 'f', '1.602176634×10⁻¹⁹ J'), K('atm', I('atm'), 'f', '101325 Pa'), K('R<sub>∞</sub>', I('Rinf'), 'f', '뤼드베리 상수 10973731.568 /m')],
      ],
    },
  };

  /* ───────── 화면 ───────── */
  const Calc = {
    root: null, fab: null, ed: null, tab: 'main', deg: false, folded: false, pos: { x: 0, y: 0 },
    env: { vars: {}, deg: false, ans: 0 },
    hist: [],
    lastEd: null,

    ensure() {
      if (this.root && document.body.contains(this.root)) return;
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'calc-fab';
      fab.title = '계산기 열기';
      fab.innerHTML = '🖩 계산기';
      fab.addEventListener('click', () => this.open());
      document.body.appendChild(fab);
      this.fab = fab;

      const r = document.createElement('div');
      r.className = 'calc';
      r.hidden = true;
      r.setAttribute('role', 'dialog');
      r.setAttribute('aria-label', '계산기');
      r.innerHTML = `
        <div class="calc-bar">
          <b>계산기</b>
          <button type="button" class="calc-deg" data-act="deg" title="각도 단위 바꾸기">RAD</button>
          <span class="calc-sp"></span>
          <button type="button" class="calc-x" data-act="wipe" title="기록 지우기">기록 지우기</button>
          <button type="button" class="calc-x" data-act="fold" title="키패드 접기/펴기">⌄</button>
          <button type="button" class="calc-x" data-act="close" title="계산기 닫기">✕</button>
        </div>
        <div class="calc-scr" id="calc-scr"></div>
        <div class="calc-inrow"><div class="calc-in" id="calc-in"></div>
          <button type="button" class="calc-go" data-act="run" title="계산 (Enter)">=</button></div>
        <div class="calc-tabs">${Object.entries(TABS).map(([id, t]) => `<button type="button" class="calc-tab${id === this.tab ? ' on' : ''}" data-tab="${id}">${t.name}</button>`).join('')}
          <span class="calc-sp"></span><button type="button" class="calc-tab" data-act="toans" title="결과를 답 칸에 넣기">답 칸에 넣기</button></div>
        <div class="calc-keys" id="calc-keys"></div>`;
      document.body.appendChild(r);
      this.root = r;

      const keep = (ev) => { if (ev.target.closest('button')) ev.preventDefault(); };
      r.addEventListener('mousedown', keep);
      r.addEventListener('pointerdown', keep);
      r.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.tab) { this.tab = b.dataset.tab; this.renderKeys(); return; }
        const a = b.dataset.act;
        if (a === 'close') return this.close();
        if (a === 'deg') return this.setDeg(!this.deg);
        if (a === 'wipe') { this.hist = []; this.renderScreen(); return; }
        if (a === 'fold') return this.setFold(!this.folded);
        if (a === 'run') return this.run();
        if (a === 'toans') return this.toAnswer();
        if (b.dataset.k) {
          const [ri, ci] = b.dataset.k.split(',').map(Number);
          this.press(TABS[this.tab].rows[ri][ci].act);
        }
      });
      // 기록에서 식을 누르면 입력칸으로 다시 가져온다
      r.addEventListener('click', (ev) => {
        const h = ev.target.closest('.calc-h');
        if (h && h.dataset.src) { this.ed.setLatex(h.dataset.src); this.ed.focus(); }
      });

      const host = r.querySelector('#calc-in');
      this.ed = new g.NaturalEditor(host, {
        mode: 'numeric', label: '계산식', keypad: false,
        onEnter: () => this.run(),
      });
      this.ed.noKeypad = true;
      this.renderKeys();
      this.renderScreen();
      this.armDrag();
      try { this.setDeg(localStorage.getItem(PREF + ':deg') === 'deg'); } catch (e) { /* 저장소 없음 */ }
      try { this.setFold(localStorage.getItem(PREF + ':fold') === 'on'); } catch (e) { /* 저장소 없음 */ }
      this.loadPos();
    },

    /* 제목 줄을 끌어서 옮긴다 */
    armDrag() {
      const bar = this.root.querySelector('.calc-bar');
      let sx = 0, sy = 0, ox = 0, oy = 0, id = null;
      const down = (e) => {
        if (e.target.closest('button')) return;
        const r = this.root.getBoundingClientRect();
        ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY; id = e.pointerId;
        this.place(ox, oy);
        bar.setPointerCapture(id);
        this.root.classList.add('dragging');
        e.preventDefault();
      };
      const move = (e) => {
        if (id == null || e.pointerId !== id) return;
        this.place(ox + e.clientX - sx, oy + e.clientY - sy);
      };
      const up = (e) => {
        if (id == null) return;
        try { bar.releasePointerCapture(id); } catch (err) { /* 이미 놓음 */ }
        id = null;
        this.root.classList.remove('dragging');
        this.savePos();
      };
      bar.addEventListener('pointerdown', down);
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
      bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.reset(); });
      window.addEventListener('resize', () => { if (this.root && !this.root.hidden && this.root.classList.contains('moved')) this.place(this.pos.x, this.pos.y); });
    },

    /* 화면 밖으로 나가지 않게 가둔다 */
    place(x, y) {
      const r = this.root.getBoundingClientRect();
      const w = r.width, h = r.height;
      const maxX = Math.max(0, innerWidth - w), maxY = Math.max(0, innerHeight - h);
      const nx = Math.min(Math.max(0, x), maxX);
      const ny = Math.min(Math.max(0, y), maxY);
      this.pos = { x: nx, y: ny };
      this.root.classList.add('moved');
      this.root.style.left = nx + 'px';
      this.root.style.top = ny + 'px';
      this.root.style.right = 'auto';
      this.root.style.bottom = 'auto';
    },
    savePos() {
      try { localStorage.setItem(PREF + ':pos', JSON.stringify(this.pos)); } catch (e) { /* 저장소 없음 */ }
    },
    loadPos() {
      let p = null;
      try { p = JSON.parse(localStorage.getItem(PREF + ':pos') || 'null'); } catch (e) { p = null; }
      if (p && isFinite(p.x) && isFinite(p.y)) requestAnimationFrame(() => this.place(p.x, p.y));
    },
    reset() {
      this.root.classList.remove('moved');
      this.root.style.left = this.root.style.top = this.root.style.right = this.root.style.bottom = '';
      try { localStorage.removeItem(PREF + ':pos'); } catch (e) { /* 저장소 없음 */ }
    },
    setFold(v) {
      this.folded = !!v;
      this.root.classList.toggle('folded', this.folded);
      const b = this.root.querySelector('[data-act="fold"]');
      if (b) { b.textContent = this.folded ? '⌃' : '⌄'; b.title = this.folded ? '키패드 펴기' : '키패드 접기'; }
      try { localStorage.setItem(PREF + ':fold', this.folded ? 'on' : 'off'); } catch (e) { /* 저장소 없음 */ }
      if (this.root.classList.contains('moved')) requestAnimationFrame(() => this.place(this.pos.x, this.pos.y));
    },

    setDeg(v) {
      this.deg = !!v;
      this.env.deg = this.deg;
      const b = this.root.querySelector('.calc-deg');
      if (b) b.textContent = this.deg ? 'DEG' : 'RAD';
      try { localStorage.setItem(PREF + ':deg', this.deg ? 'deg' : 'rad'); } catch (e) { /* 저장소 없음 */ }
    },

    press(act) {
      const e = this.ed;
      if (!e) return;
      if (act.ins != null) e.insert(act.ins);
      else if (act.cmd) e.command(act.cmd);
      else if (act.clear) e.clear();
      else if (act.run) this.run();
      e.mf.focus();
    },

    run() {
      const latex = this.ed.getLatex();
      const src = latexToCalc(latex).replace(/\s+/g, ' ').trim();
      if (!src) return;
      const text = src.replace(/\bans\b/g, `(${this.env.ans})`);
      let item;
      try {
        const { v, store } = evalText(text, this.env);
        this.env.ans = v;
        this.env.vars.ans = v;
        item = { src, latex, v, store, exact: exactLatex(v) };
      } catch (err) {
        item = { src, latex, err: err.message || String(err) };
      }
      this.hist.push(item);
      if (this.hist.length > 40) this.hist.shift();
      this.renderScreen();
      this.ed.clear();
      this.ed.mf.focus();
    },

    toAnswer() {
      const last = [...this.hist].reverse().find((x) => !x.err);
      const ed = this.lastEd;
      if (!last) return this.flash('계산한 값이 없습니다.');
      if (!ed || !document.body.contains(ed.el)) return this.flash('먼저 답 칸을 한 번 누르세요.');
      ed.insert(numText(last.v).replace(/e([+-]?\d+)/, '\\times10^{$1}'));
      this.flash('답 칸에 넣었습니다.');
    },

    flash(msg) {
      const s = this.root.querySelector('#calc-scr');
      const p = document.createElement('p');
      p.className = 'calc-flash';
      p.textContent = msg;
      s.appendChild(p);
      s.scrollTop = s.scrollHeight;
      setTimeout(() => p.remove(), 2200);
    },

    renderKeys() {
      this.root.querySelectorAll('.calc-tab[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
      const rows = TABS[this.tab].rows;
      this.root.querySelector('#calc-keys').innerHTML = rows.map((row, ri) => `<div class="calc-row c${row.reduce((n, x) => n + (/\bw2\b/.test(x.cls) ? 2 : 1), 0)}">` + row.map((x, ci) =>
        `<button type="button" class="calc-k ${x.cls}" data-k="${ri},${ci}"${x.title ? ` title="${esc(x.title)}"` : ''}>${x.label}</button>`).join('') + '</div>').join('');
    },

    renderScreen() {
      const s = this.root.querySelector('#calc-scr');
      if (!this.hist.length) {
        s.innerHTML = '<p class="calc-help">식을 쓰고 <b>enter</b>를 누르세요. <code>2π</code>, <code>3(4+5)</code>처럼 붙여 써도 곱으로 봅니다. <code>ans</code>는 바로 앞 결과, <code>a:=3</code>으로 변수에 저장합니다. R, N<sub>A</sub>, F 같은 상수는 상수 탭에 있습니다.</p>';
        return;
      }
      s.innerHTML = this.hist.map((x) => {
        const inHtml = `<div class="calc-h" data-src="${esc(x.latex || '')}" title="눌러서 다시 입력">${kat(x.latex || x.src)}</div>`;
        if (x.err) return `<div class="calc-item">${inHtml}<div class="calc-r err">${esc(x.err)}</div></div>`;
        const main = x.exact || numLatex(x.v);
        const approx = x.exact ? `<div class="calc-ap">≈ ${kat(numLatex(x.v))}</div>` : '';
        const st = x.store ? `<span class="calc-st">${esc(x.store)} 에 저장</span>` : '';
        return `<div class="calc-item">${inHtml}<div class="calc-r">${kat(main)}${st}</div>${approx}</div>`;
      }).join('');
      s.scrollTop = s.scrollHeight;
    },

    open() {
      this.ensure();
      this.root.hidden = false;
      if (this.root.classList.contains('moved')) requestAnimationFrame(() => this.place(this.pos.x, this.pos.y));
      this.fab.hidden = true;
      try { localStorage.setItem(PREF, 'on'); } catch (e) { /* 저장소 없음 */ }
      this.ed.mf.focus();
    },
    close() {
      if (!this.root) return;
      this.root.hidden = true;
      this.fab.hidden = false;
      try { localStorage.setItem(PREF, 'off'); } catch (e) { /* 저장소 없음 */ }
    },
    toggle() { if (!this.root || this.root.hidden) this.open(); else this.close(); },

    boot() {
      this.ensure();
      let on = false;
      try { on = localStorage.getItem(PREF) === 'on'; } catch (e) { /* 저장소 없음 */ }
      if (on) { this.root.hidden = false; this.fab.hidden = true; } else { this.root.hidden = true; this.fab.hidden = false; }
    },
  };

  // 답 칸을 기억해 둔다(계산 결과를 넣을 곳)
  if (typeof document !== 'undefined') {
    document.addEventListener('focusin', () => {
      const a = g.NaturalEditor && g.NaturalEditor.active;
      if (a && Calc.ed && a !== Calc.ed) Calc.lastEd = a;
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && Calc.root && !Calc.root.hidden) { Calc.close(); }
    });
  }

  Calc.evalText = (src, env) => evalText(src, env || { vars: {}, deg: false, ans: 0 });
  Calc.fmt = numText;
  Calc.exactLatex = exactLatex;
  g.Calc = Calc;
  Calc.latexToCalc = latexToCalc;
  if (typeof module !== 'undefined') module.exports = { evalText, numText, exactLatex, CONST, latexToCalc };
})(typeof window !== 'undefined' ? window : this);
