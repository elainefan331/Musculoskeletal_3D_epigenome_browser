// locusplot 0.1.0 (https://github.com/mingjutsai/locusplot, commit c7d8717), built ES module. Vendored until the package is published; do not edit here.
import { jsxs as p, jsx as o, Fragment as lt } from "react/jsx-runtime";
import { useRef as St, useState as W, useEffect as ot, useMemo as j } from "react";
const Et = [0, 0.2, 0.4, 0.6, 0.8], It = ["#357ebd", "#46b8da", "#5cb85c", "#eea236", "#d43f3a"], Nt = "#B8B8B8", Dt = "#9632b8";
function rt([n, r], [l, c]) {
  const f = r === n ? 0 : (c - l) / (r - n), s = (h) => l + (h - n) * f;
  return s.invert = (h) => f === 0 ? n : n + (h - l) / f, s;
}
function Lt(n, r, l = 6) {
  if (!(r > n)) return [n];
  const c = (r - n) / Math.max(1, l), f = 10 ** Math.floor(Math.log10(c)), s = [1, 2, 5, 10].map((x) => x * f).find((x) => x >= c), h = [];
  for (let x = Math.ceil(n / s) * s; x <= r + s * 1e-9; x += s) h.push(Number(x.toPrecision(12)));
  return h;
}
function qt(n, r, l = Et, c = It) {
  if (r) return Dt;
  if (n == null || Number.isNaN(n)) return Nt;
  let f = 0;
  for (; f + 1 < l.length && n >= l[f + 1]; ) f += 1;
  return c[f];
}
function Jt(n, r) {
  const l = r >= 2e6 ? 1 : r >= 2e5 ? 2 : r >= 2e4 ? 3 : 4;
  return (n / 1e6).toFixed(l);
}
function Qt(n, r = () => 0, l = 0) {
  const c = [], f = [];
  for (const s of [...n].sort((h, x) => h.start - x.start)) {
    const h = Math.min(s.start, (s.start + s.end) / 2 - r(s) / 2), x = Math.max(s.end, (s.start + s.end) / 2 + r(s) / 2);
    let $ = c.findIndex((v) => h > v + l);
    $ === -1 ? ($ = c.length, c.push(x)) : c[$] = x, f.push({ ...s, row: $ });
  }
  return { genes: f, rows: c.length };
}
function Vt([n, r], [l, c], f = 1e3) {
  let s = Math.max(f, Math.min(r - n, c - l)), h = Math.max(l, Math.min(n, c - s));
  return [Math.round(h), Math.round(h + s)];
}
function B([n, r], l, c = (n + r) / 2) {
  return [c - (c - n) * l, c + (r - c) * l];
}
const d = { left: 56, right: 18 }, At = "12px Arial, Helvetica, sans-serif", T = "#444", Ot = "#d2d2d2", Y = 7, Rt = 24, Ht = 6.6, zt = (n, r, l) => `M${n},${r - l}L${n + l},${r}L${n},${r + l}L${n - l},${r}Z`, te = (n) => /* @__PURE__ */ p(lt, { children: [
  /* @__PURE__ */ o("strong", { children: n.label || n.id }),
  n.label && n.id && n.id !== n.label ? /* @__PURE__ */ p("span", { children: [
    " (",
    n.id,
    ")"
  ] }) : null,
  /* @__PURE__ */ o("br", {}),
  "-log10 P: ",
  n.logP === null || n.logP === void 0 ? "NA" : Number(n.logP).toPrecision(4),
  /* @__PURE__ */ o("br", {}),
  "r² to reference: ",
  n.r2 === null || n.r2 === void 0 ? "NA" : Number(n.r2).toFixed(3),
  n.pip !== null && n.pip !== void 0 ? /* @__PURE__ */ p(lt, { children: [
    /* @__PURE__ */ o("br", {}),
    "PIP: ",
    Number(n.pip).toPrecision(3)
  ] }) : null
] });
function oe({
  chrom: n,
  start: r,
  end: l,
  variants: c,
  genes: f = [],
  region: s,
  onRegionChange: h,
  onVariantClick: x,
  significance: $ = -Math.log10(5e-8),
  build: v,
  ldBreaks: q = Et,
  ldColors: it = It,
  associationHeight: w = 280,
  pipHeight: R = 110,
  showPip: Ct,
  pointRadius: z = 3.2,
  renderTooltip: Ft = te,
  className: _t,
  style: Wt
}) {
  const C = St(null), [S, Tt] = W(900), [vt, ct] = W([r, l]), F = s || vt, [L, J] = W(null), [st, Ut] = W(null), [at, dt] = W(0), A = St(null);
  ot(() => {
    s || ct([r, l]);
  }, [r, l]), ot(() => {
    if (!C.current || typeof ResizeObserver > "u") return;
    const t = new ResizeObserver((e) => Tt(Math.max(320, Math.round(e[0].contentRect.width))));
    return t.observe(C.current), () => t.disconnect();
  }, []);
  const E = (t) => {
    const e = Vt(t, [r, l]);
    s || ct(e), h && h(e);
  }, [y, g] = F, O = g - y, u = j(() => rt([y, g], [d.left, S - d.right]), [y, g, S]), k = S - d.left - d.right, U = Ct ?? c.some((t) => t.pip !== null && t.pip !== void 0), Q = O * 0.6, V = j(() => {
    const t = (e) => e.ref ? 3 : e.r2 === null || e.r2 === void 0 ? 0 : 1 + e.r2;
    return c.filter((e) => e.pos >= y - Q && e.pos <= g + Q).sort((e, i) => t(e) - t(i));
  }, [c, y, g, Q]), H = V.filter((t) => t.pos >= y && t.pos <= g), ft = Math.max($ ? $ + 1 : 1, ...H.map((t) => t.logP || 0)) * 1.08, a = { assoc: 12, pip: 12 + w + 34 }, I = rt([0, ft], [a.assoc + w, a.assoc]), Z = rt([0, 1], [a.pip + R, a.pip + 6]), X = (U ? a.pip + R : a.assoc + w + 34) + 22, pt = j(() => {
    const t = O / k, e = f.filter((i) => i.end >= y && i.start <= g);
    return Qt(e, (i) => (i.name.length * Ht + 14) * t, 6 * t);
  }, [f, y, g, O, k]), ht = X + Math.max(1, pt.rows) * Rt + 8, ut = (t) => qt(t.r2, t.ref, q, it), G = (t) => t.id || `${t.pos}`, _ = (t) => {
    const e = C.current.getBoundingClientRect();
    return [t.clientX - e.left, t.clientY - e.top];
  }, xt = (t, e) => {
    let i = null, M = Y * Y;
    const b = [[a.assoc, a.assoc + w, (m) => I(m.logP || 0), () => !0]];
    U && b.push([a.pip, a.pip + R, (m) => Z(m.pip), (m) => m.pip !== null && m.pip !== void 0]);
    for (const [m, P, K, nt] of b)
      if (!(e < m - Y || e > P + Y))
        for (const D of H) {
          if (!nt(D)) continue;
          const wt = u(D.pos) - t, $t = K(D) - e, kt = wt * wt + $t * $t;
          kt <= M && (M = kt, i = { v: D, x: u(D.pos), y: K(D) });
        }
    return i;
  }, Zt = (t) => {
    if (t.button !== 0) return;
    const [e] = _(t);
    A.current = { px: e, moved: !1 }, t.currentTarget.setPointerCapture?.(t.pointerId);
  }, Xt = (t) => {
    const [e, i] = _(t);
    if (A.current) {
      const M = e - A.current.px;
      Math.abs(M) > 3 && (A.current.moved = !0);
      const b = (y - r) / O * k, m = (l - g) / O * k;
      dt(Math.max(-m, Math.min(b, M))), J(null);
    } else J(xt(e, i));
  }, Gt = (t) => {
    const e = A.current;
    if (A.current = null, t.currentTarget.releasePointerCapture?.(t.pointerId), !!e)
      if (e.moved) {
        const i = -at / k * O;
        dt(0), E([y + i, g + i]);
      } else {
        const [i, M] = _(t), b = xt(i, M);
        Ut(b ? G(b.v) : null), b && x && x(b.v);
      }
  }, mt = (t) => {
    if (!(t.ctrlKey || t.metaKey)) return;
    t.preventDefault();
    const [e] = _(t);
    E(B(F, t.deltaY > 0 ? 1.25 : 0.8, u.invert(e)));
  };
  ot(() => {
    const t = C.current;
    if (t)
      return t.addEventListener("wheel", mt, { passive: !1 }), () => t.removeEventListener("wheel", mt);
  });
  const Kt = (t) => E(B(F, 0.5, u.invert(_(t)[0]))), jt = Lt(y, g, Math.max(3, Math.floor(k / 110))), bt = (t, e, i) => /* @__PURE__ */ o("clipPath", { id: t, children: /* @__PURE__ */ o("rect", { x: d.left, y: e - z - 2, width: k, height: i + 2 * z + 4 }) }), N = j(() => `lp${Math.random().toString(36).slice(2, 8)}`, []), yt = (t, e, i = z) => t.ref ? /* @__PURE__ */ o("path", { d: zt(u(t.pos), e, i * 1.6), fill: ut(t), stroke: "#fff", strokeWidth: "0.6" }, G(t)) : /* @__PURE__ */ o("circle", { cx: u(t.pos), cy: e, r: i, fill: ut(t), fillOpacity: "0.9" }, G(t)), gt = (t, e) => /* @__PURE__ */ o("rect", { x: d.left, y: t, width: k, height: e, fill: "none", stroke: Ot }), Mt = (t, e, i, M, b, m = (P) => P) => /* @__PURE__ */ p("g", { fontSize: "11", fill: T, children: [
    e.map((P) => /* @__PURE__ */ p("g", { children: [
      /* @__PURE__ */ o("line", { x1: d.left - 4, x2: d.left, y1: t(P), y2: t(P), stroke: T }),
      /* @__PURE__ */ o("text", { x: d.left - 7, y: t(P) + 4, textAnchor: "end", children: m(P) })
    ] }, P)),
    /* @__PURE__ */ o("text", { transform: `translate(14,${M + b / 2}) rotate(-90)`, textAnchor: "middle", fontSize: "12", children: i })
  ] }), tt = { transform: `translate(${at}px,0)` }, Pt = [
    { label: "reference", color: Dt, ref: !0 },
    ...it.map((t, e) => ({ color: t, label: `${q[e].toFixed(1)}–${(q[e + 1] ?? 1).toFixed(1)}` })).reverse(),
    { label: "no r²", color: Nt }
  ], Bt = st && H.find((t) => G(t) === st), Yt = (t) => t && /* @__PURE__ */ p("g", { pointerEvents: "none", children: [
    /* @__PURE__ */ o("circle", { cx: u(t.pos), cy: I(t.logP || 0), r: z + 3.5, fill: "none", stroke: "#111", strokeWidth: "1.4" }),
    U && t.pip !== null && t.pip !== void 0 ? /* @__PURE__ */ o("circle", { cx: u(t.pos), cy: Z(t.pip), r: z + 3.5, fill: "none", stroke: "#111", strokeWidth: "1.4" }) : null
  ] }), et = { font: At, width: 24, height: 22, border: "1px solid #bbb", background: "#fff", borderRadius: 3, cursor: "pointer", padding: 0 };
  return /* @__PURE__ */ p("div", { ref: C, className: _t, style: { position: "relative", width: "100%", font: At, userSelect: "none", ...Wt }, children: [
    /* @__PURE__ */ p("div", { style: { position: "absolute", right: d.right + 4, top: a.assoc + 4, display: "flex", gap: 3, zIndex: 2 }, children: [
      /* @__PURE__ */ o("button", { type: "button", style: et, title: "Zoom out", "aria-label": "Zoom out", onClick: () => E(B(F, 2)), children: "−" }),
      /* @__PURE__ */ o("button", { type: "button", style: et, title: "Zoom in", "aria-label": "Zoom in", onClick: () => E(B(F, 0.5)), children: "+" }),
      /* @__PURE__ */ o("button", { type: "button", style: { ...et, width: 44 }, title: "Show the whole locus", onClick: () => E([r, l]), children: "reset" })
    ] }),
    /* @__PURE__ */ p(
      "svg",
      {
        width: S,
        height: ht,
        role: "img",
        "aria-label": `Regional association plot, chromosome ${n}, ${y.toLocaleString("en-US")} to ${g.toLocaleString("en-US")}`,
        style: { display: "block", cursor: A.current ? "grabbing" : L ? "pointer" : "grab", touchAction: "pan-y" },
        onPointerDown: Zt,
        onPointerMove: Xt,
        onPointerUp: Gt,
        onPointerLeave: () => {
          A.current || J(null);
        },
        onDoubleClick: Kt,
        children: [
          /* @__PURE__ */ p("defs", { children: [
            bt(`${N}a`, a.assoc, w),
            bt(`${N}p`, a.pip, R),
            /* @__PURE__ */ o("clipPath", { id: `${N}g`, children: /* @__PURE__ */ o("rect", { x: d.left, y: X - 14, width: k, height: ht - X + 14 }) })
          ] }),
          gt(a.assoc, w),
          Mt(I, Lt(0, ft, 6), "−log10 P", a.assoc, w),
          $ ? /* @__PURE__ */ o("line", { x1: d.left, x2: S - d.right, y1: I($), y2: I($), stroke: "#999", strokeDasharray: "5 4" }) : null,
          /* @__PURE__ */ o("g", { clipPath: `url(#${N}a)`, children: /* @__PURE__ */ o("g", { style: tt, "data-layer": "association", children: V.map((t) => yt(t, I(t.logP || 0))) }) }),
          Yt(Bt),
          /* @__PURE__ */ p("g", { fontSize: "11", fill: T, "data-layer": "legend", children: [
            /* @__PURE__ */ o("rect", { x: d.left + 8, y: a.assoc + 8, width: "92", height: Pt.length * 15 + 22, fill: "#fff", fillOpacity: "0.85", stroke: Ot }),
            /* @__PURE__ */ o("text", { x: d.left + 14, y: a.assoc + 22, fontSize: "11", children: "r² to reference" }),
            Pt.map((t, e) => /* @__PURE__ */ p("g", { transform: `translate(${d.left + 20},${a.assoc + 34 + e * 15})`, children: [
              t.ref ? /* @__PURE__ */ o("path", { d: zt(0, 0, 5), fill: t.color }) : /* @__PURE__ */ o("circle", { r: "4", fill: t.color }),
              /* @__PURE__ */ o("text", { x: "10", y: "4", children: t.label })
            ] }, t.label))
          ] }),
          /* @__PURE__ */ p("g", { fontSize: "11", fill: T, children: [
            jt.map((t) => /* @__PURE__ */ p("g", { children: [
              /* @__PURE__ */ o("line", { x1: u(t), x2: u(t), y1: a.assoc + w, y2: a.assoc + w + 4, stroke: T }),
              /* @__PURE__ */ o("text", { x: u(t), y: a.assoc + w + 16, textAnchor: "middle", children: Jt(t, O) })
            ] }, t)),
            /* @__PURE__ */ p("text", { x: d.left + k / 2, y: a.assoc + w + 30, textAnchor: "middle", fontSize: "12", children: [
              "Chromosome ",
              n,
              " (Mb",
              v ? `, ${v}` : "",
              ")"
            ] })
          ] }),
          U ? /* @__PURE__ */ p(lt, { children: [
            gt(a.pip, R),
            Mt(Z, [0, 0.5, 1], "PIP", a.pip, R, (t) => t.toFixed(1)),
            /* @__PURE__ */ o("g", { clipPath: `url(#${N}p)`, children: /* @__PURE__ */ o("g", { style: tt, "data-layer": "pip", children: V.filter((t) => t.pip !== null && t.pip !== void 0).map((t) => yt(t, Z(t.pip))) }) })
          ] }) : null,
          /* @__PURE__ */ o("g", { clipPath: `url(#${N}g)`, children: /* @__PURE__ */ o("g", { style: tt, "data-layer": "genes", children: pt.genes.map((t) => {
            const e = X + t.row * Rt, i = Math.max(u(t.start), d.left - 2e3), M = Math.min(u(t.end), S + 2e3), b = t.strand === "-" ? "← " : "", m = t.strand === "+" ? " →" : "";
            return /* @__PURE__ */ p("g", { children: [
              /* @__PURE__ */ o("line", { x1: i, x2: M, y1: e, y2: e, stroke: "#00178c", strokeWidth: "1.5" }),
              (t.exons || [[t.start, t.end]]).map(([P, K], nt) => /* @__PURE__ */ o("rect", { x: u(P), y: e - 4, width: Math.max(1, u(K) - u(P)), height: "8", fill: "#00178c", fillOpacity: t.exons ? 1 : 0.25 }, nt)),
              /* @__PURE__ */ p("text", { x: (Math.max(i, d.left) + Math.min(M, S - d.right)) / 2, y: e + 16, textAnchor: "middle", fontSize: "11", fontStyle: "italic", fill: "#222", children: [
                b,
                t.name,
                m
              ] })
            ] }, `${t.name}:${t.start}`);
          }) }) }),
          L ? /* @__PURE__ */ o("circle", { cx: L.x, cy: L.y, r: z + 2.5, fill: "none", stroke: "#111", pointerEvents: "none" }) : null
        ]
      }
    ),
    L ? /* @__PURE__ */ o(
      "div",
      {
        role: "tooltip",
        style: {
          position: "absolute",
          left: Math.min(L.x + 12, S - 190),
          top: L.y + 12,
          zIndex: 3,
          pointerEvents: "none",
          background: "#fff",
          border: "1px solid #999",
          borderRadius: 4,
          padding: "5px 8px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
          fontSize: 12,
          lineHeight: 1.35,
          maxWidth: 240,
          userSelect: "text"
        },
        children: Ft(L.v)
      }
    ) : null
  ] });
}
export {
  Et as DEFAULT_LD_BREAKS,
  It as DEFAULT_LD_COLORS,
  oe as LocusPlot,
  Nt as NO_LD_COLOR,
  Dt as REF_COLOR,
  Vt as clampRegion,
  oe as default,
  Jt as formatMb,
  qt as ldColor,
  rt as linear,
  Qt as packGenes,
  Lt as ticks,
  B as zoomRegion
};
