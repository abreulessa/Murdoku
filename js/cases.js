/*
 * Caso Fechado — montagem de um caso jogável (puzzle + personagens + cômodos)
 */
(function (root) {
  'use strict';
  const CF = (root.CF = root.CF || {});

  /** Gera um caso a partir de um capítulo e uma definição de fase. */
  CF.makeCase = function (chapter, def, seed) {
    const E = CF.Engine;
    const cfg = Object.assign({}, def, { theme: chapter.theme });
    const P = E.generate(cfg, seed);
    if (!P) return null;
    const R = E.rng(seed ^ 0x5bd1e995);
    const cast = E.shuffle(chapter.cast.slice(), R).slice(0, P.N - 1);
    const roomCount = Math.max(...P.rooms.flat()) + 1;
    const roomNames = E.shuffle(chapter.rooms.slice(), R).slice(0, roomCount);
    const people = cast.map((c) => Object.assign({}, c));
    people.push(Object.assign({ role: 'a vítima', victim: true }, def.victim));
    return {
      chapter: chapter.id,
      title: def.title,
      intro: def.intro,
      tip: def.tip,
      newTypes: def.newTypes || [],
      n: P.n,
      rooms: P.rooms,
      objs: P.objs,
      roomNames,
      people,
      sol: P.sol,
      clues: P.clues,
      victim: P.victim,
      murderer: P.murderer,
      tier: P.tier,
      seed,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
