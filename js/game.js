/* Caso Fechado — interface e lógica de jogo */
(function () {
  'use strict';
  const CF = window.CF;
  const E = CF.Engine;
  const OBJ = E.OBJ;

  // ------------------------------------------------------------ utilidades
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const LETTERS = 'ABCDEFGHIJ';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('cf_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('cf_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem('cf_' + k); } catch (e) { /* ignore */ } },
  };
  const fmtTime = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  const PERSON_COLORS = ['#e8b04b', '#5fb0e8', '#e86f6f', '#7fd08a', '#c58be8', '#e88fc7', '#5fd6cf', '#f08a4b', '#a5b4c9'];
  const ROOM_COLORS = ['#f3e2c4', '#d6e8f2', '#f2d7dc', '#dcefd8', '#e6ddf4', '#f6e9b8', '#d3efe9', '#f4dccb', '#e2e2e2'];
  const ROOM_INK = ['#9b6b1d', '#2f6f95', '#a3475a', '#3f7d39', '#6a50a3', '#8f7a12', '#2c7f72', '#a0562a', '#555'];

  const settings = Object.assign({ sound: true, shade: true }, store.get('settings', {}));
  CF.Sound.enabled = settings.sound;
  const saveSettings = () => store.set('settings', settings);

  let progress = store.get('progress', {}); // id -> {stars, time}
  const saveProgress = () => store.set('progress', progress);

  // ------------------------------------------------------------ telas
  function show(id) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + id));
    if (id === 'cases') renderCases();
    if (id === 'title') renderTitle();
  }
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));

  // ------------------------------------------------------------ modal & toast
  let modalOnClose = null;
  function openModal(html, { cls = '', onClose = null, dismissable = true } = {}) {
    const m = $('#modal');
    m.className = 'modal ' + cls;
    m.innerHTML = html;
    $('#modal-back').classList.add('open');
    $('#modal-back').dataset.dismissable = dismissable ? '1' : '';
    modalOnClose = onClose;
    return m;
  }
  function closeModal() {
    $('#modal-back').classList.remove('open');
    const cb = modalOnClose;
    modalOnClose = null;
    if (cb) cb();
  }
  $('#modal-back').addEventListener('mousedown', (e) => {
    if (e.target.id === 'modal-back' && $('#modal-back').dataset.dismissable) closeModal();
  });
  let toastTimer = null;
  function toast(msg, type = '') {
    const t = $('#toast');
    t.innerHTML = msg;
    t.className = 'toast show ' + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = 'toast ' + type), 3200);
  }
  function confetti() {
    const box = $('#confetti');
    const colors = ['#e8b04b', '#e86f6f', '#5fb0e8', '#7fd08a', '#c58be8', '#fff'];
    for (let i = 0; i < 90; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + 'vw';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = Math.random() * 0.8 + 's';
      s.style.animationDuration = 2 + Math.random() * 1.6 + 's';
      s.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(s);
    }
    setTimeout(() => (box.innerHTML = ''), 4200);
  }

  // ------------------------------------------------------------ título
  const LEVELS = CF.LEVELS;
  const chapterOf = (L) => CF.CHAPTERS.find((c) => c.id === L.chapter);
  const isUnlocked = (id) => id === 1 || !!progress[id - 1] || !!progress[id];
  const totalStars = () => Object.values(progress).reduce((s, p) => s + (p.stars || 0), 0);

  function renderTitle() {
    const done = Object.keys(progress).length;
    $('#title-progress').textContent = done
      ? `${done} de ${LEVELS.length} casos resolvidos · ${totalStars()} ⭐`
      : 'Um novo detetive chegou à cidade.';
    $('#btn-continue').textContent = done ? '▶ Continuar' : '▶ Jogar';
  }
  $('#btn-continue').addEventListener('click', () => {
    if (!store.get('manualSeen', false)) {
      openManual(() => startLevel(LEVELS[0]));
      return;
    }
    const next = LEVELS.find((L) => !progress[L.id] && isUnlocked(L.id));
    if (next) startLevel(next);
    else show('cases');
  });
  $('#btn-cases').addEventListener('click', () => show('cases'));
  $('#btn-manual').addEventListener('click', () => openManual());
  $('#btn-random').addEventListener('click', () => openRandomMenu());

  // ------------------------------------------------------------ seleção de casos
  function renderCases() {
    $('#star-total').textContent = `${totalStars()} / ${LEVELS.length * 3} ⭐`;
    const box = $('#chapters');
    box.innerHTML = '';
    CF.CHAPTERS.forEach((ch, ci) => {
      const levels = LEVELS.filter((L) => L.chapter === ch.id);
      const open = isUnlocked(levels[0].id);
      const card = document.createElement('div');
      card.className = 'chapter' + (open ? '' : ' locked');
      card.style.setProperty('--accent', ch.accent);
      card.innerHTML = `
        <div class="chapter-head">
          <div class="chapter-num">${ci + 1}</div>
          <div>
            <div class="chapter-sub">${esc(ch.subtitle)}</div>
            <h3>${esc(ch.title)}</h3>
            <p>${esc(ch.blurb)}</p>
          </div>
        </div>
        <div class="chapter-levels"></div>`;
      const row = $('.chapter-levels', card);
      levels.forEach((L) => {
        const b = document.createElement('button');
        const unlocked = isUnlocked(L.id);
        const pr = progress[L.id];
        b.className = 'level-btn' + (pr ? ' done' : '') + (unlocked ? '' : ' locked');
        b.disabled = !unlocked;
        b.innerHTML = `
          <span class="lv-num">${unlocked ? L.id : '🔒'}</span>
          <span class="lv-title">${esc(L.title)}</span>
          <span class="lv-meta">${L.n}×${L.n} · ${'🔍'.repeat(L.tier)}</span>
          <span class="lv-stars">${pr ? '★'.repeat(pr.stars) + '☆'.repeat(3 - pr.stars) : unlocked ? 'novo' : ''}</span>`;
        b.addEventListener('click', () => startLevel(L));
        row.appendChild(b);
      });
      box.appendChild(card);
    });
  }

  // ------------------------------------------------------------ texto das pistas
  function personTag(L, p) {
    const P = L.people[p];
    return `<b class="pn" data-p="${p}" style="--pc:${PERSON_COLORS[p % PERSON_COLORS.length]}">${esc(P.name)}</b>`;
  }
  function roomTag(L, k) {
    const R = L.roomNames[k];
    return `${R.g === 'f' ? 'na' : 'no'} <span class="rn" style="--rc:${ROOM_INK[k % ROOM_INK.length]}">${esc(R.name)}</span>`;
  }
  function clueHTML(L, cl) {
    const P = L.people[cl.p];
    const isV = !!P.victim;
    const S = isV ? `O corpo de ${personTag(L, cl.p)}` : personTag(L, cl.p);
    const o = isV ? 'o' : P.g === 'f' ? 'a' : 'o';
    switch (cl.t) {
      case 'room': return `${S} estava ${roomTag(L, cl.room)}.`;
      case 'notRoom': return `${S} <u>não</u> estava ${roomTag(L, cl.room)}.`;
      case 'on': {
        const ob = OBJ[cl.obj];
        if (cl.obj === 'cama') return `${S} estava deitad${o} em uma cama.`;
        if (cl.obj === 'tapete') return `${S} estava sobre um tapete.`;
        return `${S} estava sentad${o} em ${ob.art}.`;
      }
      case 'floor': return `${S} <u>não</u> estava sobre nenhum objeto.`;
      case 'beside': return `${S} estava ao lado de ${OBJ[cl.obj].art}.`;
      case 'row': return `${S} estava na linha <span class="coord">${cl.r + 1}</span>.`;
      case 'col': return `${S} estava na coluna <span class="coord">${LETTERS[cl.c]}</span>.`;
      case 'alone': return `${S} estava sozinh${o} no cômodo.`;
      case 'same': return `${S} e ${personTag(L, cl.q)} estavam no mesmo cômodo.`;
      case 'above': return `${S} estava em uma linha acima de ${personTag(L, cl.q)}.`;
      case 'left': return `${S} estava em uma coluna à esquerda de ${personTag(L, cl.q)}.`;
    }
    return '';
  }

  // ------------------------------------------------------------ estado de jogo
  let L = null; // caso atual
  let S = null; // estado
  let timerId = null;
  const cellOf = (x) => [Math.floor(x / L.n), x % L.n];
  const coord = (x) => LETTERS[x % L.n] + (Math.floor(x / L.n) + 1);
  const solCell = (p) => L.sol[p][0] * L.n + L.sol[p][1];
  const roomAt = (x) => L.rooms[Math.floor(x / L.n)][x % L.n];
  const objAt = (x) => L.objs[Math.floor(x / L.n)][x % L.n];
  const blockedAt = (x) => { const o = objAt(x); return !!(o && OBJ[o].block); };
  const runKey = () => (L.random ? 'run_random' : 'run_' + L.id);
  const starsNow = () => Math.max(1, 3 - S.hints - S.wrong);

  function newState() {
    return {
      pos: Array(L.people.length).fill(-1),
      notes: [],
      selected: -1,
      noteMode: false,
      hints: 0,
      wrong: 0,
      elapsed: 0,
      undo: [],
      struck: [],
      solved: false,
      finished: false,
    };
  }
  function saveRun() {
    if (!L || !S) return;
    store.set(runKey(), {
      pos: S.pos, notes: S.notes, hints: S.hints, wrong: S.wrong, elapsed: S.elapsed, struck: S.struck,
      level: L.random ? L : undefined,
    });
  }

  function startLevel(level, { fresh = false, skipIntro = false } = {}) {
    L = level;
    S = newState();
    const saved = fresh ? null : store.get(runKey(), null);
    if (saved && !(L.random && (!saved.level || saved.level.seed !== L.seed))) {
      Object.assign(S, { pos: saved.pos, notes: saved.notes || [], hints: saved.hints || 0, wrong: saved.wrong || 0, elapsed: saved.elapsed || 0, struck: saved.struck || [] });
    }
    show('game');
    buildGame();
    refresh();
    startTimer();
    if (!skipIntro && !saved) openIntro();
    else if (saved && S.pos.some((x) => x >= 0)) toast('Investigação retomada de onde você parou.');
  }

  function startTimer() {
    clearInterval(timerId);
    timerId = setInterval(() => {
      if (!S || S.solved || !$('#screen-game').classList.contains('active') || document.hidden) return;
      if ($('#modal-back').classList.contains('open')) return;
      S.elapsed++;
      $('#g-timer').textContent = fmtTime(S.elapsed);
      if (S.elapsed % 5 === 0) saveRun();
    }, 1000);
  }

  // ------------------------------------------------------------ construção da tela
  function buildGame() {
    const ch = chapterOf(L);
    document.body.style.setProperty('--accent', ch ? ch.accent : '#d9a441');
    $('#g-chapter').textContent = L.random ? 'Caso aleatório' : `${ch.title} · Caso ${L.id}`;
    $('#g-title').textContent = L.title;
    $('#g-timer').textContent = fmtTime(S.elapsed);
    $('#opt-shade').checked = settings.shade;
    $('#btn-sound').textContent = settings.sound ? '🔊' : '🔇';
    const coach = $('#coach');
    coach.innerHTML = L.tip ? `<span class="coach-icon">🕵️</span><span>${esc(L.tip)}</span><button class="coach-x" title="Fechar">✕</button>` : '';
    coach.classList.toggle('hidden', !L.tip || store.get('coachOff_' + (L.id || 'r'), false));
    const cx = $('.coach-x', coach);
    if (cx) cx.onclick = () => { coach.classList.add('hidden'); store.set('coachOff_' + (L.id || 'r'), true); };
    buildPeople();
    buildBoard();
    buildLegend();
    sizeBoard();
  }

  function buildPeople() {
    const box = $('#people');
    box.innerHTML = '';
    L.people.forEach((P, p) => {
      const color = PERSON_COLORS[p % PERSON_COLORS.length];
      const card = document.createElement('div');
      card.className = 'person' + (P.victim ? ' victim' : '');
      card.dataset.p = p;
      card.style.setProperty('--pc', color);
      const clues = L.clues.map((cl, i) => [cl, i]).filter(([cl]) => cl.p === p);
      card.innerHTML = `
        <div class="person-top">
          <div class="avatar" draggable="true" title="Arraste para o mapa">${P.emoji}<kbd>${p + 1}</kbd></div>
          <div class="pinfo">
            <div class="pname">${esc(P.name)} ${P.victim ? '<span class="vtag">vítima</span>' : ''}</div>
            <div class="prole">${esc(P.role || '')}</div>
          </div>
          <div class="ppos"></div>
        </div>
        <ul class="clues">${clues.length ? clues.map(([cl, i]) => `<li class="clue" data-ci="${i}"><span class="cstat"></span><span class="ctext">${clueHTML(L, cl)}</span></li>`).join('') : '<li class="clue none">Nenhuma pista sobre esta pessoa.</li>'}</ul>`;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.clue')) return;
        selectPerson(S.selected === p ? -1 : p);
      });
      const av = $('.avatar', card);
      av.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(p)); selectPerson(p, true); });
      $$('.clue[data-ci]', card).forEach((li) => {
        const i = +li.dataset.ci;
        li.addEventListener('mouseenter', () => highlightClue(L.clues[i]));
        li.addEventListener('mouseleave', clearHighlight);
        li.addEventListener('click', () => {
          const k = S.struck.indexOf(i);
          if (k >= 0) S.struck.splice(k, 1); else S.struck.push(i);
          li.classList.toggle('struck', S.struck.includes(i));
          saveRun();
        });
      });
      box.appendChild(card);
    });
    // arrastar uma peça do mapa para o dossiê a remove
    box.ondragover = (e) => e.preventDefault();
    box.ondrop = (e) => {
      e.preventDefault();
      const p = +e.dataTransfer.getData('text/plain');
      if (!isNaN(p) && S.pos[p] >= 0 && e.dataTransfer.getData('from') === 'board') removePerson(p);
    };
  }

  function buildBoard() {
    const n = L.n;
    const board = $('#board');
    board.innerHTML = '';
    $('#board-wrap').style.setProperty('--n', n);
    $('#col-labels').innerHTML = Array.from({ length: n }, (_, i) => `<span>${LETTERS[i]}</span>`).join('');
    $('#row-labels').innerHTML = Array.from({ length: n }, (_, i) => `<span>${i + 1}</span>`).join('');
    clearHighlight();
    // rótulo de cada cômodo: na casa com a maior sequência horizontal do mesmo cômodo
    const tagAt = new Map();
    for (let x = 0; x < n * n; x++) {
      const [r, c] = cellOf(x);
      const k = L.rooms[r][c];
      let run = 0;
      while (c + run < n && L.rooms[r][c + run] === k) run++;
      const cur = tagAt.get(k);
      if (!cur || run > cur.run) tagAt.set(k, { x, run });
    }
    for (let x = 0; x < n * n; x++) {
      const [r, c] = cellOf(x);
      const k = L.rooms[r][c];
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.x = x;
      cell.style.setProperty('--room', ROOM_COLORS[k % ROOM_COLORS.length]);
      if (r === 0 || L.rooms[r - 1][c] !== k) cell.classList.add('bt');
      if (r === n - 1 || L.rooms[r + 1][c] !== k) cell.classList.add('bb');
      if (c === 0 || L.rooms[r][c - 1] !== k) cell.classList.add('bl');
      if (c === n - 1 || L.rooms[r][c + 1] !== k) cell.classList.add('br');
      const o = objAt(x);
      let inner = '';
      if (tagAt.get(k).x === x) {
        inner += `<span class="room-tag" style="--rc:${ROOM_INK[k % ROOM_INK.length]};--run:${tagAt.get(k).run}">${esc(L.roomNames[k].name)}</span>`;
      }
      if (o) {
        cell.classList.add('has-' + o);
        if (OBJ[o].block) cell.classList.add('blocking');
        if (o !== 'tapete') inner += `<span class="obj o-${o}">${OBJ[o].emoji}</span>`;
      }
      inner += '<span class="mark">✕</span><span class="slot"></span>';
      cell.innerHTML = inner;
      cell.addEventListener('click', (e) => onCellClick(x, e));
      cell.addEventListener('contextmenu', (e) => { e.preventDefault(); onCellRight(x); });
      cell.addEventListener('mouseenter', () => onCellHover(x));
      cell.addEventListener('mouseleave', () => { $$('.cell.cross').forEach((c) => c.classList.remove('cross')); setStatus(''); });
      cell.addEventListener('dragover', (e) => { e.preventDefault(); cell.classList.add('drop'); });
      cell.addEventListener('dragleave', () => cell.classList.remove('drop'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drop');
        const p = +e.dataTransfer.getData('text/plain');
        if (!isNaN(p)) placePerson(p, x);
      });
      board.appendChild(cell);
    }
  }

  function buildLegend() {
    $('#legend-rooms').innerHTML = '<h4>Cômodos</h4>' + L.roomNames.map((R, k) =>
      `<div class="lg-room" data-k="${k}"><i style="background:${ROOM_COLORS[k % ROOM_COLORS.length]};border-color:${ROOM_INK[k % ROOM_INK.length]}"></i>${esc(R.name)}</div>`).join('');
    $$('.lg-room').forEach((d) => {
      const k = +d.dataset.k;
      d.addEventListener('mouseenter', () => setHL(cellsWhere((x) => roomAt(x) === k)));
      d.addEventListener('mouseleave', clearHighlight);
    });
    const present = [...new Set(L.objs.flat().filter(Boolean))];
    present.sort((a, b) => OBJ[a].block - OBJ[b].block);
    $('#legend-objs').innerHTML = '<h4>Objetos</h4>' + present.map((o) =>
      `<div class="lg-obj" data-o="${o}"><span class="lg-icon has-${o}">${o === 'tapete' ? '' : OBJ[o].emoji}</span>${OBJ[o].label}<em class="${OBJ[o].block ? 'no' : 'yes'}">${OBJ[o].block ? 'bloqueia' : 'pode ocupar'}</em></div>`).join('');
    $$('.lg-obj').forEach((d) => {
      d.addEventListener('mouseenter', () => setHL(cellsWhere((x) => objAt(x) === d.dataset.o)));
      d.addEventListener('mouseleave', clearHighlight);
    });
  }

  function sizeBoard() {
    if (!L) return;
    const area = $('.board-area');
    const coachH = $('#coach').classList.contains('hidden') ? 0 : $('#coach').offsetHeight + 12;
    const w = area.clientWidth - 70;
    const h = window.innerHeight - 64 - 70 - 40 - coachH - 60;
    const size = Math.max(260, Math.min(w, h, 640));
    $('#board').style.setProperty('--size', size + 'px');
    $('#board-wrap').style.setProperty('--size', size + 'px');
  }
  window.addEventListener('resize', sizeBoard);

  // ------------------------------------------------------------ interação
  function selectPerson(p, silent) {
    if (S.solved) return;
    S.selected = p;
    if (p >= 0 && !silent) CF.Sound.play('select');
    refresh();
  }

  function pushUndo() {
    S.undo.push(JSON.stringify({ pos: S.pos, notes: S.notes }));
    if (S.undo.length > 300) S.undo.shift();
  }

  function shakeCell(x) {
    const c = $(`.cell[data-x="${x}"]`);
    c.classList.remove('shake');
    void c.offsetWidth;
    c.classList.add('shake');
  }

  function placePerson(p, x) {
    if (S.solved) return;
    if (blockedAt(x)) {
      CF.Sound.play('error');
      shakeCell(x);
      toast(`Ninguém pode ficar sobre ${OBJ[objAt(x)].art}! 🚫`, 'warn');
      return;
    }
    if (S.pos[p] === x) return;
    pushUndo();
    const q = S.pos.indexOf(x);
    if (q >= 0) S.pos[q] = -1;
    S.pos[p] = x;
    S.notes = S.notes.filter((y) => y !== x);
    S.selected = -1;
    CF.Sound.play('place');
    afterChange(x);
  }

  function removePerson(p) {
    if (S.solved || S.pos[p] < 0) return;
    pushUndo();
    S.pos[p] = -1;
    CF.Sound.play('remove');
    afterChange();
  }

  function toggleNote(x) {
    if (S.solved || S.pos.includes(x)) return;
    if (blockedAt(x)) { shakeCell(x); return; }
    pushUndo();
    const i = S.notes.indexOf(x);
    if (i >= 0) S.notes.splice(i, 1); else S.notes.push(x);
    CF.Sound.play('note');
    afterChange();
  }

  function onCellClick(x, e) {
    if (S.solved) return;
    const q = S.pos.indexOf(x);
    if (S.noteMode || e.shiftKey) { if (q < 0) toggleNote(x); return; }
    if (S.selected >= 0) {
      if (q === S.selected) { removePerson(q); S.selected = -1; refresh(); return; }
      placePerson(S.selected, x);
      return;
    }
    if (q >= 0) { selectPerson(q); return; }
    toggleNote(x);
  }

  function onCellRight(x) {
    const q = S.pos.indexOf(x);
    if (q >= 0) removePerson(q); else toggleNote(x);
  }

  function onCellHover(x) {
    const [r, c] = cellOf(x);
    $$('.cell').forEach((el) => {
      const [rr, cc] = cellOf(+el.dataset.x);
      el.classList.toggle('cross', rr === r || cc === c);
    });
    const o = objAt(x);
    const q = S.pos.indexOf(x);
    let txt = `<b>${coord(x)}</b> · ${esc(L.roomNames[roomAt(x)].name)}`;
    if (o) txt += ` · ${OBJ[o].label} <em class="${OBJ[o].block ? 'no' : 'yes'}">${OBJ[o].block ? 'bloqueia' : 'pode ocupar'}</em>`;
    else txt += ' · chão livre';
    if (q >= 0) txt += ` · ${esc(L.people[q].name)}`;
    setStatus(txt);
  }

  function setStatus(html) {
    $('#status').innerHTML = html || (S && S.selected >= 0
      ? `Clique em uma casa para posicionar <b>${esc(L.people[S.selected].name)}</b>. <kbd>Esc</kbd> cancela.`
      : 'Selecione uma pessoa no dossiê (ou tecle <kbd>1</kbd>–<kbd>' + L.people.length + '</kbd>) e clique no mapa. Botão direito marca ✕.');
  }

  function undo() {
    if (S.solved || !S.undo.length) return;
    const s = JSON.parse(S.undo.pop());
    S.pos = s.pos; S.notes = s.notes;
    CF.Sound.play('remove');
    afterChange();
  }

  // ------------------------------------------------------------ destaques
  function cellsWhere(fn) {
    const out = [];
    for (let x = 0; x < L.n * L.n; x++) if (fn(x)) out.push(x);
    return out;
  }
  function setHL(cells, persons = [], bad = false) {
    clearHighlight();
    $('#board').classList.add('hl-mode');
    cells.forEach((x) => $(`.cell[data-x="${x}"]`).classList.add(bad ? 'hl-bad' : 'hl'));
    persons.forEach((p) => {
      const c = $(`.person[data-p="${p}"]`);
      if (c) c.classList.add('hl');
      if (S.pos[p] >= 0) $(`.cell[data-x="${S.pos[p]}"]`).classList.add('hl');
    });
  }
  function clearHighlight() {
    $('#board').classList.remove('hl-mode');
    $$('.hl, .hl-bad').forEach((e) => e.classList.remove('hl', 'hl-bad'));
  }
  function highlightClue(cl) {
    const n = L.n;
    switch (cl.t) {
      case 'room': return setHL(cellsWhere((x) => roomAt(x) === cl.room), [cl.p]);
      case 'notRoom': return setHL(cellsWhere((x) => roomAt(x) === cl.room), [], true);
      case 'on': return setHL(cellsWhere((x) => objAt(x) === cl.obj), [cl.p]);
      case 'floor': return setHL(cellsWhere((x) => !objAt(x)), [cl.p]);
      case 'beside': return setHL(cellsWhere((x) => objAt(x) === cl.obj), [cl.p]);
      case 'row': return setHL(cellsWhere((x) => Math.floor(x / n) === cl.r), [cl.p]);
      case 'col': return setHL(cellsWhere((x) => x % n === cl.c), [cl.p]);
      default: return setHL([], [cl.p, cl.q].filter((v) => v != null));
    }
  }

  // ------------------------------------------------------------ atualização visual
  function conflicts() {
    const bad = new Set();
    S.pos.forEach((x, p) => {
      if (x < 0) return;
      S.pos.forEach((y, q) => {
        if (q === p || y < 0) return;
        const [r1, c1] = cellOf(x), [r2, c2] = cellOf(y);
        if (r1 === r2 || c1 === c2) bad.add(p);
      });
    });
    return bad;
  }

  function refresh(justPlaced) {
    if (!L) return;
    const n = L.n;
    const bad = conflicts();
    const usedRows = new Set(), usedCols = new Set();
    S.pos.forEach((x) => { if (x >= 0) { usedRows.add(Math.floor(x / n)); usedCols.add(x % n); } });
    const board = $('#board');
    board.classList.toggle('placing', S.selected >= 0);
    board.classList.toggle('note-mode', S.noteMode);
    board.classList.toggle('solved', S.solved);
    if (S.selected >= 0) board.style.setProperty('--ghost', `"${L.people[S.selected].emoji}"`);
    $$('.cell', board).forEach((cell) => {
      const x = +cell.dataset.x;
      const [r, c] = cellOf(x);
      const q = S.pos.indexOf(x);
      cell.classList.toggle('noted', S.notes.includes(x));
      cell.classList.toggle('occupied', q >= 0);
      cell.classList.toggle('shade', settings.shade && q < 0 && (usedRows.has(r) || usedCols.has(c)));
      const slot = $('.slot', cell);
      if (q >= 0) {
        const P = L.people[q];
        const cls = 'token' + (P.victim ? ' victim' : '') + (bad.has(q) ? ' conflict' : '') + (S.selected === q ? ' selected' : '') + (justPlaced === x ? ' pop' : '');
        slot.innerHTML = `<span class="${cls}" draggable="true" style="--pc:${PERSON_COLORS[q % PERSON_COLORS.length]}" title="${esc(P.name)}">${P.emoji}</span>`;
        const tk = slot.firstChild;
        tk.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', String(q));
          e.dataTransfer.setData('from', 'board');
        });
      } else slot.innerHTML = '';
    });
    // cartões
    L.people.forEach((P, p) => {
      const card = $(`.person[data-p="${p}"]`);
      card.classList.toggle('selected', S.selected === p);
      card.classList.toggle('placed', S.pos[p] >= 0);
      card.classList.toggle('conflict', bad.has(p));
      $('.ppos', card).textContent = S.pos[p] >= 0 ? coord(S.pos[p]) : '';
    });
    // pistas
    const Pz = { n: L.n, rooms: L.rooms, objs: L.objs };
    L.clues.forEach((cl, i) => {
      const li = $(`.clue[data-ci="${i}"]`);
      if (!li) return;
      const st = E.clueStatus(Pz, cl, S.pos);
      li.classList.toggle('ok', st === 1);
      li.classList.toggle('bad', st === -1);
      li.classList.toggle('struck', S.struck.includes(i));
      $('.cstat', li).textContent = st === 1 ? '✓' : st === -1 ? '✗' : '•';
    });
    $('#btn-note').classList.toggle('active', S.noteMode);
    $('#btn-undo').disabled = !S.undo.length || S.solved;
    $('#btn-accuse').disabled = !S.solved || S.finished;
    $('#btn-hint').disabled = S.solved;
    $('#g-stars').textContent = '★'.repeat(starsNow()) + '☆'.repeat(3 - starsNow());
    setStatus('');
  }

  function afterChange(justPlaced) {
    refresh(justPlaced);
    saveRun();
    checkSolved();
  }

  function checkSolved() {
    if (S.solved) return;
    const all = S.pos.every((x) => x >= 0);
    if (!all) return;
    const right = S.pos.every((x, p) => x === solCell(p));
    if (!right) {
      const Pz = { n: L.n, rooms: L.rooms, objs: L.objs };
      const broken = L.clues.filter((cl) => E.clueStatus(Pz, cl, S.pos) === -1).length;
      const conf = conflicts().size;
      toast(conf ? '🤔 Todos posicionados, mas há gente dividindo linha ou coluna.' :
        broken ? `🤔 Todos posicionados, mas ${broken} pista(s) não batem (✗).` :
        '🤔 Hmm… algo não se encaixa. Revise as pistas.', 'warn');
      CF.Sound.play('error');
      return;
    }
    S.solved = true;
    S.selected = -1;
    CF.Sound.play('solved');
    refresh();
    const vRoom = roomAt(solCell(L.victim));
    setTimeout(() => {
      setHL(cellsWhere((x) => roomAt(x) === vRoom));
      setTimeout(openAccuse, 900);
    }, 300);
  }

  // ------------------------------------------------------------ dica
  function hint() {
    if (S.solved) return;
    const wrong = S.pos.map((x, p) => (x >= 0 && x !== solCell(p) ? p : -1)).filter((p) => p >= 0);
    pushUndo();
    S.hints++;
    CF.Sound.play('hint');
    if (wrong.length) {
      const p = wrong[0];
      const x = S.pos[p];
      S.pos[p] = -1;
      toast(`💡 <b>${esc(L.people[p].name)}</b> não estava em ${coord(x)}. Tirei do mapa para você.`, 'hint');
      afterChange();
      return;
    }
    const fixed = S.pos.slice();
    const cand = E.candidates({ n: L.n, N: L.people.length, rooms: L.rooms, objs: L.objs }, L.clues, fixed);
    let best = -1, bestCount = 1e9;
    S.pos.forEach((x, p) => {
      if (x >= 0) return;
      const cnt = cand[p].reduce((s, v) => s + v, 0);
      if (cnt < bestCount) { bestCount = cnt; best = p; }
    });
    if (best < 0) return;
    const x = solCell(best);
    S.pos[best] = x;
    S.notes = S.notes.filter((y) => y !== x);
    toast(bestCount === 1
      ? `💡 Pelas pistas e pelas linhas/colunas, só sobra um lugar para <b>${esc(L.people[best].name)}</b>: ${coord(x)}.`
      : `💡 Essa era difícil! <b>${esc(L.people[best].name)}</b> estava em ${coord(x)}.`, 'hint');
    afterChange(x);
  }

  // ------------------------------------------------------------ acusação & veredito
  function openAccuse() {
    if (!S.solved || S.finished) return;
    const V = L.people[L.victim];
    const vRoom = roomAt(solCell(L.victim));
    const m = openModal(`
      <div class="modal-kicker">Todas as peças no lugar!</div>
      <h2>Quem é o culpado?</h2>
      <p>O corpo de <b>${esc(V.name)}</b> foi encontrado ${roomTag(L, vRoom)}. O culpado é a única pessoa que estava <b>sozinha com a vítima</b> naquele cômodo.</p>
      <div class="accuse-grid">
        ${L.people.map((P, p) => P.victim ? '' : `<button class="accuse-btn" data-p="${p}" style="--pc:${PERSON_COLORS[p % PERSON_COLORS.length]}"><span class="av">${P.emoji}</span><span>${esc(P.name)}</span><small>${esc(P.role || '')}</small></button>`).join('')}
      </div>
      <p class="accuse-msg" id="accuse-msg"></p>`, { cls: 'accuse', dismissable: true });
    $$('.accuse-btn', m).forEach((b) => b.addEventListener('click', () => accuse(+b.dataset.p, b)));
  }

  function accuse(p, btn) {
    if (p === L.murderer) { closeModal(); finish(); return; }
    S.wrong++;
    CF.Sound.play('wrong');
    btn.disabled = true;
    btn.classList.add('wrong');
    const pr = L.people[p];
    const vRoom = roomAt(solCell(L.victim));
    const pRoom = roomAt(S.pos[p]);
    $('#accuse-msg').innerHTML = pRoom === vRoom
      ? `Hmm… ${esc(pr.name)} estava lá, mas não sozinho(a).`
      : `${esc(pr.name)} estava ${roomTag(L, pRoom)} — longe da vítima. Olhe de novo o cômodo destacado. (−1 ⭐)`;
    refresh();
    saveRun();
  }

  function finish() {
    S.finished = true;
    const stars = starsNow();
    if (!L.random) {
      const prev = progress[L.id];
      progress[L.id] = {
        stars: Math.max(stars, prev ? prev.stars : 0),
        time: prev && prev.time ? Math.min(prev.time, S.elapsed) : S.elapsed,
      };
      saveProgress();
    }
    store.del(runKey());
    refresh();
    CF.Sound.play('stamp');
    setTimeout(() => CF.Sound.play('win'), 250);
    confetti();
    const M = L.people[L.murderer], V = L.people[L.victim];
    const vRoom = roomAt(solCell(L.victim));
    const next = !L.random && LEVELS.find((x) => x.id === L.id + 1);
    const m = openModal(`
      <div class="stamp">CASO FECHADO</div>
      <div class="verdict-face">${M.emoji}</div>
      <h2>${esc(M.name)}, ${esc(M.role || '')}!</h2>
      <p class="verdict-text">${esc(M.name)} estava sozinh${M.g === 'f' ? 'a' : 'o'} com ${esc(V.name)} ${roomTag(L, vRoom)}.</p>
      <p class="motive">“${esc(M.motive || 'O motivo morreu com a vítima.')}”</p>
      <div class="verdict-stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${0.4 + i * 0.25}s">★</span>`).join('')}</div>
      <p class="verdict-meta">⏱ ${fmtTime(S.elapsed)} · 💡 ${S.hints} dica(s) · ⚖️ ${S.wrong} acusação(ões) errada(s)</p>
      <div class="modal-actions">
        <button class="btn" id="v-map">🗂️ Casos</button>
        <button class="btn" id="v-again">⟲ Jogar de novo</button>
        ${L.random ? '<button class="btn btn-primary" id="v-random">🎲 Outro aleatório</button>' : next ? '<button class="btn btn-primary" id="v-next">Próximo caso →</button>' : '<button class="btn btn-primary" id="v-end">🏆 Fim!</button>'}
      </div>`, { cls: 'verdict', dismissable: false });
    $('#v-map', m).onclick = () => { closeModal(); show('cases'); };
    $('#v-again', m).onclick = () => { closeModal(); startLevel(L, { fresh: true, skipIntro: true }); };
    if ($('#v-next', m)) $('#v-next', m).onclick = () => { closeModal(); startLevel(next); };
    if ($('#v-random', m)) $('#v-random', m).onclick = () => { closeModal(); openRandomMenu(); };
    if ($('#v-end', m)) $('#v-end', m).onclick = () => { closeModal(); openEnding(); };
  }

  function openEnding() {
    const m = openModal(`
      <div class="modal-kicker">Todos os casos resolvidos</div>
      <h2>🏆 Detetive Lendário</h2>
      <p>Você fechou os ${LEVELS.length} casos com <b>${totalStars()} de ${LEVELS.length * 3} estrelas</b>. A cidade dorme tranquila — por enquanto.</p>
      <p>Continue treinando no <b>Caso aleatório</b>: cada partida gera um mistério novo.</p>
      <div class="modal-actions"><button class="btn" id="e-map">🗂️ Casos</button><button class="btn btn-primary" id="e-rand">🎲 Caso aleatório</button></div>`);
    $('#e-map', m).onclick = () => { closeModal(); show('cases'); };
    $('#e-rand', m).onclick = () => { closeModal(); openRandomMenu(); };
  }

  // ------------------------------------------------------------ introdução do caso
  function openIntro() {
    const ch = chapterOf(L);
    const V = L.people[L.victim];
    const suspects = L.people.filter((P) => !P.victim);
    const newCards = (L.newTypes || []).map((t) => {
      const info = CF.CLUE_INFO[t];
      return `<div class="newclue"><div class="nc-icon">${info.icon}</div><div><b>Nova pista: ${esc(info.title)}</b><p>${esc(info.text)}</p><em>Ex.: “${esc(info.ex)}”</em></div></div>`;
    }).join('');
    const m = openModal(`
      <div class="modal-kicker">${L.random ? 'Caso aleatório' : esc(ch.subtitle) + ' · Caso ' + L.id}</div>
      <h2>${esc(L.title)}</h2>
      <div class="intro-victim"><span class="av victim">${V.emoji}</span><div><small>Vítima</small><b>${esc(V.name)}</b></div></div>
      <p class="intro-text">${esc(L.intro)}</p>
      <div class="intro-suspects">${suspects.map((P) => `<span title="${esc(P.name + ', ' + (P.role || ''))}">${P.emoji}<small>${esc(P.name)}</small></span>`).join('')}</div>
      ${newCards}
      <div class="modal-actions"><button class="btn btn-primary btn-lg" id="intro-go">🔎 Investigar</button></div>`, { cls: 'intro', onClose: () => sizeBoard() });
    $('#intro-go', m).onclick = closeModal;
  }

  // ------------------------------------------------------------ manual
  function miniBoard(spec) {
    // spec: linhas de texto: '.' livre, 'T' mesa, 'P' planta, 'C' cadeira, 'B' cama, números = pessoa, rooms via letras minúsculas na 2ª grade
    const { cells, rooms, n } = spec;
    let html = `<div class="mini" style="--n:${n}">`;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const k = rooms[r][c];
      const ch = cells[r][c];
      const b = [
        r === 0 || rooms[r - 1][c] !== k ? 'bt' : '', r === n - 1 || rooms[r + 1][c] !== k ? 'bb' : '',
        c === 0 || rooms[r][c - 1] !== k ? 'bl' : '', c === n - 1 || rooms[r][c + 1] !== k ? 'br' : '',
      ].join(' ');
      const map = { T: '🕯️', P: '🪴', C: '🪑', B: '🛏️', S: '📚', x: '✕' };
      const people = { 1: '🤵', 2: '👩‍🍳', 3: '🧑‍🌾', 4: '🎩' };
      let inner = map[ch] || '';
      let cls = '';
      if (people[ch]) { inner = `<span class="mtok${ch === '4' ? ' victim' : ''}">${people[ch]}</span>`; }
      if ('TPS'.includes(ch)) cls = 'blocking';
      if (ch === 'x') cls = 'noted';
      if (spec.hl && spec.hl.includes(r * n + c)) cls += ' hl';
      html += `<div class="mcell ${b} ${cls}" style="--room:${ROOM_COLORS[k]}">${inner}</div>`;
    }
    return html + '</div>';
  }

  const MANUAL = () => [
    {
      title: '🔎 Bem-vindo, detetive',
      body: `<p>Em cada caso, alguém foi assassinado. Você recebe o <b>mapa da cena</b>, a lista de <b>suspeitos</b> e algumas <b>pistas</b>.</p>
        <p>Sua missão: descobrir <b>onde cada pessoa estava</b> no momento do crime — e então apontar o <b>culpado</b>.</p>
        <p class="muted">É como um sudoku, mas com pessoas em vez de números e um mistério em vez de somas.</p>`,
    },
    {
      title: '📏 Regra 1 — Uma por linha e coluna',
      body: `<p>Há exatamente <b>uma pessoa em cada linha</b> e <b>uma em cada coluna</b>. Num mapa 4×4 há 4 pessoas (3 suspeitos + a vítima).</p>
        ${miniBoard({ n: 4, rooms: [[0, 0, 1, 1], [0, 0, 1, 1], [2, 2, 2, 1], [2, 2, 2, 1]], cells: ['.1..', '...2', '3...', '..4.'] })}
        <p class="muted">Repare: nenhuma linha ou coluna tem duas pessoas.</p>`,
    },
    {
      title: '🪑 Regra 2 — Objetos',
      body: `<p>Algumas casas têm objetos. Dá para ficar <b>sobre</b> cadeiras 🪑, sofás 🛋️, camas 🛏️ e tapetes.</p>
        <p>Mas <b>ninguém</b> fica sobre objetos bloqueantes (casas listradas): mesas 🕯️, plantas 🪴, estantes 📚, estátuas 🗿, caixotes 📦 e pianos 🎹.</p>
        ${miniBoard({ n: 4, rooms: [[0, 0, 1, 1], [0, 0, 1, 1], [2, 2, 2, 1], [2, 2, 2, 1]], cells: ['.CT.', 'P..B', '..S.', 'C...'] })}
        <p class="muted">“Ao lado de” = casa vizinha em cima, embaixo, à esquerda ou à direita. Diagonal não conta.</p>`,
    },
    {
      title: '🚪 Regra 3 — Cômodos e pistas',
      body: `<p>As áreas coloridas, separadas por <b>paredes grossas</b>, são os cômodos. As pistas dizem coisas como:</p>
        <ul class="ex-list"><li>“Bento estava na <b>Cozinha</b>.”</li><li>“Lurdes estava <b>sentada em uma cadeira</b>.”</li><li>“Rafael estava na <b>linha 3</b>.”</li></ul>
        <p>Todas as pistas são verdadeiras e, juntas, levam a <b>uma única solução</b> — sem chute!</p>
        <p class="muted">Passe o mouse sobre uma pista para ver no mapa as casas relacionadas a ela.</p>`,
    },
    {
      title: '🩸 O culpado',
      body: `<p>A vítima também está no mapa. O <b>culpado</b> é a <b>única pessoa</b> que estava no mesmo cômodo que a vítima.</p>
        ${miniBoard({ n: 4, rooms: [[0, 0, 1, 1], [0, 0, 1, 1], [2, 2, 2, 1], [2, 2, 2, 1]], cells: ['.1..', '...2', '3...', '..4.'], hl: [8, 9, 10, 12, 13, 14] })}
        <p class="muted">Aqui o corpo 🎩 está no cômodo de baixo, junto apenas do jardineiro 🧑‍🌾. Culpado!</p>`,
    },
    {
      title: '🖱️ Controles',
      body: `<ul class="ex-list">
          <li><b>Clique</b> em uma pessoa no dossiê (ou tecle <kbd>1</kbd>–<kbd>8</kbd>) e depois numa casa do mapa. Também dá para <b>arrastar</b>.</li>
          <li><b>Botão direito</b> numa casa vazia marca <b>✕</b> (não pode ser aqui). Numa pessoa, tira ela do mapa.</li>
          <li><kbd>N</kbd> liga o modo anotação · <kbd>Ctrl</kbd>+<kbd>Z</kbd> desfaz · <kbd>Esc</kbd> cancela.</li>
          <li>As pistas ficam <b class="ok">✓</b> quando cumpridas e <b class="bad">✗</b> quando quebradas. Clique numa pista para riscá-la.</li>
          <li>💡 <b>Dica</b> ajuda, mas custa uma estrela.</li>
        </ul>`,
    },
    {
      title: '🧠 Dicas de mestre',
      body: `<ul class="ex-list">
          <li>Comece pelas pistas mais <b>restritivas</b>: objetos únicos no mapa, cômodos pequenos.</li>
          <li>Cada linha <b>precisa</b> de alguém. Se só uma pessoa cabe numa linha, ela está lá.</li>
          <li>Ao posicionar alguém, a linha e a coluna inteiras ficam proibidas para os outros.</li>
          <li>Use ✕ à vontade. Eliminar é metade do trabalho de um detetive.</li>
        </ul>
        <p>Pronto? O primeiro caso espera por você.</p>`,
    },
  ];

  function openManual(after) {
    const pages = MANUAL();
    let i = 0;
    const render = () => {
      const pg = pages[i];
      const m = openModal(`
        <div class="modal-kicker">Manual do detetive · ${i + 1}/${pages.length}</div>
        <h2>${pg.title}</h2>
        <div class="manual-body">${pg.body}</div>
        <div class="dots">${pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="modal-actions">
          <button class="btn" id="m-prev" ${i === 0 ? 'disabled' : ''}>← Voltar</button>
          ${i < pages.length - 1 ? '<button class="btn btn-primary" id="m-next">Próximo →</button>' : `<button class="btn btn-primary" id="m-done">${after ? 'Começar o caso 🔎' : 'Entendi!'}</button>`}
        </div>`, { cls: 'manual', onClose: () => { store.set('manualSeen', true); if (after) after(); } });
      $('#m-prev', m).onclick = () => { i--; modalOnClose = null; render(); };
      if ($('#m-next', m)) $('#m-next', m).onclick = () => { i++; modalOnClose = null; render(); };
      if ($('#m-done', m)) $('#m-done', m).onclick = () => { modalOnClose = () => { store.set('manualSeen', true); if (after) after(); }; closeModal(); };
      modalOnClose = () => { store.set('manualSeen', true); if (after) after(); };
    };
    render();
  }

  // ------------------------------------------------------------ caso aleatório
  const RANDOM_DIFFS = [
    { key: 'facil', label: 'Fácil', icon: '🔍', n: 5, rooms: 4, types: ['room', 'on', 'row', 'col', 'notRoom', 'beside', 'floor'], maxTier: 1, extra: 1 },
    { key: 'medio', label: 'Médio', icon: '🔍🔍', n: 6, rooms: 5, types: ['room', 'on', 'row', 'col', 'notRoom', 'beside', 'floor', 'alone', 'same'], maxTier: 2, extra: 0, weights: { row: 0.45, col: 0.45 } },
    { key: 'dificil', label: 'Difícil', icon: '🔍🔍🔍', n: 7, rooms: 6, types: ['room', 'on', 'row', 'col', 'notRoom', 'beside', 'floor', 'alone', 'same', 'above', 'left'], maxTier: 3, minTier: 2, extra: 0, weights: { row: 0.25, col: 0.25, room: 0.8 } },
    { key: 'mestre', label: 'Mestre', icon: '🎩', n: 8, rooms: 7, types: ['room', 'on', 'row', 'col', 'notRoom', 'beside', 'floor', 'alone', 'same', 'above', 'left'], maxTier: 3, minTier: 3, extra: 0, weights: { row: 0.25, col: 0.25, room: 0.8 } },
  ];
  const RANDOM_INTROS = [
    'Um telefonema anônimo no meio da noite: “Venha rápido, alguém foi assassinado.”',
    'A chuva não para. Dentro do prédio, todos juram inocência. Um deles está mentindo.',
    'As testemunhas lembram de detalhes soltos. Junte as peças antes que o culpado escape.',
    'Uma festa, um apagão, um grito. Quando a luz voltou, havia um corpo no chão.',
  ];
  const RANDOM_VICTIMS = [
    { name: 'Sr. Quintino', emoji: '🎩', g: 'm' }, { name: 'Dona Estela', emoji: '👒', g: 'f' },
    { name: 'Dr. Jairo', emoji: '💼', g: 'm' }, { name: 'Madame Yara', emoji: '💎', g: 'f' },
    { name: 'Sr. Wilson', emoji: '🗝️', g: 'm' }, { name: 'Lady Marta', emoji: '🌹', g: 'f' },
  ];

  function openRandomMenu() {
    const saved = store.get('run_random', null);
    const m = openModal(`
      <div class="modal-kicker">Treino infinito</div>
      <h2>🎲 Caso aleatório</h2>
      <p>Um mistério inédito, gerado na hora e verificado para ter solução única.</p>
      <div class="diff-grid">${RANDOM_DIFFS.map((d) => `<button class="diff-btn" data-k="${d.key}"><span>${d.icon}</span><b>${d.label}</b><small>${d.n}×${d.n} · ${d.n - 1} suspeitos</small></button>`).join('')}</div>
      ${saved && saved.level ? '<div class="modal-actions"><button class="btn" id="r-resume">↺ Retomar caso aleatório em andamento</button></div>' : ''}
      <p class="muted" id="r-msg"></p>`, { cls: 'random' });
    $$('.diff-btn', m).forEach((b) => b.addEventListener('click', () => {
      $('#r-msg').textContent = 'Preparando a cena do crime…';
      $$('.diff-btn', m).forEach((x) => (x.disabled = true));
      setTimeout(() => {
        const d = RANDOM_DIFFS.find((x) => x.key === b.dataset.k);
        const seed = (Math.random() * 2 ** 31) >>> 0;
        const R = E.rng(seed);
        const ch = E.pick(CF.CHAPTERS, R);
        const def = Object.assign({}, d, {
          title: 'Caso #' + String(seed % 100000).padStart(5, '0'),
          intro: E.pick(RANDOM_INTROS, R) + ` Local: ${ch.title}.`,
          victim: E.pick(RANDOM_VICTIMS, R),
          newTypes: [],
        });
        const lvl = CF.makeCase(ch, def, seed);
        if (!lvl) { $('#r-msg').textContent = 'Não consegui montar o caso, tente de novo.'; $$('.diff-btn', m).forEach((x) => (x.disabled = false)); return; }
        lvl.random = true;
        store.del('run_random');
        closeModal();
        startLevel(lvl, { fresh: true });
        saveRun();
      }, 30);
    }));
    if ($('#r-resume', m)) $('#r-resume', m).onclick = () => { closeModal(); startLevel(saved.level); };
  }

  // ------------------------------------------------------------ botões do jogo
  $('#btn-back').addEventListener('click', () => { saveRun(); show('cases'); });
  $('#btn-note').addEventListener('click', () => { S.noteMode = !S.noteMode; refresh(); });
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-hint').addEventListener('click', hint);
  $('#btn-accuse').addEventListener('click', openAccuse);
  $('#btn-story').addEventListener('click', openIntro);
  $('#btn-help').addEventListener('click', () => openManual());
  $('#btn-reset').addEventListener('click', () => {
    const m = openModal(`<h2>Recomeçar o caso?</h2><p>Todas as posições e anotações serão apagadas. O tempo e as dicas usadas continuam contando.</p>
      <div class="modal-actions"><button class="btn" id="rs-no">Cancelar</button><button class="btn btn-primary" id="rs-yes">Recomeçar</button></div>`);
    $('#rs-no', m).onclick = closeModal;
    $('#rs-yes', m).onclick = () => {
      pushUndo();
      S.pos = S.pos.map(() => -1); S.notes = []; S.struck = []; S.selected = -1;
      closeModal();
      afterChange();
    };
  });
  $('#btn-sound').addEventListener('click', () => {
    settings.sound = !settings.sound;
    CF.Sound.enabled = settings.sound;
    saveSettings();
    $('#btn-sound').textContent = settings.sound ? '🔊' : '🔇';
  });
  $('#opt-shade').addEventListener('change', (e) => { settings.shade = e.target.checked; saveSettings(); refresh(); });

  document.addEventListener('keydown', (e) => {
    if ($('#modal-back').classList.contains('open')) {
      if (e.key === 'Escape' && $('#modal-back').dataset.dismissable) closeModal();
      return;
    }
    if (!$('#screen-game').classList.contains('active') || !S) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.key === 'Escape') { selectPerson(-1); return; }
    if (e.key.toLowerCase() === 'n') { S.noteMode = !S.noteMode; refresh(); return; }
    const d = parseInt(e.key, 10);
    if (d >= 1 && d <= L.people.length) selectPerson(S.selected === d - 1 ? -1 : d - 1);
  });

  // ------------------------------------------------------------ início
  renderTitle();
  if (location.hash.startsWith('#caso-')) {
    const id = parseInt(location.hash.slice(6), 10);
    const lv = LEVELS.find((x) => x.id === id);
    if (lv) startLevel(lv, { skipIntro: true });
  }
  CF.Game = { startLevel, get L() { return L; }, get S() { return S; } };
})();
