// seed.js: the shared rules every page of the seed set stands on. pure functions, no page state.
// loads in a page (window.SEED) and under node (require). checked by zgen/check_seed.js.
// codec everywhere: a stand 0 home, 1 low, 2 high; arithmetic round the ring of three (2 is -1).
// on screen the house order is 2 0 1 (high, home, low), high on top. colours by digit: 0 green,
// 1 yellow, 2 peach. a drawn coordinate puts high at +1, low at -1 (signed).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SEED = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const M = v => ((v % 3) + 3) % 3;
  const ORD = [2, 0, 1];
  const NAME = ['home', 'low', 'high'];
  const toSigned = v => (v === 0 ? 0 : v === 1 ? -1 : 1);
  const fromSigned = s => (s === 0 ? 0 : s < 0 ? 1 : 2);
  const neg = v => M(-v);
  const str = a => a.join('');

  // ---- the wire: a stand on two rails (or three), each codec named
  const CODECS = {
    dual:   { name: 'dual rail',   stand: ['00', '01', '10'], silence: null, never: ['11'] },
    maxi:   { name: "maxi's rails", stand: ['11', '01', '10'], silence: '00', never: [] },
    oneHot: { name: '1-of-3',      stand: ['100', '010', '001'], silence: '000', never: ['110', '101', '011', '111'] },
    split:  { name: 'the split',   stand: ['00', '01', '10'], hub: '11', never: [] },
  };
  // what a two-bit pattern means once its shape is declared
  function readPair(bits, shape) {
    const v = { '00': 0, '01': 1, '10': 2, '11': 3 }[bits];
    switch (shape) {
      case 'stand-dual':  return v === 3 ? 'never' : NAME[v];
      case 'stand-maxi':  return ['silence', 'low', 'high', 'home'][v];
      case 'stand-split': return v === 3 ? 'the hub' : NAME[v];
      case 'step':        return ['hold', 'paid (home to low or back)', 'paid (home to high or back)', 'the flip (free)'][v];
      case 'count':       return v === 3 ? '3 = 10 in threes: the carry' : String(v);
      case 'gesture':     return ['both keys up', 'right key down', 'left key down', 'both keys down'][v];
      default: throw new Error('undeclared shape: ' + shape);
    }
  }
  // the step between two dual-rail stands, read as the xor of their rails
  const dualXor = (x, y) => {
    const a = CODECS.dual.stand[x], b = CODECS.dual.stand[y];
    return String(+(a[0] !== b[0])) + String(+(a[1] !== b[1]));
  };

  // ---- the nine (its.md # nine): x -> a.x + b
  const NINE_NAMES = {
    '1,0': 'pass', '1,1': 'turnOn', '1,2': 'turnBack',
    '2,0': 'swapLowHigh', '2,1': 'swapHomeLow', '2,2': 'swapHomeHigh',
    '0,0': 'allHome', '0,1': 'allLow', '0,2': 'allHigh',
  };
  const nineMap = (a, b) => [0, 1, 2].map(x => M(a * x + b));     // [f(home), f(low), f(high)]
  const nineName = (a, b) => NINE_NAMES[a + ',' + b];
  const gate = (x, y) => M(-(x + y));                              // two the same write that one, two different the third

  // ---- letters: a line (done doing could) is a table low->done, home->doing, high->could
  const LINES = [];
  for (let d0 = 0; d0 < 3; d0++) for (let d1 = 0; d1 < 3; d1++) for (let d2 = 0; d2 < 3; d2++) LINES.push([d0, d1, d2]);
  const lineTable = l => [l[1], l[0], l[2]];                         // [f(home), f(low), f(high)]
  const jet = l => [l[1], M(l[2] - l[0]), M(-(l[0] + l[1] + l[2]))]; // b where, a going, c minus the bend
  const fromJet = j => [M(j[0] + j[1] + j[2]), j[0], M(j[0] - j[1] + j[2])];
  const polyApply = (j, x) => M(j[0] + j[1] * x + j[2] * x * x);
  const bend = l => M(l[0] + l[2] - 2 * l[1]);
  const kind = l => { const [, a, c] = jet(l); return c !== 0 ? 'merge' : a !== 0 ? 'verb' : 'noun'; };
  const mirrorLine = l => [l[2], l[1], l[0]];
  const flipLine = l => l.map(neg);
  const relocate = (l, k) => l.map(v => M(v + k));
  const offHome = s => s.filter(v => v !== 0).length;

  // ---- price: a step pays 1 when exactly one of its ends is home
  const stepPrice = (x, y) => ((x === 0) !== (y === 0) ? 1 : 0);
  const walkPrice = st => st.slice(1).reduce((p, v, i) => p + stepPrice(st[i], v), 0);
  const arrivals = st => st.slice(1).map((v, i) => M(v - st[i]));   // the steps (one fewer than the stands)
  const bends = st => st.slice(2).map((v, i) => M(st[i] + v - 2 * st[i + 1]));
  const foldSteps = (steps, level) => steps.reduce((acc, s) => (acc.push(M(acc[acc.length - 1] + s)), acc), [level]);

  // ---- the eight objects: tests a string passes at any width
  const TESTS = {
    hum: st => st.every(v => v === 0),
    kernel: st => st.every(v => v === st[0]),
    corners: st => st.every(v => v !== 0),
    free: st => walkPrice(st) === 0,
    trip: st => str(st) === str(st.slice().reverse()),
    flipKept: st => str(st) === str(st.slice().reverse().map(neg)),
    steady: st => { const a = arrivals(st); return a.every(v => v === a[0]); },
    movements: st => new Set(st).size === st.length,
  };

  // ---- the 24: a line told by both ends. a four is (view, tense, where, going)
  const TW = [1, 0, 2], TR = [2, 0, 1];                             // tense: 0 doing, 1 done, 2 could
  function fours(s) {                                                // s: the three stands of a line
    const w = [], r = [];
    for (let k = 0; k < 3; k++) {
      w.push([0, TW[k], s[k], k === 0 ? 0 : M(s[k] - s[k - 1])]);
      r.push([2, TR[k], s[k], k === 2 ? 0 : M(s[k] - s[k + 1])]);
    }
    return { writer: w, reader: r };
  }
  const tell24 = s => { const f = fours(s); return [0, 1, 2].map(k => str(f.writer[k]) + str(f.reader[k])).join(''); };

  // ---- roads: [df, dn, cn, cf], told from the seat (home); the level L adds L to every stand, the seat kept home
  const ROADS = [];
  for (let i = 0; i < 81; i++) ROADS.push([0, 1, 2, 3].map(k => Math.floor(i / 3 ** (3 - k)) % 3));
  const roadCode = p => str(p);
  const roadOf = code => code.split('').map(Number);
  const stands5 = (p, L = 0) => [M(p[0] + L), M(p[1] + L), L, M(p[2] + L), M(p[3] + L)];
  const doneLine = (p, L = 0) => stands5(p, L).slice(0, 3);
  const couldLine = (p, L = 0) => stands5(p, L).slice(2);
  function tell45(p, L = 0) {                                         // two 24s joined at the seat: 201L0
    return tell24(doneLine(p, L)) + '|' + tell24(couldLine(p, L));
  }
  function tell72(p) {                                                // mine, yours, the middle: 6 fours each
    const d = fours(doneLine(p)), c = fours(couldLine(p));
    const mine = [...d.writer, ...c.writer], yours = [...d.reader, ...c.reader];
    const middle = mine.map((f, i) => f.map((v, j) => M(-(v + yours[i][j]))));
    return { mine, yours, middle };
  }

  // ---- the eight: the road's signed symmetries
  const negR = p => p.map(neg);
  const mirror = p => [p[3], p[2], p[1], p[0]];
  const doneFlip = p => [neg(p[0]), neg(p[1]), p[2], p[3]];
  const quarter = p => doneFlip(mirror(p));
  const EIGHT = {
    pass: p => p.slice(), quarter, flip: negR, quarterBack: p => negR(quarter(p)),
    mirror, shadow: p => negR(mirror(p)), couldHalf: p => negR(doneFlip(p)), doneHalf: doneFlip,
  };

  // ---- the ring of five, and the star's area
  const ringTurn = p => [M(p[1] - p[2]), M(-p[2]), M(p[3] - p[2]), M(p[0] - p[2])];
  function shoelace(p, q, order) {
    const x = stands5(p).map(toSigned), y = stands5(q).map(toSigned);
    let s = 0;
    for (let k = 0; k < 5; k++) { const i = order[k], j = order[(k + 1) % 5]; s += x[i] * y[j] - x[j] * y[i]; }
    return M(s);
  }
  const starArea = (p, q) => shoelace(p, q, [0, 2, 4, 1, 3]);
  const pentagonArea = (p, q) => shoelace(p, q, [0, 1, 2, 3, 4]);
  const addR = (p, q) => p.map((v, i) => M(v + q[i]));
  const scaleR = (k, p) => p.map(v => M(k * v));

  // ---- composing two roads round the ring of five: a road closed is a necklace read from the seat,
  //      [seat, cn, cf, df, dn]; one road summed through another (every lag at once, the medium's sum) is a
  //      cyclic convolution, read back from the seat with the level dropped. one is 2222; the 81 a field.
  const neckOf = p => [0, p[2], p[3], p[0], p[1]];
  const fromNeck = n => [M(n[3] - n[0]), M(n[4] - n[0]), M(n[1] - n[0]), M(n[2] - n[0])];
  function summedThrough(p, q) {
    const a = neckOf(p), b = neckOf(q), out = [0, 0, 0, 0, 0];
    for (let k = 0; k < 5; k++) for (let j = 0; j < 5; j++) out[k] += a[j] * b[(k - j + 5) % 5];
    return fromNeck(out.map(M));
  }
  const turnOnRoad = p => p.map(v => M(v + 1));                       // turn on: every stand one on, the seat kept (geometry.html's t; on keys.html t is the tick)

  // ---- the field of nine: a cell going + where.i, i^2 = -1; a road is two numbers, near and far
  const gf9mul = ([a, b], [c, d]) => [M(a * c - b * d), M(a * d + b * c)];
  const nearFar = p => ({ near: [p[1], p[2]], far: [p[0], p[3]] });   // near = dn + i.cn, far = df + i.cf

  // ---- the walker: write next the oldest minus each of the others; width 6 laps 728
  const walkerStep = w => { let n = w[0]; for (let k = 1; k < w.length; k++) n -= w[k]; return [...w.slice(1), M(n)]; };
  function walkerLap(seed) {
    let w = seed.slice(), n = 0;
    do { w = walkerStep(w); n++; } while (str(w) !== str(seed) && n < 1e6);
    return n;
  }
  // the check: fold a trit string into six trits through t^6 + t^5 + t^4 + t^3 + t^2 + t - 1
  function checkFold(digits) {
    let r = [0, 0, 0, 0, 0, 0];
    for (const u of digits) {
      const c = r[5];
      r = [M(u + c), M(r[0] - c), M(r[1] - c), M(r[2] - c), M(r[3] - c), M(r[4] - c)];
    }
    return r;
  }

  return {
    M, ORD, NAME, toSigned, fromSigned, neg, str,
    CODECS, readPair, dualXor,
    NINE_NAMES, nineMap, nineName, gate,
    LINES, lineTable, jet, fromJet, polyApply, bend, kind, mirrorLine, flipLine, relocate, offHome,
    stepPrice, walkPrice, arrivals, bends, foldSteps, TESTS,
    TW, TR, fours, tell24,
    ROADS, roadCode, roadOf, stands5, doneLine, couldLine, tell45, tell72,
    EIGHT, mirror, quarter, doneFlip, ringTurn, starArea, pentagonArea, addR, scaleR,
    neckOf, fromNeck, summedThrough, turnOnRoad,
    gf9mul, nearFar,
    walkerStep, walkerLap, checkFold,
  };
});
