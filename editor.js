/*
 * 수식 입력기(NaturalEditor)와 화면 아래 키보드(Keypad)
 *
 * GeoGebra처럼 보이는 그대로 입력한다: 분수·지수·아래첨자·루트가 상자로 바로 그려진다.
 * 편집 엔진은 MathLive(<math-field>, MIT)이고, 키보드는 이 사이트가 직접 그린다.
 * 값은 채점 엔진이 읽는 선형 표기(^{…}, _{…}, ×, →, {a}/{b}, √{x})로 바꿔 넘긴다.
 *
 * 공개 API (app.js가 쓰는 것)
 *   new NaturalEditor(el, { mode, label, placeholder, onChange, onEnter })
 *   ed.getValue() / ed.setValue(str) / ed.setMode(mode) / ed.focus() / ed.mode
 *   NaturalEditor.active, Keypad.mount(el), Keypad.sync()
 */
(function (g) {
  'use strict';

  const ML = g.MathfieldElement;
  if (ML) {
    ML.soundsDirectory = null;
    ML.keypressSound = null;
    ML.plonkSound = null;
  }

  /* ───────── LaTeX ↔ 선형 표기 ───────── */

  const SYM = {
    times: '×', cdot: '·', cdotp: '·', div: '÷', centerdot: '·', bullet: '·',
    rightarrow: '→', to: '→', longrightarrow: '→', xrightarrow: '→', Rightarrow: '→',
    rightleftharpoons: '⇌', leftrightarrows: '⇌', rightleftarrows: '⇌', leftrightarrow: '⇌', Leftrightarrow: '⇌', longleftrightarrow: '⇌', leftrightharpoons: '⇌',
    lbrack: '[', rbrack: ']', lparen: '(', rparen: ')', minus: '-', pm: '±',
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', mu: 'μ', lambda: 'λ', nu: 'ν', pi: 'π', theta: 'θ', sigma: 'σ', degree: '°', circ: '°',
    exponentialE: 'e', ' ': '',
  };
  const WRAP = new Set(['mathrm', 'text', 'textrm', 'operatorname', 'mathit', 'mathbf', 'mathsf', 'mathup', 'textup', 'mbox', 'boldsymbol', 'ce']);
  const SKIP = new Set(['left', 'right', 'bigl', 'bigr', 'Bigl', 'Bigr', 'big', 'Big', 'displaystyle', 'textstyle', 'quad', 'qquad', 'mathstrut', 'limits']);

  function latexToPlain(src) {
    const s = String(src || '');
    let i = 0;
    const ws = () => { while (i < s.length && s[i] === ' ') i++; };
    function name() {
      i++; // '\'
      if (i < s.length && !/[A-Za-z]/.test(s[i])) return s[i++];
      let n = '';
      while (i < s.length && /[A-Za-z]/.test(s[i])) n += s[i++];
      return n;
    }
    function arg() { // { … } 또는 한 글자/명령 하나
      ws();
      if (s[i] === '{') { i++; const v = seq('}'); i++; return v; }
      if (s[i] === '\\') return cmd(name());
      return i < s.length ? s[i++] : '';
    }
    function opt() { ws(); if (s[i] !== '[') return null; i++; const v = seq(']'); i++; return v; }
    function cmd(n) {
      if (n === 'frac' || n === 'dfrac' || n === 'tfrac') {
        const a = arg(), b = arg();
        return /^\d+(\.\d+)?$/.test(a) && /^\d+(\.\d+)?$/.test(b) ? `${a}/${b}` : `{${a}}/{${b}}`; // 1/2 같은 분수 계수는 그대로
      }
      if (n === 'sqrt') { const k = opt(); const x = arg(); return k ? `{${x}}^{1/${k}}` : `√{${x}}`; }
      if (n === 'placeholder') { opt(); arg(); return ''; }
      if (WRAP.has(n)) return arg();
      if (n === 'xrightarrow' || n === 'xrightleftharpoons') { opt(); arg(); return n === 'xrightarrow' ? '→' : '⇌'; }
      if (SKIP.has(n)) return '';
      if (n === ',' || n === ';' || n === ':' || n === '!' || n === ' ') return '';
      if (n === '{' || n === '}') return n;
      if (n in SYM) return SYM[n];
      if (n === '%' || n === '#' || n === '&' || n === '$' || n === '_') return n;
      return '';
    }
    function seq(stop) {
      let out = '';
      while (i < s.length && s[i] !== stop) {
        const c = s[i];
        if (c === '\\') out += cmd(name());
        else if (c === '{') { i++; out += seq('}'); i++; }
        else if (c === '^' || c === '_') { i++; out += c + '{' + arg() + '}'; }
        else if (c === '~' || c === ' ') i++;
        else { out += c; i++; }
      }
      return out;
    }
    return seq(null).replace(/\s+/g, ' ').trim();
  }

  const TO_TEX = { '×': '\\times ', '·': '\\cdot ', '÷': '\\div ', '→': '\\rightarrow ', '⇌': '\\rightleftharpoons ', '√': '\\sqrt', '%': '\\%', '#': '\\#', '&': '\\&', '$': '\\$', '−': '-' };
  function plainToLatex(str) {
    return String(str || '').replace(/->/g, '→').replace(/<=>|<->/g, '⇌').replace(/\\/g, '').replace(/[×·÷→⇌√%#&$−]/g, (c) => TO_TEX[c]);
  }

  /* 화학식 모드: 원소 기호(또는 닫는 괄호) 바로 뒤 숫자는 아래첨자로 */
  function autoSub(lx) {
    let v = lx.replace(/_\{(\d+)\}(\d+)/g, '_{$1$2}');
    v = v.replace(/(?<!\\[A-Za-z]*)([A-Za-z)\]])(\d+)/g, (m, a, d, off, all) => {
      // 위첨자 안(전하)에서는 바꾸지 않는다
      const before = all.slice(0, off);
      const open = before.lastIndexOf('^{');
      if (open >= 0 && before.slice(open).split('{').length > before.slice(open).split('}').length) return m;
      return a + '_{' + d + '}';
    });
    return v;
  }

  /* ───────── 입력기 ───────── */

  class NaturalEditor {
    constructor(el, opts = {}) {
      this.el = el;
      this.mode = opts.mode || 'numeric';
      this.onChange = opts.onChange || (() => {});
      this.onEnter = opts.onEnter || (() => {});
      el.classList.add('ne');
      el.innerHTML = '';
      const mf = document.createElement('math-field');
      this.mf = mf;
      mf.setAttribute('aria-label', opts.label || '답 입력');
      el.appendChild(mf);
      const ph = opts.placeholder || '';
      const setup = () => {
        mf.mathVirtualKeyboardPolicy = 'manual';
        mf.smartFence = false;
        mf.smartSuperscript = false;
        mf.smartMode = false;
        mf.letterShapeStyle = 'upright';
        mf.popoverPolicy = 'off';
        mf.menuItems = [];
        mf.inlineShortcuts = { '->': '\\rightarrow', '<=>': '\\rightleftharpoons', '<->': '\\rightleftharpoons', '*': '\\times' };
        if (ph) mf.placeholder = '\\text{' + ph.replace(/[{}\\]/g, '') + '}';
      };
      if (customElements.get('math-field')) setup(); else customElements.whenDefined('math-field').then(setup);
      mf.addEventListener('focusin', () => { NaturalEditor.active = this; el.classList.add('focused'); Keypad.onFocus(this); });
      mf.addEventListener('focusout', () => { el.classList.remove('focused'); Keypad.onBlur(this); });
      mf.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.onEnter(); }
      }, true);
      mf.addEventListener('input', () => this._changed());
      el.addEventListener('mousedown', (e) => { if (e.target === el) { e.preventDefault(); this.focus(); } });
    }
    get chem() { return this.mode === 'formula' || this.mode === 'reaction'; }
    _changed() {
      if (this.chem && !this._fixing) {
        const lx = this.mf.getValue('latex-unstyled');
        const atEnd = this.mf.position >= this.mf.lastOffset;
        const nx = atEnd ? autoSub(lx) : lx;
        if (nx !== lx) {
          this._fixing = true;
          this.mf.setValue(nx, { silenceNotifications: true });
          this.mf.position = this.mf.lastOffset;
          this._fixing = false;
        }
      }
      this.onChange(this.getValue());
      cancelAnimationFrame(this._raf);
      this._raf = requestAnimationFrame(() => this.onChange(this.getValue())); // 빠른 입력에서도 마지막 값으로 맞춘다
    }
    focus() { NaturalEditor.active = this; this.mf.focus(); }
    getValue() { return latexToPlain(this.mf.getValue ? this.mf.getValue('latex-unstyled') : this.mf.value); }
    setValue(str) {
      const lx = plainToLatex(str);
      if (this.mf.setValue) this.mf.setValue(lx, { silenceNotifications: true }); else this.mf.value = lx;
      this.onChange(this.getValue());
    }
    /* LaTeX를 그대로 넣고 읽는다(출제 화면에서 수식을 붙여 넣을 때 쓴다) */
    getLatex() { return this.mf.getValue ? this.mf.getValue('latex-unstyled') : plainToLatex(this.mf.value); }
    setLatex(lx) {
      const v = String(lx || '');
      if (this.mf.setValue) this.mf.setValue(v, { silenceNotifications: true }); else this.mf.value = latexToPlain(v);
      this.onChange(this.getValue());
    }
    setMode(m) { this.mode = m; if (NaturalEditor.active === this) Keypad.sync(); }
    clear() { this.setValue(''); this._changed(); }
    insert(latex) {
      this.mf.insert(latex, { focus: true, selectionMode: 'placeholder', format: 'latex' });
      this._changed();
    }
    command(c) { this.mf.executeCommand(c); this._changed(); }
  }
  NaturalEditor.active = null;
  NaturalEditor.latexToPlain = latexToPlain;
  NaturalEditor.plainToLatex = plainToLatex;
  NaturalEditor.autoSub = autoSub;

  /* ───────── 화면 아래 키보드 (GeoGebra식 탭 키보드) ───────── */

  const PT_ROWS = [
    'H . . . . . . . . . . . . . . . . He',
    'Li Be . . . . . . . . . . B C N O F Ne',
    'Na Mg . . . . . . . . . . Al Si P S Cl Ar',
    'K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr',
    'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe',
    'Cs Ba La Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn',
    'Fr Ra Ac Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og',
    '. . . Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu .',
    '. . . Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr .',
  ];
  const BOX = '<span class="kb-box"></span>';
  const k = (label, act, cls, title, w) => ({ label, act, cls: cls || '', title: title || '', w: w || 1 });
  const ins = (lx) => (e) => e.insert(lx);
  const cmd = (c) => (e) => e.command(c);
  const n = (d) => k(d, ins(d));
  const BACK = k('⌫', cmd('deleteBackward'), 'fn', '지우기');
  const CLR = k('AC', (e) => e.clear(), 'fn', '모두 지우기');
  const LEFT = k('◀', cmd('moveToPreviousChar'), 'fn', '왼쪽');
  const RIGHT = k('▶', cmd('moveToNextChar'), 'fn', '오른쪽');
  const ENTER = k('↵', (e) => e.onEnter(), 'acc', '제출 (Enter)');
  const SUP = k(`${BOX}<sup>${BOX}</sup>`, ins('#@^{#?}'), '', '위첨자: 지수, 전하 (키보드 ^)');
  const SUB = k(`${BOX}<sub>${BOX}</sub>`, ins('#@_{#?}'), '', '아래첨자 (키보드 _)');
  const FRAC = k(`<span class="kb-frac">${BOX}<i></i>${BOX}</span>`, ins('\\frac{#@}{#?}'), '', '분수 (키보드 /)');
  const SQRT = k(`√${BOX}`, ins('\\sqrt{#0}'), '', '제곱근');
  const SCI = k(`×10<sup>${BOX}</sup>`, ins('\\times10^{#?}'), '', '곱하기 10의 거듭제곱', 2);
  const PLUSC = k(`${BOX}<sup>+</sup>`, ins('^{+}'), '', '양전하');
  const MINUSC = k(`${BOX}<sup>−</sup>`, ins('^{-}'), '', '음전하');
  const ARROW = k('→', ins('\\rightarrow'), '', '반응 화살표');
  const EQ = k('<svg class="kb-eq" viewBox="0 0 24 20" aria-hidden="true"><path d="M2 7h19l-6-5M22 13H3l6 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>', ins('\\rightleftharpoons'), '', '평형 화살표');
  const ELEC = k('e<sup>−</sup>', ins('e^{-}'), '', '전자');
  const el = (s) => k(s, ins(s), 'elk');

  const TABS = {
    num: {
      name: '123',
      rows: [
        [n('7'), n('8'), n('9'), k('÷', ins('\\div')), n('('), n(')'), FRAC, SUP, BACK, CLR],
        [n('4'), n('5'), n('6'), k('×', ins('\\times')), n('['), n(']'), SQRT, SUB, LEFT, RIGHT],
        [n('1'), n('2'), n('3'), k('−', ins('-')), n('+'), k('·', ins('\\cdot'), '', '수화물 점'), k('E', ins('E'), '', '지수 표기 E (예: 6.02E23)'), SCI, ENTER],
        [k('0', ins('0'), '', '', 2), n('.'), k(`${BOX}<sup>2</sup>`, ins('#@^{2}'), '', '제곱'), PLUSC, MINUSC, ARROW, EQ, ELEC],
      ],
    },
    chem: {
      name: '화학',
      rows: [
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(n),
        'H C N O S P F Cl Br I'.split(' ').map(el),
        'Li Na K Mg Ca Ba Al Fe Cu Zn'.split(' ').map(el),
        [k('(s)', ins('(s)'), '', '고체'), k('(l)', ins('(l)'), '', '액체'), k('(g)', ins('(g)'), '', '기체'), k('(aq)', ins('(aq)'), '', '수용액'), SUB, SUP, PLUSC, MINUSC, BACK, CLR],
        [ARROW, EQ, n('+'), ELEC, k('·', ins('\\cdot'), '', '수화물 점'), n('('), n(')'), LEFT, RIGHT, ENTER],
      ],
    },
    pt: { name: '주기율표' },
  };

  const KB_PREF = 'chem-oj:kb';
  const Keypad = {
    root: null,
    tab: 'num',
    lastMode: null,
    open: true,
    mount(slot) {
      if (slot) { slot.innerHTML = ''; slot.classList.add('kp-moved'); }
      this.ensure();
      this.sync();
    },
    ensure() {
      if (this.root && document.body.contains(this.root)) return;
      try { this.open = localStorage.getItem(KB_PREF) !== 'off'; } catch (e) { /* 저장소 없음 */ }
      const r = document.createElement('div');
      r.className = 'mkb';
      r.hidden = true;
      r.setAttribute('role', 'group');
      r.setAttribute('aria-label', '수식 키보드');
      document.body.appendChild(r);
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'mkb-fab';
      fab.hidden = true;
      fab.title = '수식 키보드 열기';
      fab.innerHTML = '⌨ 키보드';
      document.body.appendChild(fab);
      this.root = r; this.fab = fab;
      const keep = (ev) => { if (ev.target.closest('button')) ev.preventDefault(); }; // 입력칸 포커스 유지
      r.addEventListener('mousedown', keep);
      r.addEventListener('pointerdown', keep);
      fab.addEventListener('mousedown', keep);
      fab.addEventListener('pointerdown', keep);
      fab.addEventListener('click', () => { this.setOpen(true); const e = NaturalEditor.active; if (e) e.focus(); });
      r.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.tab) { this.tab = b.dataset.tab; this.render(); return; }
        if (b.dataset.close != null) { this.setOpen(false); return; }
        const e = NaturalEditor.active;
        if (!e) return;
        if (b.dataset.el) e.insert(b.dataset.el);
        else { const [ri, ci] = b.dataset.k.split(',').map(Number); TABS[this.tab].rows[ri][ci].act(e); }
        if (!b.dataset.keepBlur) e.mf.focus();
      });
      this.render();
    },
    setOpen(v) {
      this.open = v;
      try { localStorage.setItem(KB_PREF, v ? 'on' : 'off'); } catch (e) { /* 저장소 없음 */ }
      this.show();
    },
    show() {
      const e = NaturalEditor.active;
      const live = e && document.body.contains(e.el) && !e.el.closest('[hidden]');
      this.root.hidden = !(live && this.open && this.focused);
      this.fab.hidden = !(live && !this.open);
      const h = this.root.hidden ? 0 : this.root.offsetHeight;
      document.body.style.paddingBottom = h ? h + 'px' : '';
      document.documentElement.style.setProperty('--kbh', h + 'px'); // 답안 칸(오른쪽 칸·서랍)이 키보드에 가리지 않게
      if (h && e) requestAnimationFrame(() => e.el.scrollIntoView({ block: 'nearest' }));
    },
    onFocus(e) {
      if (e && e.noKeypad) { this.focused = false; if (this.root) this.show(); return; }   // 계산기 입력칸은 이 키보드를 쓰지 않는다
      this.ensure();
      this.focused = true;
      clearTimeout(this._t);
      this.sync();
      this.show();
    },
    onBlur() {
      clearTimeout(this._t);
      this._t = setTimeout(() => { const a = document.activeElement; if (!a || a.tagName !== 'MATH-FIELD') { this.focused = false; this.show(); } }, 150);
    },
    sync() {
      const e = NaturalEditor.active;
      if (!this.root) return;
      const m = e ? e.mode : 'numeric';
      if (m !== this.lastMode) {
        this.lastMode = m;
        const want = m === 'formula' || m === 'reaction' ? 'chem' : 'num';
        if (this.tab !== want && this.tab !== 'pt') { this.tab = want; this.render(); }
        else if (this.tab !== want) { this.tab = want; this.render(); }
      }
      this.show();
    },
    hide() { this.focused = false; if (this.root) this.show(); },
    render() {
      const tabs = Object.entries(TABS).map(([id, t]) => `<button type="button" class="mkb-tab${id === this.tab ? ' on' : ''}" data-tab="${id}" aria-pressed="${id === this.tab}">${t.name}</button>`).join('');
      let body;
      if (this.tab === 'pt') {
        body = '<div class="mkb-pt">' + PT_ROWS.map((r, ri) => r.split(' ').map((s) =>
          s === '.' ? '<span></span>' : `<button type="button" class="key pt${ri >= 7 ? ' f' : ''}" data-el="${s}">${s}</button>`).join('')).join('') + '</div>';
      } else {
        body = '<div class="mkb-keys">' + TABS[this.tab].rows.map((row, ri) => row.map((x, ci) =>
          `<button type="button" class="key ${x.cls}${x.w === 2 ? ' w2' : ''}" data-k="${ri},${ci}"${x.title ? ` title="${x.title}" aria-label="${x.title}"` : ''}>${x.label}</button>`).join('')).join('') + '</div>';
      }
      this.root.innerHTML = `<div class="mkb-in"><div class="mkb-bar">${tabs}<span class="mkb-sp"></span><button type="button" class="mkb-tab" data-close title="키보드 닫기">▼ 닫기</button></div>${body}</div>`;
      this.show();
    },
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('hashchange', () => { NaturalEditor.active = null; Keypad.hide(); });
    window.addEventListener('resize', () => { if (Keypad.root) Keypad.show(); });
  }

  g.NaturalEditor = NaturalEditor;
  g.Keypad = Keypad;
  if (typeof module !== 'undefined') module.exports = { latexToPlain, plainToLatex, autoSub };
})(this);
