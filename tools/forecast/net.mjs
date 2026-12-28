/** A very small neural network with one hidden layer. No library: it must run on any phone. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** kind: "choice" (one of several), "chance" (yes or no) or "level" (a multiple of the usual). */
export function newNet(kind, inputs, outputs = 1, hidden = 12, seed = 1) {
  const r = rng(seed), size = hidden * (inputs + 1) + outputs * (hidden + 1), w = new Float64Array(size);
  for (let j = 0; j < hidden; j++) for (let i = 0; i < inputs; i++) w[j * (inputs + 1) + i] = gauss(r) * 0.3;
  return { kind, inputs, outputs, hidden, w, m: new Float64Array(size), v: new Float64Array(size), step: 0 };
}
/** The same weights with a fresh memory of past steps: how a person's own network starts from the shared one. */
export const startFrom = (net) => ({ ...net, w: Float64Array.from(net.w), m: new Float64Array(net.w.length), v: new Float64Array(net.w.length), step: 0 });

export function predict(net, x, h = new Float64Array(net.hidden)) {
  const { inputs, outputs, hidden, w } = net, base = hidden * (inputs + 1), out = new Float64Array(outputs);
  for (let j = 0; j < hidden; j++) { const o = j * (inputs + 1); let a = w[o + inputs]; for (let i = 0; i < inputs; i++) if (x[i] !== 0) a += w[o + i] * x[i]; h[j] = Math.tanh(a); }
  for (let k = 0; k < outputs; k++) { const o = base + k * (hidden + 1); let a = w[o + hidden]; for (let j = 0; j < hidden; j++) a += w[o + j] * h[j]; out[k] = a; }
  if (net.kind === "choice") { const top = Math.max(...out); let t = 0; for (let k = 0; k < outputs; k++) { out[k] = Math.exp(out[k] - top); t += out[k]; } for (let k = 0; k < outputs; k++) out[k] /= t; }
  else if (net.kind === "chance") out[0] = clamp(1 / (1 + Math.exp(-out[0])), 0.002, 0.998);
  else out[0] = Math.exp(clamp(out[0], -3, 3));
  return out;
}
/** Adam on the log loss of each kind; the gradient at the output is always "said minus true". */
export function train(net, rows, { epochs = 3, rate = 0.003, decay = 0.02, seed = 1 } = {}) {
  const { inputs, outputs, hidden, w, m, v } = net, base = hidden * (inputs + 1), r = rng(seed + net.step), g = new Float64Array(w.length), h = new Float64Array(hidden), batch = 16;
  const order = rows.map((_, i) => i);
  for (let e = 0; e < epochs; e++) {
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    for (let s = 0; s < order.length; s += batch) {
      g.fill(0); const n = Math.min(batch, order.length - s);
      for (let q = 0; q < n; q++) {
        const { x, y } = rows[order[s + q]], out = predict(net, x, h);
        for (let k = 0; k < outputs; k++) {
          const d = clamp(net.kind === "choice" ? out[k] - (k === y ? 1 : 0) : out[0] - y, -3, 3) / n, o = base + k * (hidden + 1);
          g[o + hidden] += d;
          for (let j = 0; j < hidden; j++) { const dj = d * w[o + j] * (1 - h[j] * h[j]), p = j * (inputs + 1); g[o + j] += d * h[j]; g[p + inputs] += dj; for (let i = 0; i < inputs; i++) if (x[i] !== 0) g[p + i] += dj * x[i]; }
        }
      }
      net.step++; const c1 = 1 - 0.9 ** net.step, c2 = 1 - 0.999 ** net.step;
      for (let i = 0; i < w.length; i++) { m[i] = 0.9 * m[i] + 0.1 * g[i]; v[i] = 0.999 * v[i] + 0.001 * g[i] * g[i]; w[i] -= rate * (m[i] / c1 / (Math.sqrt(v[i] / c2) + 1e-8) + decay * w[i]); }
    }
  }
  return net;
}
