'use strict';
// Instant answers worked out on this computer: arithmetic ("12*(3+4)", "15% of 80",
// "sqrt(2)") and unit conversions ("10 km to miles", "72 f in c"). No eval: a small
// recursive-descent parser that only knows numbers, operators and a few functions.

const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  ln: Math.log, log: Math.log10, exp: Math.exp,
  sin: Math.sin, cos: Math.cos, tan: Math.tan
};
const CONSTS = { pi: Math.PI, e: Math.E };

function calculate(input) {
  const src = input.toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^')
    .replace(/(\d),(?=\d{3}(\D|$))/g, '$1');
  const tokens = src.match(/\d+(?:\.\d+)?|\.\d+|[a-z]+|[-+*/^()%]/g) || [];
  // Every character must have been understood.
  if (tokens.join('') !== src.replace(/\s+/g, '')) return null;
  let i = 0;
  let operations = 0;
  const fail = () => { throw new Error('syntax'); };
  const sum = () => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++];
      // "100 - 10%" takes ten percent off, like a pocket calculator.
      const ofLeft = tokens[i + 1] === '%' && [undefined, '+', '-', ')'].includes(tokens[i + 2]);
      const r = ofLeft ? v * product() : product();
      v = op === '+' ? v + r : v - r;
      operations++;
    }
    return v;
  };
  const product = () => {
    let v = unary();
    for (;;) {
      if (tokens[i] === '*' || tokens[i] === '/') { const op = tokens[i++]; const r = unary(); v = op === '*' ? v * r : v / r; operations++; }
      else if (tokens[i] === '%' && tokens[i + 1] === 'of') { i += 2; v = (v / 100) * unary(); operations++; }
      else return v;
    }
  };
  const unary = () => {
    if (tokens[i] === '-') { i++; return -unary(); }
    if (tokens[i] === '+') { i++; return unary(); }
    return power();
  };
  const power = () => {
    let v = atom();
    if (tokens[i] === '%' && tokens[i + 1] !== 'of') { i++; v /= 100; operations++; }
    if (tokens[i] === '^') { i++; operations++; return Math.pow(v, unary()); }
    return v;
  };
  const atom = () => {
    const t = tokens[i++];
    if (t === undefined) fail();
    if (/^[\d.]/.test(t)) return Number(t);
    if (t === '(') { const v = sum(); if (tokens[i++] !== ')') fail(); return v; }
    if (Object.hasOwn(CONSTS, t)) return CONSTS[t];
    if (Object.hasOwn(FUNCS, t)) { if (tokens[i++] !== '(') fail(); const v = sum(); if (tokens[i++] !== ')') fail(); operations++; return FUNCS[t](v); }
    return fail();
  };
  try {
    const v = sum();
    if (i !== tokens.length || !operations || !Number.isFinite(v)) return null;
    return v;
  } catch { return null; }
}

// unit -> [kind, size in the kind's base unit, display name]
const UNITS = {};
const unit = (kind, size, label, ...names) => { for (const n of [label, ...names]) UNITS[n] = { kind, size, label }; };
unit('length', 0.001, 'mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres');
unit('length', 0.01, 'cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres');
unit('length', 1, 'm', 'meter', 'meters', 'metre', 'metres');
unit('length', 1000, 'km', 'kilometer', 'kilometers', 'kilometre', 'kilometres');
unit('length', 0.0254, 'in', 'inch', 'inches');
unit('length', 0.3048, 'ft', 'foot', 'feet');
unit('length', 0.9144, 'yd', 'yard', 'yards');
unit('length', 1609.344, 'mi', 'mile', 'miles');
unit('mass', 0.001, 'g', 'gram', 'grams');
unit('mass', 1, 'kg', 'kilogram', 'kilograms', 'kilo', 'kilos');
unit('mass', 0.028349523125, 'oz', 'ounce', 'ounces');
unit('mass', 0.45359237, 'lb', 'lbs', 'pound', 'pounds');
unit('mass', 6.35029318, 'st', 'stone', 'stones');
unit('volume', 0.001, 'ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres');
unit('volume', 1, 'l', 'liter', 'liters', 'litre', 'litres');
unit('volume', 3.785411784, 'gal', 'gallon', 'gallons');
unit('volume', 0.2365882365, 'cups', 'cup');
unit('volume', 0.01478676478125, 'tbsp', 'tablespoon', 'tablespoons');
unit('volume', 0.00492892159375, 'tsp', 'teaspoon', 'teaspoons');
unit('speed', 1 / 3.6, 'km/h', 'kmh', 'kph');
unit('speed', 0.44704, 'mph');
unit('speed', 1, 'm/s');
unit('data', 1, 'bytes', 'byte');
unit('data', 1e3, 'kb', 'kilobyte', 'kilobytes');
unit('data', 1e6, 'mb', 'megabyte', 'megabytes');
unit('data', 1e9, 'gb', 'gigabyte', 'gigabytes');
unit('data', 1e12, 'tb', 'terabyte', 'terabytes');
unit('time', 1, 'seconds', 'second', 'sec', 's');
unit('time', 60, 'minutes', 'minute', 'min', 'mins');
unit('time', 3600, 'hours', 'hour', 'hr', 'hrs');
unit('time', 86400, 'days', 'day');
unit('time', 604800, 'weeks', 'week');
const TEMPS = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };

function convert(input) {
  const m = /^(?:convert\s+)?(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)\s*(?:°\s*|degrees?\s+)?([a-z/]+)\s+(?:to|in|into|as)\s+(?:°\s*|degrees?\s+)?([a-z/]+)$/.exec(input.toLowerCase().trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  const [from, to] = [m[2], m[3]];
  if (Object.hasOwn(TEMPS, from) && Object.hasOwn(TEMPS, to)) {
    const [f, t] = [TEMPS[from], TEMPS[to]];
    const c = f === 'c' ? n : f === 'f' ? ((n - 32) * 5) / 9 : n - 273.15;
    const v = t === 'c' ? c : t === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
    const name = { c: '°C', f: '°F', k: ' K' };
    return { question: `${format(n)}${name[f]}`, answer: `${format(v, 2)}${name[t]}` };
  }
  if (!Object.hasOwn(UNITS, from) || !Object.hasOwn(UNITS, to)) return null;
  const [a, b] = [UNITS[from], UNITS[to]];
  if (a.kind !== b.kind) return null;
  return { question: `${format(n)} ${a.label}`, answer: `${format((n * a.size) / b.size)} ${b.label}` };
}

/** Up to `digits` significant digits (or `fixed` decimals), thousands separated. */
function format(v, fixed = null) {
  const r = fixed == null ? Number(v.toPrecision(10)) : Number(v.toFixed(fixed));
  if (r !== 0 && (Math.abs(r) >= 1e15 || Math.abs(r) < 1e-6)) return r.toExponential(6).replace(/\.?0+e/, 'e');
  return r.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** @returns {{ kind: 'math'|'convert', question: string, answer: string } | null} */
function instantAnswer(raw) {
  const q = String(raw || '').trim().replace(/^(what is|what's|whats|calculate)\s+/i, '').replace(/[?=\s]+$/, '');
  if (!q || q.length > 100 || !/\d|pi\b/i.test(q)) return null;
  const c = convert(q);
  if (c) return { kind: 'convert', ...c };
  // Dates, phone numbers and version ranges aren't sums ("2026-12-23", "555-0100").
  if (/^\d+(-\d+)+$/.test(q) || /^\d{1,2}\/\d{1,2}(\/\d+)?$/.test(q)) return null;
  const v = calculate(q);
  return v == null ? null : { kind: 'math', question: q, answer: format(v) };
}

module.exports = { instantAnswer, calculate, convert };
