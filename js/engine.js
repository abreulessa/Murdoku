/*
 * Caso Fechado — motor de puzzles
 * Gera tabuleiros (cômodos + objetos), uma solução, pistas e um resolvedor lógico
 * que garante que cada caso tem solução única alcançável por dedução.
 * Funciona no navegador (window.CF) e no Node (globalThis.CF).
 */
(function (root) {
  'use strict';
  const CF = (root.CF = root.CF || {});

  // ---------------------------------------------------------------- objetos
  // block: ninguém pode ficar nessa casa. Os demais podem ser ocupados.
  const OBJ = {
    cadeira: { block: false, label: 'Cadeira', emoji: '🪑', art: 'uma cadeira', pose: 'sentado' },
    sofa:    { block: false, label: 'Sofá',    emoji: '🛋️', art: 'um sofá',     pose: 'sentado' },
    cama:    { block: false, label: 'Cama',    emoji: '🛏️', art: 'uma cama',    pose: 'deitado' },
    tapete:  { block: false, label: 'Tapete',  emoji: '',   art: 'um tapete',   pose: 'sobre' },
    mesa:    { block: true,  label: 'Mesa',    emoji: '🕯️', art: 'uma mesa' },
    planta:  { block: true,  label: 'Planta',  emoji: '🪴', art: 'uma planta' },
    estante: { block: true,  label: 'Estante', emoji: '📚', art: 'uma estante' },
    piano:   { block: true,  label: 'Piano',   emoji: '🎹', art: 'um piano' },
    estatua: { block: true,  label: 'Estátua', emoji: '🗿', art: 'uma estátua' },
    caixa:   { block: true,  label: 'Caixotes', emoji: '📦', art: 'uma pilha de caixotes' },
  };

  // ---------------------------------------------------------------- RNG
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, R) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  const pick = (a, R) => a[Math.floor(R() * a.length)];
  const range = (n) => Array.from({ length: n }, (_, i) => i);

  // ---------------------------------------------------------------- cômodos
  function makeRooms(n, k, R) {
    const merges = k >= 4 ? Math.floor(R() * 3) : Math.floor(R() * 2);
    const target = k + merges;
    let rects = [{ r: 0, c: 0, h: n, w: n }];
    let guard = 0;
    while (rects.length < target && guard++ < 400) {
      const sp = rects.filter((x) => x.h * x.w >= 4);
      if (!sp.length) break;
      let tot = sp.reduce((s, x) => s + (x.h * x.w) ** 2, 0);
      let t = R() * tot, rect = sp[0];
      for (const x of sp) { t -= (x.h * x.w) ** 2; if (t <= 0) { rect = x; break; } }
      let horiz;
      if (rect.h >= 2 && rect.w >= 2) horiz = rect.h > rect.w ? R() < 0.8 : rect.w > rect.h ? R() < 0.2 : R() < 0.5;
      else horiz = rect.h >= 2;
      const len = horiz ? rect.h : rect.w, other = horiz ? rect.w : rect.h;
      const cuts = [];
      for (let i = 1; i < len; i++) if (i * other >= 2 && (len - i) * other >= 2) cuts.push(i);
      if (!cuts.length) continue;
      const cut = pick(cuts, R);
      const a = horiz ? { r: rect.r, c: rect.c, h: cut, w: rect.w } : { r: rect.r, c: rect.c, h: rect.h, w: cut };
      const b = horiz ? { r: rect.r + cut, c: rect.c, h: rect.h - cut, w: rect.w } : { r: rect.r, c: rect.c + cut, h: rect.h, w: rect.w - cut };
      rects.splice(rects.indexOf(rect), 1, a, b);
    }
    const g = range(n).map(() => Array(n).fill(0));
    rects.forEach((x, i) => { for (let r = x.r; r < x.r + x.h; r++) for (let c = x.c; c < x.c + x.w; c++) g[r][c] = i; });
    let count = rects.length;
    const maxRoom = Math.ceil((n * n * 1.8) / k);
    const size = (id) => g.flat().filter((v) => v === id).length;
    while (count > k) {
      const pairs = [];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (c + 1 < n && g[r][c] !== g[r][c + 1]) pairs.push([g[r][c], g[r][c + 1]]);
        if (r + 1 < n && g[r][c] !== g[r + 1][c]) pairs.push([g[r][c], g[r + 1][c]]);
      }
      let ok = pairs.filter(([a, b]) => size(a) + size(b) <= maxRoom);
      if (!ok.length) ok = pairs;
      const [a, b] = pick(ok, R);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (g[r][c] === b) g[r][c] = a;
      count--;
    }
    // renumera em ordem de leitura
    const map = new Map();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!map.has(g[r][c])) map.set(g[r][c], map.size);
    return g.map((row) => row.map((v) => map.get(v)));
  }

  // ---------------------------------------------------------------- objetos
  function nb4(n, r, c) {
    const out = [];
    if (r > 0) out.push([r - 1, c]);
    if (r < n - 1) out.push([r + 1, c]);
    if (c > 0) out.push([r, c - 1]);
    if (c < n - 1) out.push([r, c + 1]);
    return out;
  }

  function placeObjects(n, rooms, theme, R) {
    const objs = range(n).map(() => Array(n).fill(null));
    const empty = (r, c) => !objs[r][c];
    const cells = shuffle(range(n * n).map((x) => [Math.floor(x / n), x % n]), R);
    const blockTotal = Math.round(n * n * (0.17 + R() * 0.06));
    const occTotal = Math.round(n * n * (0.16 + R() * 0.06));
    let blocks = 0, occ = 0;

    // mesas com cadeiras ao redor
    const tables = Math.max(1, Math.round(n / 3.2));
    for (let i = 0; i < tables; i++) {
      for (const [r, c] of shuffle(cells.slice(), R)) {
        if (!empty(r, c)) continue;
        const free = nb4(n, r, c).filter(([a, b]) => empty(a, b));
        if (free.length < 2) continue;
        objs[r][c] = 'mesa'; blocks++;
        const chairs = shuffle(free, R).slice(0, 1 + (R() < 0.5 ? 1 : 0));
        for (const [a, b] of chairs) { objs[a][b] = 'cadeira'; occ++; }
        break;
      }
    }
    const blockTypes = theme.block || ['planta', 'estante'];
    const occTypes = theme.occ || ['sofa', 'tapete'];
    const put = (type) => {
      const border = type === 'estante' || type === 'caixa' || type === 'piano';
      let options = cells.filter(([r, c]) => empty(r, c));
      if (border && R() < 0.75) {
        const b = options.filter(([r, c]) => r === 0 || c === 0 || r === n - 1 || c === n - 1);
        if (b.length) options = b;
      }
      if (!options.length) return false;
      const [r, c] = pick(options, R);
      objs[r][c] = type;
      return true;
    };
    while (blocks < blockTotal) { if (!put(pick(blockTypes, R))) break; blocks++; }
    while (occ < occTotal) { if (!put(pick(occTypes, R))) break; occ++; }
    return objs;
  }

  function isBlocked(objs, r, c) {
    const o = objs[r][c];
    return !!(o && OBJ[o].block);
  }

  function findPermutation(n, objs, R) {
    const cols = Array(n).fill(-1), used = Array(n).fill(false);
    let steps = 0;
    function dfs(r) {
      if (r === n) return true;
      if (++steps > 5000) return false;
      for (const c of shuffle(range(n), R)) {
        if (used[c] || isBlocked(objs, r, c)) continue;
        used[c] = true; cols[r] = c;
        if (dfs(r + 1)) return true;
        used[c] = false;
      }
      return false;
    }
    return dfs(0) ? cols : null;
  }

  // ---------------------------------------------------------------- pistas
  const UNARY = new Set(['room', 'notRoom', 'on', 'floor', 'beside', 'row', 'col']);
  const BINARY = new Set(['same', 'above', 'left']);

  function unaryTest(P, cl, x) {
    const n = P.n, r = Math.floor(x / n), c = x % n;
    switch (cl.t) {
      case 'room': return P.rooms[r][c] === cl.room;
      case 'notRoom': return P.rooms[r][c] !== cl.room;
      case 'on': return P.objs[r][c] === cl.obj;
      case 'floor': return !P.objs[r][c];
      case 'beside': return nb4(n, r, c).some(([a, b]) => P.objs[a][b] === cl.obj);
      case 'row': return r === cl.r;
      case 'col': return c === cl.c;
    }
    return true;
  }
  function relTest(P, cl, x, y) {
    const n = P.n;
    const rx = Math.floor(x / n), cx = x % n, ry = Math.floor(y / n), cy = y % n;
    switch (cl.t) {
      case 'same': return P.rooms[rx][cx] === P.rooms[ry][cy];
      case 'above': return rx < ry;
      case 'left': return cx < cy;
    }
    return true;
  }

  /** status de uma pista dado um posicionamento parcial: 1 = ok, -1 = violada, 0 = em aberto */
  function clueStatus(P, cl, pos) {
    const a = pos[cl.p];
    if (UNARY.has(cl.t)) return a < 0 ? 0 : unaryTest(P, cl, a) ? 1 : -1;
    if (BINARY.has(cl.t)) {
      const b = pos[cl.q];
      if (a < 0 || b < 0) return 0;
      return relTest(P, cl, a, b) ? 1 : -1;
    }
    if (cl.t === 'alone') {
      if (a < 0) return 0;
      const room = P.rooms[Math.floor(a / P.n)][a % P.n];
      let all = true;
      for (let q = 0; q < pos.length; q++) {
        if (q === cl.p) continue;
        if (pos[q] < 0) { all = false; continue; }
        if (P.rooms[Math.floor(pos[q] / P.n)][pos[q] % P.n] === room) return -1;
      }
      return all ? 1 : 0;
    }
    return 0;
  }

  function allFacts(P, allowed, R) {
    const n = P.n, N = P.N, out = [];
    const cellOf = (p) => P.sol[p];
    const roomCount = Math.max(...P.rooms.flat()) + 1;
    for (let p = 0; p < N; p++) {
      const [r, c] = cellOf(p);
      const room = P.rooms[r][c], obj = P.objs[r][c];
      const isV = p === P.victim;
      if (allowed.room) out.push({ t: 'room', p, room });
      if (allowed.notRoom) {
        const others = shuffle(range(roomCount).filter((k) => k !== room), R).slice(0, 2);
        for (const k of others) out.push({ t: 'notRoom', p, room: k });
      }
      if (allowed.on && obj) out.push({ t: 'on', p, obj });
      if (allowed.floor && !obj) out.push({ t: 'floor', p });
      if (allowed.beside) {
        const types = new Set(nb4(n, r, c).map(([a, b]) => P.objs[a][b]).filter(Boolean));
        for (const o of types) out.push({ t: 'beside', p, obj: o });
      }
      if (allowed.row) out.push({ t: 'row', p, r });
      if (allowed.col) out.push({ t: 'col', p, c });
      if (allowed.alone && !isV) {
        const alone = range(N).every((q) => q === p || P.rooms[cellOf(q)[0]][cellOf(q)[1]] !== room);
        if (alone) out.push({ t: 'alone', p });
      }
    }
    for (let p = 0; p < N; p++) for (let q = p + 1; q < N; q++) {
      if (p === P.victim || q === P.victim) continue;
      const [rp, cp] = cellOf(p), [rq, cq] = cellOf(q);
      if (allowed.same && P.rooms[rp][cp] === P.rooms[rq][cq]) out.push({ t: 'same', p, q });
      if (allowed.above) out.push(rp < rq ? { t: 'above', p, q } : { t: 'above', p: q, q: p });
      if (allowed.left) out.push(cp < cq ? { t: 'left', p, q } : { t: 'left', p: q, q: p });
    }
    return out;
  }

  // ---------------------------------------------------------------- resolvedor lógico
  function buildCtx(P, clues) {
    const n = P.n, C = n * n, N = P.N;
    const rowOf = new Int8Array(C), colOf = new Int8Array(C), roomOf = new Int8Array(C);
    const roomCount = Math.max(...P.rooms.flat()) + 1;
    const roomCells = range(roomCount).map(() => []);
    for (let x = 0; x < C; x++) {
      rowOf[x] = Math.floor(x / n); colOf[x] = x % n; roomOf[x] = P.rooms[rowOf[x]][colOf[x]];
      roomCells[roomOf[x]].push(x);
    }
    const init = [];
    for (let p = 0; p < N; p++) {
      const a = new Uint8Array(C);
      for (let x = 0; x < C; x++) a[x] = isBlocked(P.objs, rowOf[x], colOf[x]) ? 0 : 1;
      init.push(a);
    }
    for (const cl of clues) if (UNARY.has(cl.t)) {
      const a = init[cl.p];
      for (let x = 0; x < C; x++) if (a[x] && !unaryTest(P, cl, x)) a[x] = 0;
    }
    return {
      P, n, C, N, rowOf, colOf, roomOf, roomCells, roomCount, init,
      binary: clues.filter((c) => BINARY.has(c.t)),
      alone: clues.filter((c) => c.t === 'alone').map((c) => c.p),
    };
  }

  const clone = (cand) => cand.map((a) => a.slice());

  function propagate(ctx, cand, tier) {
    const { n, C, N, rowOf, colOf, roomOf, roomCells, roomCount, P } = ctx;
    let changed = true, loops = 0;
    while (changed) {
      changed = false;
      if (++loops > 500) break;
      // 1) casas únicas -> libera linha/coluna
      for (let p = 0; p < N; p++) {
        let cnt = 0, last = -1;
        const a = cand[p];
        for (let x = 0; x < C; x++) if (a[x]) { cnt++; last = x; }
        if (cnt === 0) return false;
        if (cnt === 1) {
          const r = rowOf[last], c = colOf[last];
          for (let q = 0; q < N; q++) {
            if (q === p) continue;
            const b = cand[q];
            for (let i = 0; i < n; i++) {
              const y1 = r * n + i, y2 = i * n + c;
              if (b[y1]) { b[y1] = 0; changed = true; }
              if (b[y2]) { b[y2] = 0; changed = true; }
            }
          }
        }
      }
      // 2) toda linha / coluna precisa de exatamente uma pessoa
      for (let line = 0; line < n; line++) {
        for (const isRow of [true, false]) {
          let who = -1, count = 0;
          for (let p = 0; p < N && count < 2; p++) {
            const a = cand[p];
            for (let i = 0; i < n; i++) {
              const x = isRow ? line * n + i : i * n + line;
              if (a[x]) { count++; who = p; break; }
            }
          }
          if (count === 0) return false;
          if (count === 1) {
            const a = cand[who];
            for (let x = 0; x < C; x++) {
              if (a[x] && (isRow ? rowOf[x] !== line : colOf[x] !== line)) { a[x] = 0; changed = true; }
            }
          }
        }
      }
      // 3) pistas entre duas pessoas
      for (const cl of ctx.binary) {
        for (const [p, q, fwd] of [[cl.p, cl.q, true], [cl.q, cl.p, false]]) {
          const a = cand[p], b = cand[q];
          for (let x = 0; x < C; x++) {
            if (!a[x]) continue;
            let ok = false;
            for (let y = 0; y < C && !ok; y++) {
              if (!b[y] || rowOf[x] === rowOf[y] || colOf[x] === colOf[y]) continue;
              ok = fwd ? relTest(P, cl, x, y) : relTest(P, cl, y, x);
            }
            if (!ok) { a[x] = 0; changed = true; }
          }
        }
      }
      // 4) "sozinho no cômodo"
      for (const p of ctx.alone) {
        // se outra pessoa está presa num cômodo, p não pode estar lá
        for (let q = 0; q < N; q++) {
          if (q === p) continue;
          let room = -1, single = true;
          for (let x = 0; x < C; x++) if (cand[q][x]) {
            if (room === -1) room = roomOf[x]; else if (room !== roomOf[x]) { single = false; break; }
          }
          if (single && room >= 0) for (const x of roomCells[room]) if (cand[p][x]) { cand[p][x] = 0; changed = true; }
        }
        let room = -1, single = true;
        for (let x = 0; x < C; x++) if (cand[p][x]) {
          if (room === -1) room = roomOf[x]; else if (room !== roomOf[x]) { single = false; break; }
        }
        if (single && room >= 0) for (let q = 0; q < N; q++) {
          if (q === p) continue;
          for (const x of roomCells[room]) if (cand[q][x]) { cand[q][x] = 0; changed = true; }
        }
      }
      // 5) pares nus (tier 2): duas pessoas presas nas mesmas duas linhas/colunas
      if (tier >= 2 && !changed) {
        for (const isRow of [true, false]) {
          const masks = cand.map((a) => {
            let m = 0;
            for (let x = 0; x < C; x++) if (a[x]) m |= 1 << (isRow ? rowOf[x] : colOf[x]);
            return m;
          });
          const bits = (m) => { let k = 0; while (m) { m &= m - 1; k++; } return k; };
          for (let p = 0; p < N; p++) for (let q = p + 1; q < N; q++) {
            const m = masks[p] | masks[q];
            if (bits(m) !== 2) continue;
            for (let s = 0; s < N; s++) {
              if (s === p || s === q) continue;
              const a = cand[s];
              for (let x = 0; x < C; x++) {
                if (a[x] && m & (1 << (isRow ? rowOf[x] : colOf[x]))) { a[x] = 0; changed = true; }
              }
            }
          }
        }
      }
    }
    return true;
  }

  const allSingle = (cand) => cand.every((a) => { let k = 0; for (const v of a) k += v; return k === 1; });

  /** resolve até o nível de técnica `tier`. Retorna 'solved' | 'stuck' | 'contradiction' */
  function solve(ctx, tier, start) {
    const cand = start ? clone(start) : clone(ctx.init);
    if (!propagate(ctx, cand, Math.min(tier, 2))) return { result: 'contradiction', cand };
    if (allSingle(cand)) return { result: 'solved', cand };
    if (tier < 3) return { result: 'stuck', cand };
    let progress = true;
    while (progress) {
      progress = false;
      outer: for (let p = 0; p < ctx.N; p++) {
        let cnt = 0;
        for (const v of cand[p]) cnt += v;
        if (cnt < 2) continue;
        for (let x = 0; x < ctx.C; x++) {
          if (!cand[p][x]) continue;
          const t = clone(cand);
          t[p].fill(0); t[p][x] = 1;
          if (!propagate(ctx, t, 2)) {
            cand[p][x] = 0;
            if (!propagate(ctx, cand, 2)) return { result: 'contradiction', cand };
            progress = true;
            break outer;
          }
        }
      }
      if (allSingle(cand)) return { result: 'solved', cand };
    }
    return { result: 'stuck', cand };
  }

  function grade(P, clues, maxTier = 3) {
    const ctx = buildCtx(P, clues);
    for (let t = 1; t <= maxTier; t++) if (solve(ctx, t).result === 'solved') return t;
    return 99;
  }

  /** contagem de soluções por força bruta (para verificação) */
  function countSolutions(P, clues, limit = 2) {
    const ctx = buildCtx(P, clues);
    const { N, C, rowOf, colOf, roomOf } = ctx;
    const pos = Array(N).fill(-1);
    const usedR = new Uint8Array(P.n), usedC = new Uint8Array(P.n);
    const order = range(N).sort((a, b) => ctx.init[a].reduce((s, v) => s + v, 0) - ctx.init[b].reduce((s, v) => s + v, 0));
    let count = 0;
    function okBinary() {
      for (const cl of ctx.binary) {
        if (pos[cl.p] >= 0 && pos[cl.q] >= 0 && !relTest(P, cl, pos[cl.p], pos[cl.q])) return false;
      }
      return true;
    }
    function dfs(i) {
      if (count >= limit) return;
      if (i === N) {
        for (const p of ctx.alone) for (let q = 0; q < N; q++) if (q !== p && roomOf[pos[q]] === roomOf[pos[p]]) return;
        count++;
        return;
      }
      const p = order[i];
      for (let x = 0; x < C; x++) {
        if (!ctx.init[p][x] || usedR[rowOf[x]] || usedC[colOf[x]]) continue;
        pos[p] = x; usedR[rowOf[x]] = 1; usedC[colOf[x]] = 1;
        if (okBinary()) dfs(i + 1);
        pos[p] = -1; usedR[rowOf[x]] = 0; usedC[colOf[x]] = 0;
      }
    }
    dfs(0);
    return count;
  }

  /** candidatos atuais (para a dica): fixa pessoas já posicionadas corretamente */
  function candidates(P, clues, fixed) {
    const ctx = buildCtx(P, clues);
    const cand = clone(ctx.init);
    fixed.forEach((x, p) => { if (x >= 0) { cand[p].fill(0); cand[p][x] = 1; } });
    propagate(ctx, cand, 2);
    return cand;
  }

  // ---------------------------------------------------------------- geração
  const DEFAULT_W = { room: 1, notRoom: 0.6, on: 1.1, floor: 0.5, beside: 1, row: 0.8, col: 0.8, alone: 1, same: 1, above: 0.9, left: 0.9 };

  function selectClues(P, cfg, R) {
    const allowed = {};
    cfg.types.forEach((t) => (allowed[t] = true));
    const pool = allFacts(P, allowed, R);
    const w = Object.assign({}, DEFAULT_W, cfg.weights || {});
    const keyed = pool.map((f) => ({ f, k: -Math.log(R() + 1e-12) / (w[f.t] || 1) }));
    keyed.sort((a, b) => a.k - b.k);
    const order = keyed.map((o) => o.f);
    const maxTier = cfg.maxTier || 1;
    const addTier = Math.min(maxTier, 2);
    const chosen = [];
    for (const t of cfg.newTypes || []) {
      const f = order.find((o) => o.t === t && !chosen.includes(o));
      if (!f) return null;
      chosen.push(f);
    }
    const solves = (cl, tier) => solve(buildCtx(P, cl), tier).result === 'solved';
    for (const f of order) {
      if (solves(chosen, addTier)) break;
      if (!chosen.includes(f)) chosen.push(f);
    }
    if (!solves(chosen, addTier)) return null;
    // minimiza
    let clues = chosen.slice();
    for (const f of shuffle(chosen.slice(), R)) {
      const isNewSole = (cfg.newTypes || []).includes(f.t) && clues.filter((c) => c.t === f.t).length === 1;
      if (isNewSole) continue;
      const test = clues.filter((c) => c !== f);
      if (solves(test, maxTier)) clues = test;
    }
    // pistas extras (redundantes) para fases fáceis
    const rest = shuffle(order.filter((f) => !clues.includes(f) && f.t !== 'row' && f.t !== 'col'), R);
    for (let i = 0; i < (cfg.extra || 0) && i < rest.length; i++) clues.push(rest[i]);
    const tier = grade(P, clues, 3);
    if (tier > maxTier) return null;
    // ordena por pessoa
    clues.sort((a, b) => a.p - b.p);
    return { clues, tier };
  }

  /**
   * cfg: { n, rooms, types, newTypes, maxTier, extra, weights, theme:{block,occ} }
   */
  function generate(cfg, seed) {
    const R = rng(seed);
    const n = cfg.n;
    for (let attempt = 0; attempt < 300; attempt++) {
      const rooms = makeRooms(n, cfg.rooms, R);
      const objs = placeObjects(n, rooms, cfg.theme || {}, R);
      // nenhuma linha/coluna totalmente bloqueada, nenhum cômodo totalmente bloqueado
      let bad = false;
      for (let i = 0; i < n && !bad; i++) {
        if (range(n).every((j) => isBlocked(objs, i, j))) bad = true;
        if (range(n).every((j) => isBlocked(objs, j, i))) bad = true;
      }
      const roomCount = Math.max(...rooms.flat()) + 1;
      for (let k = 0; k < roomCount && !bad; k++) {
        let free = 0;
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (rooms[r][c] === k && !isBlocked(objs, r, c)) free++;
        if (!free) bad = true;
      }
      if (bad) continue;
      const cols = findPermutation(n, objs, R);
      if (!cols) continue;
      const cells = cols.map((c, r) => [r, c]);
      const roomOfCell = ([r, c]) => rooms[r][c];
      // posição da vítima: cômodo com exatamente 2 pessoas
      const vOptions = cells.filter((cell) => cells.filter((o) => roomOfCell(o) === roomOfCell(cell)).length === 2);
      if (!vOptions.length) continue;
      const vCell = pick(vOptions, R);
      const mCell = cells.find((o) => o !== vCell && roomOfCell(o) === roomOfCell(vCell));
      const others = shuffle(cells.filter((o) => o !== vCell && o !== mCell), R);
      const N = n, victim = N - 1;
      const murderer = Math.floor(R() * (N - 1));
      const sol = Array(N);
      sol[victim] = vCell; sol[murderer] = mCell;
      let k = 0;
      for (let p = 0; p < N - 1; p++) if (p !== murderer) sol[p] = others[k++];
      const P = { n, N, rooms, objs, sol, victim, murderer };
      const sel = selectClues(P, cfg, R);
      if (!sel) continue;
      if (cfg.minTier && sel.tier < cfg.minTier && attempt < 120) continue;
      P.clues = sel.clues;
      P.tier = sel.tier;
      P.seed = seed;
      return P;
    }
    return null;
  }

  CF.Engine = {
    OBJ, rng, shuffle, pick, nb4, isBlocked, unaryTest, relTest, clueStatus,
    buildCtx, solve, grade, countSolutions, candidates, generate,
  };
})(typeof window !== 'undefined' ? window : globalThis);
