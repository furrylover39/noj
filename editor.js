/*
 * 자연 입력 편집기(NaturalEditor)와 가상 키보드(Keypad)
 *
 * 내부 모델: 노드 배열
 *   { t:'c', v:'H' }            글자(원소 기호는 'Cl'처럼 한 노드)
 *   { t:'sup', c:[...] }        위첨자 상자
 *   { t:'sub', c:[...] }        아래첨자 상자
 * 커서: path = [{list, index}, ...]  (바깥 프레임의 index는 그 상자의 위치)
 * 값은 선형 표기(^{...}, _{...})로 직렬화되어 채점 엔진에 전달된다.
 */
(function (g) {
  'use strict';
  const J = g.Judge;

  const ser = (list) => list.map((n) => (n.t === 'c' ? n.v : (n.t === 'sup' ? '^{' : '_{') + ser(n.c) + '}')).join('');

  class NaturalEditor {
    constructor(el, opts = {}) {
      this.el = el;
      this.mode = opts.mode || 'numeric';
      this.placeholder = opts.placeholder || '';
      this.onChange = opts.onChange || (() => {});
      this.onEnter = opts.onEnter || (() => {});
      this.root = [];
      this.path = [{ list: this.root, index: 0 }];
      el.classList.add('ne');
      el.tabIndex = 0;
      el.setAttribute('role', 'textbox');
      el.setAttribute('aria-label', opts.label || '답 입력');
      el.addEventListener('keydown', (e) => this._key(e));
      el.addEventListener('paste', (e) => {
        e.preventDefault();
        this.insertText((e.clipboardData || g.clipboardData).getData('text'));
      });
      el.addEventListener('copy', (e) => { e.preventDefault(); e.clipboardData.setData('text/plain', this.getValue()); });
      el.addEventListener('mousedown', (e) => {
        if (e.target === el || e.target.classList.contains('ne-line') || e.target.classList.contains('ne-hint')) {
          e.preventDefault();
          this.path = [{ list: this.root, index: this.root.length }];
          this.focus();
        }
      });
      el.addEventListener('focus', () => { NaturalEditor.active = this; Keypad.sync(); this.render(); });
      el.addEventListener('blur', () => this.render());
      this.render();
    }

    get chem() { return this.mode === 'formula' || this.mode === 'reaction'; }
    get cur() { return this.path[this.path.length - 1]; }
    box() {
      if (this.path.length < 2) return null;
      const p = this.path[this.path.length - 2];
      return p.list[p.index];
    }
    focus() { NaturalEditor.active = this; this.el.focus({ preventScroll: true }); this.render(); }
    getValue() { return ser(this.root); }
    setValue(str) { this.clear(true); this.insertText(str || '', true); this.path = [{ list: this.root, index: this.root.length }]; this.render(); }
    setMode(m) { const v = this.getValue(); this.mode = m; this.setValue(v); }

    clear(silent) {
      this.root.length = 0;
      this.path = [{ list: this.root, index: 0 }];
      if (!silent) this._changed();
    }

    _changed() { if (this._mute) return; this.render(); this.onChange(this.getValue()); }

    /* 글자 하나 입력. 화학식 모드에서는 원소 뒤 숫자를 자동으로 아래첨자 처리 */
    typeChar(ch) {
      if (this.mode === 'numeric') {
        if (ch === '*' || ch === 'x' || ch === 'X') ch = '×';
        else if (ch === '/') ch = '÷';
        else if (ch === 'e') ch = 'E';
        else if (ch === '−') ch = '-';
        else if (ch === '·') ch = '×';
      } else if (ch === '*' || ch === '.') ch = '·';
      const box = this.box();
      if (this.chem && box && box.t === 'sub' && !/\d/.test(ch)) this.exitRight(true);
      const { list, index } = this.cur;
      const prev = list[index - 1];
      if (this.chem && this.path.length === 1) {
        if (/[a-z]/.test(ch) && prev && prev.t === 'c' && /^[A-Z]$/.test(prev.v) && J.ELSET.has(prev.v + ch)) {
          prev.v += ch;
          return this._changed();
        }
        if (/\d/.test(ch) && prev && prev.t === 'c' && /[A-Za-z)\]]$/.test(prev.v)) {
          const node = { t: 'sub', c: [{ t: 'c', v: ch }], auto: true };
          list.splice(index, 0, node);
          this.path.push({ list: node.c, index: 1 });
          return this._changed();
        }
        if (/\d/.test(ch) && prev && prev.t === 'sub') {
          this.cur.index = index - 1;
          this.path.push({ list: prev.c, index: prev.c.length });
          return this.typeChar(ch);
        }
      }
      list.splice(index, 0, { t: 'c', v: ch });
      this.cur.index++;
      this._changed();
    }

    insertElement(sym) {
      const box = this.box();
      if (this.chem && box) this.exitRight(true);
      const { list, index } = this.cur;
      list.splice(index, 0, { t: 'c', v: sym });
      this.cur.index++;
      this._changed();
    }

    openBox(t) {
      const box = this.box();
      if (this.chem && box && box.t === 'sub') this.exitRight(true);
      const node = { t, c: [] };
      const { list, index } = this.cur;
      list.splice(index, 0, node);
      this.path.push({ list: node.c, index: 0 });
      this._changed();
    }

    /* 선형 표기·평문·유니코드 첨자를 편집기 노드로 */
    insertText(str, silent) {
      const s = J.normalizeUnicode(String(str));
      this._mute = true;
      let i = 0;
      while (i < s.length) {
        const c = s[i];
        if (c === '^' || c === '_') {
          this.openBox(c === '^' ? 'sup' : 'sub');
          if (s[i + 1] === '{') { i += 2; continue; }
          i++;
          const m = s.slice(i).match(c === '^' ? /^(\d*[+-]|[+-]?\d+|[+-])/ : /^\d+/);
          if (m) { for (const ch of m[0]) this.typeChar(ch); i += m[0].length; }
          this.exitRight(true);
          continue;
        }
        if (c === '}') { if (this.path.length > 1) this.exitRight(true); i++; continue; }
        this.typeChar(c);
        i++;
      }
      this._mute = false;
      if (!silent) this._changed(); else this.render();
    }

    exitRight(silent) {
      if (this.path.length < 2) return;
      this.path.pop();
      this.cur.index++;
      if (!silent) this.render();
    }

    left() {
      const { list, index } = this.cur;
      if (index > 0) {
        const prev = list[index - 1];
        this.cur.index = index - 1;
        if (prev.t !== 'c') this.path.push({ list: prev.c, index: prev.c.length });
      } else if (this.path.length > 1) {
        this.path.pop();
      }
      this.render();
    }

    right() {
      const { list, index } = this.cur;
      if (index < list.length) {
        const nx = list[index];
        if (nx.t !== 'c') this.path.push({ list: nx.c, index: 0 });
        else this.cur.index++;
      } else if (this.path.length > 1) {
        this.exitRight(true);
      }
      this.render();
    }

    back() {
      const { list, index } = this.cur;
      if (index > 0) {
        const prev = list[index - 1];
        if (prev.t === 'c' || prev.c.length === 0) {
          list.splice(index - 1, 1);
          this.cur.index--;
        } else {
          this.cur.index = index - 1;
          this.path.push({ list: prev.c, index: prev.c.length });
          return this.back();
        }
      } else if (this.path.length > 1) {
        // 상자 맨 앞에서 지우면 상자를 풀어 내용을 바깥으로 꺼낸다
        const parent = this.path[this.path.length - 2];
        const node = parent.list[parent.index];
        parent.list.splice(parent.index, 1, ...node.c);
        this.path.pop();
      } else {
        return;
      }
      this._changed();
    }

    home() { this.path = [{ list: this.root, index: 0 }]; this.render(); }
    end() { this.path = [{ list: this.root, index: this.root.length }]; this.render(); }

    _key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const k = e.key;
      const acts = {
        ArrowLeft: () => this.left(), ArrowRight: () => this.right(),
        ArrowUp: () => this.openBox('sup'), ArrowDown: () => this.openBox('sub'),
        Backspace: () => this.back(), Home: () => this.home(), End: () => this.end(),
        Enter: () => this.onEnter(),
      };
      if (acts[k]) acts[k]();
      else if (k === '^') this.openBox('sup');
      else if (k === '_') this.openBox('sub');
      else if (k.length === 1 && k !== ' ') this.typeChar(k);
      else return;
      e.preventDefault();
    }

    render() {
      const el = this.el;
      const line = document.createElement('span');
      line.className = 'ne-line';
      const focused = document.activeElement === el;
      this._renderList(this.root, [], line, focused);
      if (!this.root.length && this.placeholder) {
        const h = document.createElement('span');
        h.className = 'ne-hint';
        h.textContent = this.placeholder;
        line.append(h);
      }
      el.replaceChildren(line);
      el.classList.toggle('focused', focused);
    }

    _renderList(list, anc, container, focused) {
      const cur = this.cur;
      const go = (index) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.path = anc.map((f) => ({ list: f.list, index: f.index })).concat([{ list, index }]);
        this.focus();
      };
      if (!list.length && anc.length) {
        const ph = document.createElement('span');
        ph.className = 'ne-ph';
        ph.addEventListener('mousedown', go(0));
        container.append(ph);
      }
      for (let k = 0; k <= list.length; k++) {
        if (focused && cur.list === list && cur.index === k) {
          const c = document.createElement('span');
          c.className = 'ne-caret';
          container.append(c);
        }
        if (k === list.length) break;
        const n = list[k];
        if (n.t === 'c') {
          const sp = document.createElement('span');
          const op = (this.mode === 'numeric' && anc.length === 0 && /^[×÷+\-]$/.test(n.v) && k > 0) || (this.mode === 'reaction' && anc.length === 0 && /^[+→⇌]$/.test(n.v) && k > 0);
          sp.className = op ? 'ne-c ne-op' : 'ne-c';
          sp.textContent = n.v === '-' ? '−' : n.v;
          sp.addEventListener('mousedown', (e) => {
            const r = sp.getBoundingClientRect();
            go(e.clientX > r.left + r.width / 2 ? k + 1 : k)(e);
          });
          container.append(sp);
        } else {
          const b = document.createElement('span');
          b.className = 'ne-' + n.t;
          this._renderList(n.c, anc.concat([{ list, index: k }]), b, focused);
          container.append(b);
        }
      }
    }
  }
  NaturalEditor.active = null;

  /* ───────────────────────── 가상 키보드 ───────────────────────── */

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
  const COMMON = 'H C N O F P S Cl Br I Li Na K Mg Ca Ba Al Fe Cu Zn Ag Mn Cr'.split(' ');

  const ed = () => NaturalEditor.active;
  const K = {
    ch: (c) => () => ed().typeChar(c),
    sup: () => ed().openBox('sup'),
    sub: () => ed().openBox('sub'),
    left: () => ed().left(),
    right: () => ed().right(),
    back: () => ed().back(),
    clear: () => ed().clear(),
    sci: () => { const e = ed(); e._mute = true; ['×', '1', '0'].forEach((c) => e.typeChar(c)); e._mute = false; e.openBox('sup'); },
    el: (s) => () => ed().insertElement(s),
    str: (t) => () => { const e = ed(); e._mute = true; for (const c of t) e.typeChar(c); e._mute = false; e._changed(); },
    elec: () => { const e = ed(); const b = e.box(); if (b) e.exitRight(true); e._mute = true; e.insertElement('e'); e.openBox('sup'); e.typeChar('-'); e.exitRight(true); e._mute = false; e._changed(); },
  };

  /* 수치·화학식 공용 키보드 (편집기 모드는 자동 아래첨자 여부만 바꾼다) */
  const KEYS = [
    ['7', K.ch('7')], ['8', K.ch('8')], ['9', K.ch('9')], ['÷', K.ch('÷')], ['(', K.ch('(')], [')', K.ch(')')], ['[', K.ch('[')], [']', K.ch(']')], ['⌫', K.back, 'fn', '지우기'], ['AC', K.clear, 'fn', '모두 지우기'],
    ['4', K.ch('4')], ['5', K.ch('5')], ['6', K.ch('6')], ['×', K.ch('×')], ['+', K.ch('+')], ['−', K.ch('-')], ['·', K.ch('·'), '', '수화물 점'], ['E', K.ch('E'), '', '지수 표기 E'], ['◀', K.left, 'fn', '왼쪽'], ['▶', K.right, 'fn', '오른쪽'],
    ['1', K.ch('1')], ['2', K.ch('2')], ['3', K.ch('3')], ['0', K.ch('0')], ['.', K.ch('.')], ['×10<sup>□</sup>', K.sci, 'acc w2', '곱하기 10의 거듭제곱'], ['x<sup>□</sup>', K.sup, 'acc', '위첨자 (지수, 전하)'], ['x<sub>□</sub>', K.sub, 'acc', '아래첨자'],
  ];

  /* 반응식 모드에서만 보이는 줄 */
  const RX_KEYS = [
    ['→', K.ch('→'), 'acc', '화살표'], ['⇌', K.ch('⇌'), 'acc', '평형 화살표'], ['+', K.ch('+'), '', '더하기 (화학종 구분)'], ['e<sup>−</sup>', K.elec, '', '전자'],
    ['(s)', K.str('(s)'), '', '고체'], ['(l)', K.str('(l)'), '', '액체'], ['(g)', K.str('(g)'), '', '기체'], ['(aq)', K.str('(aq)'), '', '수용액'], ['/', K.ch('/'), '', '분수 계수 (예: 1/2)'],
  ];

  const Keypad = {
    el: null,
    mode: null,
    table: false,
    mount(el) { this.el = el; this.mode = null; this.sync(); },
    sync() {
      const e = ed();
      if (!this.el || !document.body.contains(this.el)) return;
      const m = e ? e.mode : 'numeric';
      if (this.el.childElementCount && this.mode === m) return;
      this.mode = m;
      this.render();
    },
    render() {
      const keys = this.mode === 'reaction' ? KEYS.concat(RX_KEYS) : KEYS;
      const btn = ([label, act, cls, title], i) =>
        `<button type="button" class="key ${cls || ''}" data-i="${i}" ${title ? `aria-label="${title}" title="${title}"` : ''}>${label}</button>`;
      let html = `<div class="keys">${KEYS.map(btn).join('')}</div>`;
      if (this.mode === 'reaction') html += `<div class="keys rx">${RX_KEYS.map((k, i) => btn(k, KEYS.length + i)).join('')}</div>`;
      {
        html += `<div class="els">${COMMON.map((s) => `<button type="button" class="key elk" data-el="${s}">${s}</button>`).join('')}
          <button type="button" class="key fn pt-toggle" aria-expanded="${this.table}">${this.table ? '주기율표 닫기' : '주기율표'}</button></div>`;
        if (this.table) {
          html += '<div class="ptable">' + PT_ROWS.map((r, ri) => r.split(' ').map((s) =>
            s === '.' ? '<span></span>' : `<button type="button" class="key pt${ri >= 7 ? ' f' : ''}" data-el="${s}">${s}</button>`).join('')).join('') + '</div>';
        }
      }
      this.el.innerHTML = html;
      this.el.onmousedown = (ev) => { if (ev.target.closest('button')) ev.preventDefault(); };
      this.el.onclick = (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.classList.contains('pt-toggle')) { this.table = !this.table; this.render(); return; }
        if (!ed()) return;
        if (b.dataset.el) K.el(b.dataset.el)();
        else keys[+b.dataset.i][1]();
        ed().focus();
      };
    },
  };

  g.NaturalEditor = NaturalEditor;
  g.Keypad = Keypad;
})(this);
