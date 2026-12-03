#!/usr/bin/env node
/*
 * Gera js/levels.js a partir de js/content.js usando o motor de puzzles.
 * Cada fase é verificada por força bruta: solução única.
 *   node tools/build-levels.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'js/engine.js'));
require(path.join(ROOT, 'js/content.js'));
require(path.join(ROOT, 'js/cases.js'));
const CF = globalThis.CF;

const TRIES = 6;
const levels = [];
let id = 0;
for (const ch of CF.CHAPTERS) {
  ch.levels.forEach((def, i) => {
    id++;
    const candidates = [];
    for (let t = 0; t < TRIES * 4 && candidates.length < TRIES; t++) {
      const seed = id * 100003 + t * 7919 + 17;
      const L = CF.makeCase(ch, def, seed);
      if (!L) continue;
      const sols = CF.Engine.countSolutions(
        { n: L.n, N: L.people.length, rooms: L.rooms, objs: L.objs }, L.clues, 2);
      if (sols !== 1) { console.warn('  descartado (soluções=' + sols + ')'); continue; }
      candidates.push(L);
    }
    if (!candidates.length) throw new Error('Falha ao gerar a fase ' + id);
    // prefere o nível de dificuldade desejado; depois, menos pistas = mais desafiador nas fases avançadas
    const want = def.minTier || 1;
    candidates.sort((a, b) => {
      const da = Math.abs(a.tier - Math.max(want, Math.min(a.tier, def.maxTier)));
      const okA = a.tier >= want ? 0 : 1, okB = b.tier >= want ? 0 : 1;
      if (okA !== okB) return okA - okB;
      if (want > 1) return a.clues.length - b.clues.length || da;
      // fases fáceis: um número médio de pistas
      return Math.abs(a.clues.length - a.n - 1) - Math.abs(b.clues.length - b.n - 1);
    });
    const L = candidates[0];
    L.id = id;
    L.index = i;
    levels.push(L);
    console.log(`#${String(id).padStart(2)} ${ch.id.padEnd(6)} ${L.n}x${L.n} tier ${L.tier} pistas ${String(L.clues.length).padStart(2)}  ${L.title}`);
  });
}

const out =
  '/* Gerado automaticamente por tools/build-levels.js — não edite à mão. */\n' +
  '(function (root) {\n  const CF = (root.CF = root.CF || {});\n  CF.LEVELS = ' +
  JSON.stringify(levels) +
  ';\n})(typeof window !== "undefined" ? window : globalThis);\n';
fs.writeFileSync(path.join(ROOT, 'js/levels.js'), out);
console.log('\n' + levels.length + ' fases escritas em js/levels.js');
