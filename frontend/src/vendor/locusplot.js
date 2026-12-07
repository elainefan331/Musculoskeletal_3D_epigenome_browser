// locusplot 0.2.0 (https://github.com/mingjutsai/locusplot, commit 9461a4c), built ES module. Vendored until the package is published; do not edit here.
import { jsxs as h, jsx as s, Fragment as E } from "react/jsx-runtime";
import { forwardRef as je, useRef as kt, useState as tt, useEffect as Tt, useMemo as H, useImperativeHandle as Xe } from "react";
const be = [0, 0.2, 0.4, 0.6, 0.8], $e = ["#357ebd", "#46b8da", "#5cb85c", "#eea236", "#d43f3a"], ke = "#B8B8B8", we = "#9632b8";
function vt([o, n], [r, l]) {
  const a = n === o ? 0 : (l - r) / (n - o), c = (d) => r + (d - o) * a;
  return c.invert = (d) => a === 0 ? o : o + (d - r) / a, c;
}
function fe(o, n, r = 6) {
  if (!(n > o)) return [o];
  const l = (n - o) / Math.max(1, r), a = 10 ** Math.floor(Math.log10(l)), c = [1, 2, 5, 10].map((f) => f * a).find((f) => f >= l), d = [];
  for (let f = Math.ceil(o / c) * c; f <= n + c * 1e-9; f += c) d.push(Number(f.toPrecision(12)));
  return d;
}
function qe(o, n, r = be, l = $e) {
  if (n) return we;
  if (o == null || Number.isNaN(o)) return ke;
  let a = 0;
  for (; a + 1 < r.length && o >= r[a + 1]; ) a += 1;
  return l[a];
}
function Ye(o, n) {
  const r = n >= 2e6 ? 1 : n >= 2e5 ? 2 : n >= 2e4 ? 3 : 4;
  return (o / 1e6).toFixed(r);
}
function Ke(o, n = () => 0, r = 0) {
  const l = [], a = [];
  for (const c of [...o].sort((d, f) => d.start - f.start)) {
    const d = Math.min(c.start, (c.start + c.end) / 2 - n(c) / 2), f = Math.max(c.end, (c.start + c.end) / 2 + n(c) / 2);
    let z = l.findIndex((C) => d > C + r);
    z === -1 ? (z = l.length, l.push(f)) : l[z] = f, a.push({ ...c, row: z });
  }
  return { genes: a, rows: l.length };
}
function Je([o, n], [r, l], a = 1e3) {
  let c = Math.max(a, Math.min(n - o, l - r)), d = Math.max(r, Math.min(o, l - c));
  return [Math.round(d), Math.round(d + c)];
}
function et([o, n], r, l = (o + n) / 2) {
  return [l - (l - o) * r, l + (n - l) * r];
}
const Qe = ["square", "triangle", "triangleDown", "hexagon", "cross", "star", "pentagon", "diamond"], it = (o, n, r, l, a = -Math.PI / 2) => {
  const c = [];
  for (let d = 0; d < l; d += 1) {
    const f = a + 2 * Math.PI * d / l;
    c.push(`${(o + r * Math.cos(f)).toFixed(2)},${(n + r * Math.sin(f)).toFixed(2)}`);
  }
  return `M${c.join("L")}Z`;
};
function ue(o, n, r, l) {
  switch (o) {
    case "square": {
      const a = l * 0.9;
      return `M${n - a},${r - a}H${n + a}V${r + a}H${n - a}Z`;
    }
    case "triangle":
      return it(n, r, l * 1.2, 3);
    case "triangleDown":
      return it(n, r, l * 1.2, 3, Math.PI / 2);
    case "diamond":
      return it(n, r, l * 1.2, 4);
    case "pentagon":
      return it(n, r, l * 1.1, 5);
    case "hexagon":
      return it(n, r, l * 1.1, 6, 0);
    case "cross": {
      const a = l * 1.1, c = l * 0.4;
      return `M${n - c},${r - a}H${n + c}V${r - c}H${n + a}V${r + c}H${n + c}V${r + a}H${n - c}V${r + c}H${n - a}V${r - c}H${n - c}Z`;
    }
    case "star": {
      const a = [];
      for (let c = 0; c < 10; c += 1) {
        const d = -Math.PI / 2 + Math.PI * c / 5, f = c % 2 ? l * 0.55 : l * 1.35;
        a.push(`${(n + f * Math.cos(d)).toFixed(2)},${(r + f * Math.sin(d)).toFixed(2)}`);
      }
      return `M${a.join("L")}Z`;
    }
    default:
      return `M${n - l},${r}a${l},${l} 0 1,0 ${2 * l},0a${l},${l} 0 1,0 ${-2 * l},0Z`;
  }
}
function tn(o, n = Qe) {
  const r = /* @__PURE__ */ new Map();
  return o.forEach((l, a) => r.set(l, n[a % n.length])), r;
}
function en(o, n, r, l, a = 5) {
  const c = Math.min(o, n), d = Math.max(o, n), f = Math.max(0.5, (d - c) / 2), z = Math.max(Math.min(a, l), Math.min(l, f * 0.45));
  return {
    d: `M${c.toFixed(2)},${r.toFixed(2)}A${f.toFixed(2)},${z.toFixed(2)} 0 0 1 ${d.toFixed(2)},${r.toFixed(2)}`,
    rx: f,
    ry: z,
    apex: [(c + d) / 2, r - z]
  };
}
const V = (o) => Array.isArray(o) ? (o[0] + o[1]) / 2 : o;
function nn(o, n, r = 0.6) {
  const l = o.filter((d) => d != null && !Number.isNaN(d)), a = n ? n[0] : Math.min(...l), c = n ? n[1] : Math.max(...l);
  return (d) => d == null || Number.isNaN(d) || !l.length ? r : c > a ? Math.max(0, Math.min(1, (d - a) / (c - a))) : 1;
}
function on(o, n = 0) {
  const r = [], l = [];
  for (const a of [...o].sort((c, d) => c.start - d.start || c.end - d.end)) {
    let c = r.findIndex((d) => a.start > d + n);
    c === -1 ? (c = r.length, r.push(a.end)) : r[c] = a.end, l.push({ ...a, row: c });
  }
  return { items: l, rows: r.length };
}
function rn(o) {
  const n = /* @__PURE__ */ new Map();
  for (const r of o) {
    if (r.cs === null || r.cs === void 0) continue;
    const l = n.get(r.cs);
    (!l || (r.pip ?? -1) > (l.pip ?? -1) || (r.pip ?? -1) === (l.pip ?? -1) && (r.logP ?? 0) > (l.logP ?? 0)) && n.set(r.cs, r);
  }
  return n;
}
const ln = "Arial, Helvetica, sans-serif", Lt = (o) => String(o).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function sn({ width: o, height: n, body: r, background: l = "#ffffff", title: a, fontFamily: c = ln }) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${o}" height="${n}" viewBox="0 0 ${o} ${n}" font-family="${Lt(c)}" font-size="12">`,
    a ? `<title>${Lt(a)}</title>` : "",
    l ? `<rect width="${o}" height="${n}" fill="${Lt(l)}"/>` : "",
    r,
    "</svg>"
  ].filter(Boolean).join(`
`);
}
function cn(o, n, r = 2) {
  return { width: Math.round(o * r), height: Math.round(n * r) };
}
function an(o, { background: n = "#ffffff", title: r } = {}) {
  const l = o.cloneNode(!0);
  l.querySelectorAll('[data-export="skip"]').forEach((f) => f.remove()), l.querySelectorAll("[style]").forEach((f) => f.removeAttribute("style")), l.querySelectorAll("[data-hit]").forEach((f) => f.removeAttribute("data-hit"));
  const a = Number(o.getAttribute("width")), c = Number(o.getAttribute("height")), d = new XMLSerializer().serializeToString(l).replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "");
  return sn({ width: a, height: c, body: d, background: n, title: r || o.getAttribute("aria-label") || void 0 });
}
function dn(o, n, r, l = 2) {
  return new Promise((a, c) => {
    const d = cn(n, r, l), f = URL.createObjectURL(new Blob([o], { type: "image/svg+xml;charset=utf-8" })), z = new Image();
    z.onload = () => {
      const C = document.createElement("canvas");
      C.width = d.width, C.height = d.height, C.getContext("2d").drawImage(z, 0, 0, d.width, d.height), URL.revokeObjectURL(f), C.toBlob((_) => _ ? a(_) : c(new Error("PNG encoding failed")), "image/png");
    }, z.onerror = () => {
      URL.revokeObjectURL(f), c(new Error("The SVG could not be rendered"));
    }, z.src = f;
  });
}
function pe(o, n) {
  const r = URL.createObjectURL(o), l = document.createElement("a");
  l.href = r, l.download = n, document.body.appendChild(l), l.click(), l.remove(), setTimeout(() => URL.revokeObjectURL(r), 1e3);
}
const m = { left: 56, right: 18 }, ge = "12px Arial, Helvetica, sans-serif", D = "#444", wt = "#d2d2d2", Mt = 7, hn = 6.6, fn = "#00178c", me = "#d43f3a", xe = "#e6550d", Ct = ["#1f77b4", "#d62728", "#2ca02c", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f"], ye = (o, n, r) => `M${o},${n - r}L${o + r},${n}L${o},${n + r}L${o - r},${n}Z`, S = (o) => o != null, Z = (o) => Number(o).toLocaleString("en-US"), un = (o) => /* @__PURE__ */ h(E, { children: [
  /* @__PURE__ */ s("strong", { children: o.label || o.id }),
  o.label && o.id && o.id !== o.label ? /* @__PURE__ */ h("span", { children: [
    " (",
    o.id,
    ")"
  ] }) : null,
  /* @__PURE__ */ s("br", {}),
  "-log10 P: ",
  S(o.logP) ? Number(o.logP).toPrecision(4) : "NA",
  /* @__PURE__ */ s("br", {}),
  "r² to reference: ",
  S(o.r2) ? Number(o.r2).toFixed(3) : "NA",
  S(o.pip) ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("br", {}),
    "PIP: ",
    Number(o.pip).toPrecision(3)
  ] }) : null,
  S(o.cs) ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("br", {}),
    "Credible set: ",
    String(o.cs)
  ] }) : null
] }), pn = (o, n, r) => o === "arc" ? /* @__PURE__ */ h(E, { children: [
  n.label ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("strong", { children: n.label }),
    /* @__PURE__ */ s("br", {})
  ] }) : null,
  "chr",
  r,
  ":",
  Z(Math.round(V(n.from))),
  " – ",
  Z(Math.round(V(n.to))),
  S(n.weight) ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("br", {}),
    "weight: ",
    Number(n.weight).toPrecision(3)
  ] }) : null,
  S(n.group) ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("br", {}),
    String(n.group)
  ] }) : null
] }) : o === "gene" ? /* @__PURE__ */ h(E, { children: [
  /* @__PURE__ */ s("strong", { children: n.name }),
  /* @__PURE__ */ s("br", {}),
  "chr",
  r,
  ":",
  Z(n.start),
  "–",
  Z(n.end),
  n.strand ? ` (${n.strand})` : ""
] }) : /* @__PURE__ */ h(E, { children: [
  n.label ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("strong", { children: n.label }),
    /* @__PURE__ */ s("br", {})
  ] }) : null,
  "chr",
  r,
  ":",
  Z(n.start),
  "–",
  Z(n.end),
  S(n.group) ? /* @__PURE__ */ h(E, { children: [
    /* @__PURE__ */ s("br", {}),
    String(n.group)
  ] }) : null
] }), xn = je(function({
  chrom: n,
  start: r,
  end: l,
  variants: a,
  genes: c = [],
  tracks: d = [],
  region: f,
  onRegionChange: z,
  onVariantClick: C,
  onGeneClick: St,
  significance: _ = -Math.log10(5e-8),
  build: Wt,
  ldBreaks: Pt = be,
  ldColors: Dt = $e,
  associationHeight: F = 280,
  pipHeight: K = 110,
  showPip: Me,
  pointRadius: J = 3.2,
  credibleSets: ct,
  labelLeadVariants: _t = !1,
  highlight: nt,
  highlightGenes: at,
  width: dt,
  exportButtons: Se = !1,
  fileName: Pe = "locusplot",
  renderTooltip: Ae = un,
  className: ze,
  style: Oe
}, Re) {
  const Q = kt(null), Ut = kt(null), [Ee, Ie] = tt(900), I = dt || Ee, [Ne, Gt] = tt([r, l]), B = f || Ne, [O, At] = tt(null), [Ht, Vt] = tt(null), [Zt, Bt] = tt(0), [Fe, Te] = tt({}), U = kt(null), zt = kt(/* @__PURE__ */ new Map());
  Tt(() => {
    f || Gt([r, l]);
  }, [r, l]), Tt(() => {
    if (dt || !Q.current || typeof ResizeObserver > "u") return;
    const t = new ResizeObserver((e) => Ie(Math.max(320, Math.round(e[0].contentRect.width))));
    return t.observe(Q.current), () => t.disconnect();
  }, [dt]);
  const T = (t) => {
    const e = Je(t, [r, l]);
    f || Gt(e), z && z(e);
  }, [P, A] = B, j = A - P, b = H(() => vt([P, A], [m.left, I - m.right]), [P, A, I]), v = I - m.left - m.right, ht = Me ?? a.some((t) => S(t.pip)), X = H(() => {
    const t = [];
    if (ct)
      for (const e of ct) t.includes(e.id) || t.push(e.id);
    for (const e of a) S(e.cs) && !t.includes(e.cs) && t.push(e.cs);
    return t.filter((e) => a.some((i) => i.cs === e));
  }, [a, ct]), jt = H(() => tn(X), [X]), Xt = (t) => ct?.find((e) => e.id === t)?.label ?? `Set ${t}`, qt = H(() => _t ? rn(a) : /* @__PURE__ */ new Map(), [a, _t]), ft = H(() => new Set(Array.isArray(nt) ? nt : S(nt) ? [nt] : []), [nt]), ve = (t) => ft.size > 0 && (ft.has(t.id) || ft.has(t.label)), W = j * 0.6, Ot = H(() => {
    const t = (e) => e.ref ? 9 : (S(e.cs) ? 4 : 0) + (S(e.r2) ? 1 + e.r2 : 0);
    return a.filter((e) => e.pos >= P - W && e.pos <= A + W).sort((e, i) => t(e) - t(i));
  }, [a, P, A, W]), ut = Ot.filter((t) => t.pos >= P && t.pos <= A), Yt = Math.max(_ ? _ + 1 : 1, ...ut.map((t) => t.logP || 0)) * 1.08, x = { assoc: 12, pip: 12 + F + 34 }, q = vt([0, Yt], [x.assoc + F, x.assoc]), pt = vt([0, 1], [x.pip + K, x.pip + 6]), gt = j / v;
  let mt = (ht ? x.pip + K : x.assoc + F + 34) + 6;
  const Kt = d.map((t, e) => {
    const i = t.id ?? t.title ?? `track${e}`, u = Fe[i] ?? !!t.collapsed;
    let $ = [], y = 1, w = 0;
    if (t.type === "arcs")
      $ = (t.arcs || []).filter((g) => Math.max(V(g.from), V(g.to)) >= P - W && Math.min(V(g.from), V(g.to)) <= A + W), w = t.height ?? 70;
    else {
      const g = (t.intervals || []).filter((p) => p.end >= P - W && p.start <= A + W);
      if (t.pack) {
        const p = on(g, 2 * gt);
        $ = p.items, y = Math.max(1, p.rows);
      } else $ = g.map((p) => ({ ...p, row: 0 }));
      w = t.height ?? y * (t.rowHeight ?? 12);
    }
    const M = mt + 12, k = mt + 18, R = u ? 0 : w;
    return mt = k + R + 4, { t, i: e, key: i, closed: u, items: $, rows: y, titleY: M, contentTop: k, contentH: R };
  }), Jt = c.some((t) => t.tss && t.tss.length), Qt = Jt ? 30 : 24, xt = mt + (Jt ? 24 : 16), te = H(() => {
    const t = c.filter((e) => e.end >= P && e.start <= A);
    return Ke(t, (e) => (e.name.length * hn + 14) * gt, 6 * gt);
  }, [c, P, A, gt]), ot = xt + Math.max(1, te.rows) * Qt + 8, Rt = (t) => qe(t.r2, t.ref, Pt, Dt), G = (t) => t.id || `${t.pos}`, Le = (t) => {
    if (!at) return null;
    const e = Array.isArray(at) ? at.includes(t) ? !0 : null : at[t];
    return e ? e === !0 ? { color: me } : typeof e == "string" ? { color: e } : { color: e.color || me, label: e.label } : null;
  }, yt = (t) => {
    const e = Q.current.getBoundingClientRect();
    return [t.clientX - e.left, t.clientY - e.top];
  }, ee = (t, e) => {
    let i = null, u = Mt * Mt;
    const $ = [[x.assoc, x.assoc + F, (y) => q(y.logP || 0), () => !0]];
    ht && $.push([x.pip, x.pip + K, (y) => pt(y.pip), (y) => S(y.pip)]);
    for (const [y, w, M, k] of $)
      if (!(e < y - Mt || e > w + Mt))
        for (const R of ut) {
          if (!k(R)) continue;
          const g = b(R.pos) - t, p = M(R) - e, N = g * g + p * p;
          N <= u && (u = N, i = { kind: "variant", v: R, x: b(R.pos), y: M(R) });
        }
    return i;
  }, ne = (t, e, i) => {
    const u = t.target?.closest?.("[data-hit]")?.getAttribute("data-hit"), $ = u ? zt.current.get(u) : null;
    return $ ? { ...$, x: e, y: i } : null;
  }, Ce = (t) => {
    if (t.button !== 0) return;
    const [e, i] = yt(t);
    U.current = { px: e, moved: !1, hit: ee(e, i) || ne(t, e, i) }, t.currentTarget.setPointerCapture?.(t.pointerId);
  }, We = (t) => {
    const [e, i] = yt(t);
    if (U.current) {
      const u = e - U.current.px;
      Math.abs(u) > 3 && (U.current.moved = !0);
      const $ = (P - r) / j * v, y = (l - A) / j * v;
      Bt(Math.max(-y, Math.min($, u))), At(null);
    } else {
      const u = ee(e, i) || ne(t, e, i);
      At(u && u.kind !== "toggle" ? u : u ? { ...u, silent: !0 } : null);
    }
  }, De = (t) => {
    const e = U.current;
    if (U.current = null, t.currentTarget.releasePointerCapture?.(t.pointerId), !e) return;
    if (e.moved) {
      const u = -Zt / v * j;
      Bt(0), T([P + u, A + u]);
      return;
    }
    const i = e.hit;
    if (!i) {
      Vt(null);
      return;
    }
    i.kind === "variant" ? (Vt(G(i.v)), C && C(i.v)) : i.kind === "toggle" ? Te((u) => ({ ...u, [i.key]: !(u[i.key] ?? i.closed) })) : i.kind === "gene" ? St && St(i.item) : i.track?.onClick && i.track.onClick(i.item);
  }, oe = (t) => {
    if (!(t.ctrlKey || t.metaKey)) return;
    t.preventDefault();
    const [e] = yt(t);
    T(et(B, t.deltaY > 0 ? 1.25 : 0.8, b.invert(e)));
  };
  Tt(() => {
    const t = Q.current;
    if (t)
      return t.addEventListener("wheel", oe, { passive: !1 }), () => t.removeEventListener("wheel", oe);
  });
  const _e = (t) => T(et(B, 0.5, b.invert(yt(t)[0]))), Ue = (t) => {
    if (t.target !== Q.current) return;
    const e = j * 0.2;
    if (t.key === "ArrowLeft") T([P - e, A - e]);
    else if (t.key === "ArrowRight") T([P + e, A + e]);
    else if (t.key === "+" || t.key === "=") T(et(B, 0.5));
    else if (t.key === "-" || t.key === "_") T(et(B, 2));
    else if (t.key === "0") T([r, l]);
    else return;
    t.preventDefault();
  }, Et = (t) => an(Ut.current, t), re = ({ scale: t = 2, ...e } = {}) => dn(Et(e), I, ot, t), It = async (t = "svg", e = Pe, i) => {
    t === "png" ? pe(await re(i), `${e}.png`) : pe(new Blob([Et(i)], { type: "image/svg+xml;charset=utf-8" }), `${e}.svg`);
  };
  Xe(Re, () => ({ toSVG: Et, toPNG: re, download: It, getSize: () => ({ width: I, height: ot }) })), zt.current = /* @__PURE__ */ new Map();
  const bt = (t, e) => (zt.current.set(t, e), t), Ge = fe(P, A, Math.max(3, Math.floor(v / 110))), le = (t, e, i) => /* @__PURE__ */ s("clipPath", { id: t, children: /* @__PURE__ */ s("rect", { x: m.left, y: e - J - 2, width: v, height: i + 2 * J + 4 }) }), L = H(() => `lp${Math.random().toString(36).slice(2, 8)}`, []), se = (t, e, i = J) => t.ref ? /* @__PURE__ */ s("path", { d: ye(b(t.pos), e, i * 1.6), fill: Rt(t), stroke: S(t.cs) ? "#111" : "#fff", strokeWidth: S(t.cs) ? 1 : 0.6 }, G(t)) : S(t.cs) ? /* @__PURE__ */ s("path", { d: ue(jt.get(t.cs), b(t.pos), e, i * 1.35), fill: Rt(t), stroke: "#111", strokeWidth: "0.9", "data-set": String(t.cs) }, G(t)) : /* @__PURE__ */ s("circle", { cx: b(t.pos), cy: e, r: i, fill: Rt(t), fillOpacity: "0.9" }, G(t)), ie = (t, e) => /* @__PURE__ */ s("rect", { x: m.left, y: t, width: v, height: e, fill: "none", stroke: wt }), ce = (t, e, i, u, $, y = (w) => w) => /* @__PURE__ */ h("g", { fontSize: "11", fill: D, children: [
    e.map((w) => /* @__PURE__ */ h("g", { children: [
      /* @__PURE__ */ s("line", { x1: m.left - 4, x2: m.left, y1: t(w), y2: t(w), stroke: D }),
      /* @__PURE__ */ s("text", { x: m.left - 7, y: t(w) + 4, textAnchor: "end", children: y(w) })
    ] }, w)),
    /* @__PURE__ */ s("text", { transform: `translate(14,${u + $ / 2}) rotate(-90)`, textAnchor: "middle", fontSize: "12", children: i })
  ] }), Y = { transform: `translate(${Zt}px,0)` }, ae = [
    { label: "reference", color: we, ref: !0 },
    ...Dt.map((t, e) => ({ color: t, label: `${Pt[e].toFixed(1)}–${(Pt[e + 1] ?? 1).toFixed(1)}` })).reverse(),
    { label: "no r²", color: ke }
  ], rt = 8, Nt = X.slice(0, rt), He = Math.max(96, 30 + Math.max(0, ...Nt.map((t) => String(Xt(t)).length)) * 6.2), Ve = Ht && ut.find((t) => G(t) === Ht), de = (t, e = "#111", i = 3.5) => t && /* @__PURE__ */ h("g", { pointerEvents: "none", children: [
    /* @__PURE__ */ s("circle", { cx: b(t.pos), cy: q(t.logP || 0), r: J + i, fill: "none", stroke: e, strokeWidth: "1.6" }),
    ht && S(t.pip) ? /* @__PURE__ */ s("circle", { cx: b(t.pos), cy: pt(t.pip), r: J + i, fill: "none", stroke: e, strokeWidth: "1.6" }) : null
  ] }, `ring${G(t)}${e}`), he = ft.size ? ut.filter(ve) : [], lt = { font: ge, minWidth: 24, height: 22, border: "1px solid #bbb", background: "#fff", borderRadius: 3, cursor: "pointer", padding: "0 5px" }, Ze = (t) => {
    const { t: e, i, contentTop: u, contentH: $, items: y } = t, w = u + $ - 1, M = [...new Set(y.map((p) => p.group).filter(S))], k = (p) => e.colors?.[p] ?? Ct[Math.max(0, M.indexOf(p)) % Ct.length], R = nn(y.map((p) => p.weight), e.weightDomain), g = m.left + String(e.title || "").length * 6.1 + 18;
    return /* @__PURE__ */ h(E, { children: [
      M.length > 1 || e.colors && M.length ? /* @__PURE__ */ s("g", { fontSize: "10", fill: D, "data-layer": "arc-legend", children: M.map((p, N) => /* @__PURE__ */ h("g", { transform: `translate(${g + N * 118},${t.titleY})`, children: [
        /* @__PURE__ */ s("line", { x1: "0", x2: "14", y1: "-3.5", y2: "-3.5", stroke: k(p), strokeWidth: "2" }),
        /* @__PURE__ */ s("text", { x: "18", y: "0", children: String(p) })
      ] }, String(p))) }) : null,
      /* @__PURE__ */ h("g", { clipPath: `url(#${L}t${i})`, children: [
        /* @__PURE__ */ s("g", { style: Y, "data-layer": "arcs", "data-track": t.key, fill: "none", children: y.map((p, N) => {
          const $t = en(b(V(p.from)), b(V(p.to)), w, $ - 4), st = R(p.weight), Ft = p.color || (S(p.group) ? k(p.group) : e.color || Ct[0]);
          return /* @__PURE__ */ h("g", { children: [
            /* @__PURE__ */ s("path", { d: $t.d, stroke: Ft, strokeOpacity: (0.3 + 0.7 * st).toFixed(2), strokeWidth: (0.8 + 1.4 * st).toFixed(2) }),
            /* @__PURE__ */ s(
              "path",
              {
                d: $t.d,
                stroke: "#000",
                strokeOpacity: "0",
                strokeWidth: "9",
                pointerEvents: "stroke",
                "data-export": "skip",
                "data-hit": bt(`a${i}:${N}`, { kind: "arc", item: p, track: e })
              }
            )
          ] }, p.id ?? N);
        }) }),
        /* @__PURE__ */ s("line", { x1: m.left, x2: I - m.right, y1: w + 0.5, y2: w + 0.5, stroke: wt })
      ] })
    ] });
  }, Be = (t) => {
    const { t: e, i, contentTop: u, contentH: $, items: y, rows: w } = t, M = $ / w;
    return /* @__PURE__ */ s("g", { clipPath: `url(#${L}t${i})`, children: /* @__PURE__ */ s("g", { style: Y, "data-layer": "intervals", "data-track": t.key, children: y.map((k, R) => {
      const g = b(k.start), p = b(k.end), N = Math.max(1.2, p - g), $t = k.color || (S(k.group) ? e.colors?.[k.group] : null) || e.color || "#555", st = u + k.row * M + 1, Ft = e.showLabels && k.label && N > String(k.label).length * 5.6 + 4 && M >= 11;
      return /* @__PURE__ */ h("g", { children: [
        /* @__PURE__ */ s(
          "rect",
          {
            x: g,
            y: st,
            width: N,
            height: Math.max(2, M - 2),
            fill: $t,
            fillOpacity: k.opacity ?? 0.9,
            "data-hit": bt(`i${i}:${R}`, { kind: "interval", item: k, track: e })
          }
        ),
        Ft ? /* @__PURE__ */ s("text", { x: g + N / 2, y: st + M / 2 + 2.5, fontSize: "9.5", textAnchor: "middle", fill: "#fff", pointerEvents: "none", children: k.label }) : null
      ] }, k.id ?? `${k.start}:${k.end}:${R}`);
    }) }) });
  };
  return /* @__PURE__ */ h(
    "div",
    {
      ref: Q,
      className: ze,
      tabIndex: 0,
      role: "group",
      onKeyDown: Ue,
      "aria-label": `Regional association plot of chromosome ${n}. Arrow keys pan, plus and minus zoom, zero shows the whole locus.`,
      style: { position: "relative", width: dt ? I : "100%", font: ge, userSelect: "none", ...Oe },
      children: [
        /* @__PURE__ */ h("div", { style: { position: "absolute", right: m.right + 4, top: x.assoc + 4, display: "flex", gap: 3, zIndex: 2 }, children: [
          /* @__PURE__ */ s("button", { type: "button", style: lt, title: "Zoom out", "aria-label": "Zoom out", onClick: () => T(et(B, 2)), children: "−" }),
          /* @__PURE__ */ s("button", { type: "button", style: lt, title: "Zoom in", "aria-label": "Zoom in", onClick: () => T(et(B, 0.5)), children: "+" }),
          /* @__PURE__ */ s("button", { type: "button", style: lt, title: "Show the whole locus", "aria-label": "Show the whole locus", onClick: () => T([r, l]), children: "reset" }),
          Se ? /* @__PURE__ */ h(E, { children: [
            /* @__PURE__ */ s("button", { type: "button", style: lt, title: "Save the plot as an SVG file", "aria-label": "Save as SVG", onClick: () => It("svg"), children: "SVG" }),
            /* @__PURE__ */ s("button", { type: "button", style: lt, title: "Save the plot as a PNG file", "aria-label": "Save as PNG", onClick: () => It("png"), children: "PNG" })
          ] }) : null
        ] }),
        /* @__PURE__ */ h(
          "svg",
          {
            ref: Ut,
            width: I,
            height: ot,
            role: "img",
            "aria-label": `Regional association plot, chromosome ${n}, ${Z(P)} to ${Z(A)}`,
            style: { display: "block", cursor: U.current ? "grabbing" : O ? "pointer" : "grab", touchAction: "pan-y" },
            onPointerDown: Ce,
            onPointerMove: We,
            onPointerUp: De,
            onPointerLeave: () => {
              U.current || At(null);
            },
            onDoubleClick: _e,
            children: [
              /* @__PURE__ */ h("defs", { children: [
                le(`${L}a`, x.assoc, F),
                le(`${L}p`, x.pip, K),
                Kt.map((t) => /* @__PURE__ */ s("clipPath", { id: `${L}t${t.i}`, children: /* @__PURE__ */ s("rect", { x: m.left, y: t.contentTop - 1, width: v, height: t.contentH + 2 }) }, t.key)),
                /* @__PURE__ */ s("clipPath", { id: `${L}g`, children: /* @__PURE__ */ s("rect", { x: m.left, y: xt - 16, width: v, height: ot - xt + 16 }) })
              ] }),
              he.map((t) => /* @__PURE__ */ s(
                "line",
                {
                  "data-layer": "guide",
                  x1: b(t.pos),
                  x2: b(t.pos),
                  y1: x.assoc,
                  y2: ot - 4,
                  stroke: xe,
                  strokeDasharray: "3 3",
                  strokeOpacity: "0.8",
                  pointerEvents: "none",
                  style: Y
                },
                `guide${G(t)}`
              )),
              ie(x.assoc, F),
              ce(q, fe(0, Yt, 6), "−log10 P", x.assoc, F),
              _ ? /* @__PURE__ */ s("line", { x1: m.left, x2: I - m.right, y1: q(_), y2: q(_), stroke: "#999", strokeDasharray: "5 4" }) : null,
              /* @__PURE__ */ s("g", { clipPath: `url(#${L}a)`, children: /* @__PURE__ */ s("g", { style: Y, "data-layer": "association", children: Ot.map((t) => se(t, q(t.logP || 0))) }) }),
              qt.size ? /* @__PURE__ */ s("g", { clipPath: `url(#${L}a)`, children: /* @__PURE__ */ s("g", { style: Y, "data-layer": "labels", fontSize: "11", fill: "#111", pointerEvents: "none", children: [...qt.values()].filter((t) => t.pos >= P - W && t.pos <= A + W).map((t) => {
                const e = b(t.pos), i = e < I - m.right - 90;
                return /* @__PURE__ */ s(
                  "text",
                  {
                    x: e + (i ? 8 : -8),
                    y: Math.max(x.assoc + 11, q(t.logP || 0) - 6),
                    textAnchor: i ? "start" : "end",
                    stroke: "#fff",
                    strokeWidth: "3",
                    paintOrder: "stroke",
                    strokeLinejoin: "round",
                    children: t.label || t.id
                  },
                  G(t)
                );
              }) }) }) : null,
              he.map((t) => de(t, xe, 5)),
              de(Ve),
              /* @__PURE__ */ h("g", { fontSize: "11", fill: D, "data-layer": "legend", children: [
                /* @__PURE__ */ s("rect", { x: m.left + 8, y: x.assoc + 8, width: "92", height: ae.length * 15 + 22, fill: "#fff", fillOpacity: "0.85", stroke: wt }),
                /* @__PURE__ */ s("text", { x: m.left + 14, y: x.assoc + 22, fontSize: "11", children: "r² to reference" }),
                ae.map((t, e) => /* @__PURE__ */ h("g", { transform: `translate(${m.left + 20},${x.assoc + 34 + e * 15})`, children: [
                  t.ref ? /* @__PURE__ */ s("path", { d: ye(0, 0, 5), fill: t.color }) : /* @__PURE__ */ s("circle", { r: "4", fill: t.color }),
                  /* @__PURE__ */ s("text", { x: "10", y: "4", children: t.label })
                ] }, t.label))
              ] }),
              X.length ? /* @__PURE__ */ h("g", { fontSize: "11", fill: D, "data-layer": "set-legend", children: [
                /* @__PURE__ */ s("rect", { x: m.left + 108, y: x.assoc + 8, width: He, height: (Nt.length + (X.length > rt ? 1 : 0)) * 15 + 22, fill: "#fff", fillOpacity: "0.85", stroke: wt }),
                /* @__PURE__ */ s("text", { x: m.left + 114, y: x.assoc + 22, fontSize: "11", children: "Credible sets" }),
                Nt.map((t, e) => /* @__PURE__ */ h("g", { transform: `translate(${m.left + 120},${x.assoc + 34 + e * 15})`, children: [
                  /* @__PURE__ */ s("path", { d: ue(jt.get(t), 0, 0, 4.2), fill: "#ddd", stroke: "#111", strokeWidth: "0.9" }),
                  /* @__PURE__ */ s("text", { x: "10", y: "4", children: Xt(t) })
                ] }, String(t))),
                X.length > rt ? /* @__PURE__ */ h("text", { x: m.left + 114, y: x.assoc + 38 + rt * 15, children: [
                  "+",
                  X.length - rt,
                  " more"
                ] }) : null
              ] }) : null,
              /* @__PURE__ */ h("g", { fontSize: "11", fill: D, children: [
                Ge.map((t) => /* @__PURE__ */ h("g", { children: [
                  /* @__PURE__ */ s("line", { x1: b(t), x2: b(t), y1: x.assoc + F, y2: x.assoc + F + 4, stroke: D }),
                  /* @__PURE__ */ s("text", { x: b(t), y: x.assoc + F + 16, textAnchor: "middle", children: Ye(t, j) })
                ] }, t)),
                /* @__PURE__ */ h("text", { x: m.left + v / 2, y: x.assoc + F + 30, textAnchor: "middle", fontSize: "12", children: [
                  "Chromosome ",
                  n,
                  " (Mb",
                  Wt ? `, ${Wt}` : "",
                  ")"
                ] })
              ] }),
              ht ? /* @__PURE__ */ h(E, { children: [
                ie(x.pip, K),
                ce(pt, [0, 0.5, 1], "PIP", x.pip, K, (t) => t.toFixed(1)),
                /* @__PURE__ */ s("g", { clipPath: `url(#${L}p)`, children: /* @__PURE__ */ s("g", { style: Y, "data-layer": "pip", children: Ot.filter((t) => S(t.pip)).map((t) => se(t, pt(t.pip))) }) })
              ] }) : null,
              Kt.map((t) => /* @__PURE__ */ h("g", { "data-layer": "track", "data-track": t.key, children: [
                /* @__PURE__ */ s("text", { x: m.left, y: t.titleY, fontSize: "11", fill: D, children: t.t.title }),
                /* @__PURE__ */ h(
                  "text",
                  {
                    x: m.left - 14,
                    y: t.titleY,
                    fontSize: "10",
                    fill: D,
                    "data-export": "skip",
                    style: { cursor: "pointer" },
                    "data-hit": bt(`toggle${t.i}`, { kind: "toggle", key: t.key, closed: t.closed }),
                    children: [
                      /* @__PURE__ */ s("title", { children: t.closed ? "Show this track" : "Hide this track" }),
                      t.closed ? "▸" : "▾"
                    ]
                  }
                ),
                t.closed ? null : t.t.type === "arcs" ? Ze(t) : Be(t)
              ] }, t.key)),
              /* @__PURE__ */ s("g", { clipPath: `url(#${L}g)`, children: /* @__PURE__ */ s("g", { style: Y, "data-layer": "genes", children: te.genes.map((t, e) => {
                const i = xt + t.row * Qt, u = Math.max(b(t.start), m.left - 2e3), $ = Math.min(b(t.end), I + 2e3), y = Le(t.name), w = y?.color || fn, M = t.strand === "-" ? -1 : t.strand === "+" ? 1 : 0, k = [];
                if (M && $ - u > 50) for (let g = u + 20; g < $ - 10; g += 40) k.push(g);
                const R = `${t.strand === "-" ? "← " : ""}${t.name}${t.strand === "+" ? " →" : ""}`;
                return /* @__PURE__ */ h("g", { "data-gene": t.name, "data-emphasis": y ? "1" : void 0, children: [
                  /* @__PURE__ */ s("line", { x1: u, x2: $, y1: i, y2: i, stroke: w, strokeWidth: y ? 2.4 : 1.5 }),
                  k.map((g) => /* @__PURE__ */ s("path", { d: `M${g - 3 * M},${i - 3}L${g},${i}L${g - 3 * M},${i + 3}`, fill: "none", stroke: w, strokeWidth: "1" }, g)),
                  (t.exons || [[t.start, t.end]]).map(([g, p], N) => /* @__PURE__ */ s("rect", { x: b(g), y: i - 4, width: Math.max(1, b(p) - b(g)), height: "8", fill: w, fillOpacity: t.exons ? 1 : 0.25 }, N)),
                  (t.tss || []).map((g) => /* @__PURE__ */ s(
                    "path",
                    {
                      "data-layer": "tss",
                      d: `M${b(g)},${i - 4}V${i - 12}h${5 * (M || 1)}m${-2.5 * (M || 1)},-2.5l${2.5 * (M || 1)},2.5l${-2.5 * (M || 1)},2.5`,
                      fill: "none",
                      stroke: w,
                      strokeWidth: "1"
                    },
                    g
                  )),
                  /* @__PURE__ */ h(
                    "text",
                    {
                      x: (Math.max(u, m.left) + Math.min($, I - m.right)) / 2,
                      y: i + 16,
                      textAnchor: "middle",
                      fontSize: "11",
                      fontStyle: "italic",
                      fontWeight: y ? "bold" : "normal",
                      fill: y ? y.color : "#222",
                      children: [
                        R,
                        y?.label ? ` (${y.label})` : ""
                      ]
                    }
                  ),
                  /* @__PURE__ */ s(
                    "rect",
                    {
                      x: u,
                      y: i - 8,
                      width: Math.max(4, $ - u),
                      height: 26,
                      fill: "#000",
                      fillOpacity: "0",
                      "data-export": "skip",
                      "data-hit": bt(`g${e}`, { kind: "gene", item: t })
                    }
                  )
                ] }, `${t.name}:${t.start}`);
              }) }) }),
              O && O.kind === "variant" ? /* @__PURE__ */ s("circle", { cx: O.x, cy: O.y, r: J + 2.5, fill: "none", stroke: "#111", pointerEvents: "none", "data-export": "skip" }) : null
            ]
          }
        ),
        O && !O.silent ? /* @__PURE__ */ s(
          "div",
          {
            role: "tooltip",
            style: {
              position: "absolute",
              left: Math.max(0, Math.min(O.x + 12, I - 190)),
              top: O.y + 12,
              zIndex: 3,
              pointerEvents: "none",
              background: "#fff",
              border: "1px solid #999",
              borderRadius: 4,
              padding: "5px 8px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
              fontSize: 12,
              lineHeight: 1.35,
              maxWidth: 260,
              userSelect: "text"
            },
            children: O.kind === "variant" ? Ae(O.v) : O.track?.renderTooltip ? O.track.renderTooltip(O.item) : pn(O.kind, O.item, n)
          }
        ) : null
      ]
    }
  );
});
export {
  be as DEFAULT_LD_BREAKS,
  $e as DEFAULT_LD_COLORS,
  xn as LocusPlot,
  ke as NO_LD_COLOR,
  we as REF_COLOR,
  Qe as SET_SHAPES,
  V as anchorMid,
  en as arcGeometry,
  Je as clampRegion,
  xn as default,
  pe as downloadBlob,
  Ye as formatMb,
  qe as ldColor,
  rn as leadVariants,
  vt as linear,
  ue as markerPath,
  Ke as packGenes,
  on as packIntervals,
  cn as pngSize,
  an as serializeSvg,
  tn as setShapes,
  sn as svgDocument,
  dn as svgToPngBlob,
  fe as ticks,
  nn as weightScale,
  et as zoomRegion
};
