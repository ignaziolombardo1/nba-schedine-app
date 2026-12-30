// NBA Schedine - combo.js: «vincente + giocatore over» nella stessa partita, per NBA, Eurolega e Serie A
"use strict";
// Le due cose sono legate: quando una squadra vince i suoi giocatori hanno segnato, di media, un po' di più. Il legame (0,12) è misurato sui
// tabellini 2025-27 dei tre campionati: moltiplicare e basta dà una probabilità troppo bassa di circa l'8%, e di più sulle linee alte.
const RHO_COMBO = 0.12;
// variabilità reale dei punti di un giocatore (a + b * stima), misurata sugli stessi tabellini
const sdPunti = (v) => (europa() ? 3.7 + 0.19 * v : 4.2 + 0.16 * v);
const invPhi = (p) => { let a = -6, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (phi(m) < p) a = m; else b = m; } return (a + b) / 2; };
// probabilità che accadano insieme due eventi di probabilità a e b (normale bivariata, integrata con Simpson)
function insieme(a, b, rho = RHO_COMBO) {
  if (!(a > 0) || !(b > 0)) return 0; if (a >= 1) return b; if (b >= 1) return a;
  const x = invPhi(a), y = invPhi(b), n = 10, h = rho / n, f = (r) => Math.exp(-(x * x - 2 * r * x * y + y * y) / (2 * (1 - r * r))) / (2 * Math.PI * Math.sqrt(1 - r * r));
  let s = f(0) + f(rho); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(i * h);
  return Math.max(0, Math.min(a, b, a * b + s * h / 3));
}
const comboVinta = (p, sq) => (sq === p.casa ? p.r.pw : 1 - p.r.pw);
function comboCalcola(p, pl, t) {
  const pg = pl.pts.pg ?? 1, pw = comboVinta(p, pl.sq), po = (1 - phi((t - pl.pts.v) / sdPunti(pl.pts.v))) * pg, pi = insieme(pw, po);
  return { t, pw, po, pi, q: 1 / Math.max(0.005, pi) };
}
const comboGioc = (p, sq) => p.giocatori.filter((x) => x.sq === sq && x.pts && x.pts.v >= 6).sort((a, b) => b.pts.v - a.pts.v).slice(0, 6);
const comboLinea = (pl) => (pl.pts.mk && pl.pts.mk.linea > 0 ? pl.pts.mk.linea : Math.max(4.5, Math.floor(pl.pts.v) + 0.5)); // si parte dalla linea del bookmaker, se c'è, o da quella più vicina alla stima
const vq = (q) => (q >= 20 ? q.toFixed(0) : q.toFixed(2)).replace(".", ",");
const favorita = (p) => (p.r.pw >= 0.5 ? p.casa : p.trasf);

// riga nella Panoramica: un esempio pronto, il resto nella sezione
function comboRiga(D, p) {
  const sq = favorita(p), pl = comboGioc(p, sq).filter((x) => (x.pts.pg ?? 1) >= 1)[0]; if (!pl) return "";
  const c = comboCalcola(p, pl, comboLinea(pl));
  return `<div class="card" id="cmbt" role="button" tabindex="0" style="cursor:pointer"><div class="s" style="color:${OR};font-weight:600">Vincente + giocatore</div><div class="riga" style="gap:10px;margin-top:4px"><div style="min-width:0"><b>${esc(T(D, sq).b)} vince + ${esc(pl.nome)} over ${virg1(c.t)} pt</b><div class="s">Tocca per cambiare squadra, giocatore e linea</div></div><div style="text-align:right"><b style="font-size:22px">${vq(c.q)}</b><div class="s">quota giusta</div></div></div></div>`;
}
const virg1 = (x) => String(x).replace(".", ",");
const comboSt = {}; // scelte fatte in questa apertura: squadra e linee
function comboDisegna(D, p) {
  const el = document.getElementById("cmbx"); if (!el) return;
  const st = (comboSt[p.id] ||= { sq: favorita(p), l: {} }), pw = comboVinta(p, st.sq), G = comboGioc(p, st.sq), L = miaLeggi();
  const bot = (sq) => `<button data-csq="${esc(sq)}" class="${sq === st.sq ? "on" : ""}">${logo(sq, 28)}<span><b>${esc(T(D, sq).b)}</b><br><span class="s">vince ${pct(comboVinta(p, sq))}</span></span></button>`;
  el.innerHTML = `<h2>Vincente + giocatore</h2><div class="card"><div class="s">Chi vince?</div><div class="cmbsq">${bot(p.casa)}${bot(p.trasf)}</div>` +
    (G.length ? G.map((x) => {
      const c = comboCalcola(p, x, st.l[x.pid] ?? comboLinea(x)), k = `${p.id}_${x.pid}`, gia = L.some((l) => l.id === "cp_" + k && l.soglia === c.t);
      return `<div class="cmbr">${foto(x.pid, 40)}<div style="min-width:0"><b>${esc(x.nome)}</b>${x.inf === "dubbio" ? ` <span class="s" style="color:${AM}">in dubbio</span>` : ""}<div class="s">stima ${virg1(x.pts.v.toFixed(1))} · media ${virg1(x.pts.media.toFixed(1))}</div></div><div class="cq"><b>${vq(c.q)}</b><div class="s">${pct(c.pi)}</div></div>
      <div class="cst"><button class="pm" data-cpm="${esc(x.pid)}|-1" aria-label="Abbassa la linea">−</button><span>over ${virg1(c.t)} pt</span><button class="pm" data-cpm="${esc(x.pid)}|1" aria-label="Alza la linea">+</button><button class="btn" data-cadd="${esc(x.pid)}">${gia ? "✓ Aggiunta" : "Aggiungi"}</button></div></div>`;
    }).join("") : `<div class="vuoto">Dati dei giocatori non disponibili per questa squadra.</div>`) +
    `</div><div class="cap">Il numero grande è la <b>quota giusta</b>: conviene solo se il tuo sito paga di più. Tiene conto che le due cose sono legate, e che ${esc(T(D, st.sq).b)} vince il ${pct(pw)} delle volte. È una stima, non una certezza.</div>`;
  el.querySelectorAll("[data-csq]").forEach((b) => (b.onclick = () => { st.sq = b.dataset.csq; comboDisegna(D, p); }));
  el.querySelectorAll("[data-cpm]").forEach((b) => (b.onclick = () => { const [pid, d] = b.dataset.cpm.split("|"), x = G.find((y) => String(y.pid) === pid); st.l[pid] = Math.max(0.5, (st.l[pid] ?? comboLinea(x)) + +d); comboDisegna(D, p); }));
  el.querySelectorAll("[data-cadd]").forEach((b) => (b.onclick = () => {
    const x = G.find((y) => String(y.pid) === b.dataset.cadd), c = comboCalcola(p, x, st.l[x.pid] ?? comboLinea(x)), cmb = `${p.id}_${x.pid}`, w = probCustom(p, { g: p.id, k: "win", sq: x.sq }), o = probCustom(p, { g: p.id, k: "pts", dir: "over", pid: x.pid, soglia: c.t }); if (!w || !o) return;
    // due giocate, così registro, diretta ed esiti funzionano come sempre: quella del giocatore porta la probabilità «se la squadra vince», e il prodotto è quello giusto
    Object.assign(w, { id: "cw_" + cmb, cmb, prob: c.pw }); Object.assign(o, { id: "cp_" + cmb, cmb, prob: Math.min(0.97, c.pi / c.pw) });
    const M = miaLeggi().filter((l) => l.cmb !== cmb && !(l.g === p.id && l.k === "win")); ls.set("mia", [...M, w, o]); barraMia(); comboDisegna(D, p);
  }));
}
document.addEventListener("click", (e) => { if (!(e.target.closest && e.target.closest("#cmbt"))) return; const b = APP.querySelector('[data-sez="c"]'); if (b) b.click(); });
