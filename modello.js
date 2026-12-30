import { nome } from "./squadre.js";

export const HOME_ADV = 2.0, MIN_MINUTI = 20, PESO_FORMA = 0.6, B2B_PUNTI = 1.2;
// Dispersioni: il modello è semplice (non vede il ritmo, le rotazioni, le serate storte), quindi i suoi errori sono più larghi
// di quelli delle linee dei bookmaker (circa 18 sul totale e 12 sul margine). Meglio essere prudenti che sicuri e sbagliati.
export const STD = { Totale: 19, Spread: 13.5, Squadra: 12.5 };
export const RISCHIO_DNP = 0.97; // riposo non annunciato, uscita presto per infortunio o panchina lunga
export const K_EMP = 12; // peso delle ultime partite vere rispetto alla stima del modello (come se fossero 12 partite di prior)
export const PROB_MIN = 0.70;
export const PROB_MINGIOC = 0.53; // sotto questa probabilità la giocata sul giocatore non si propone
export const PROB_GIOC = 0.60; // i giocatori partono da una linea più alta (probabilità 60%), vicina a quella dei bookmaker; le schedine usano ancora la linea prudente (PROB_MIN)
export const MERCATI = {
  Punti: { k: "pts", unita: "pt", cv: 0.30, stdMin: 3.0, minimo: 14.5, scalini: [9.5, 12.5, 14.5, 17.5, 19.5, 22.5, 24.5, 27.5, 29.5, 32.5, 34.5, 39.5] },
  Rimbalzi: { k: "reb", unita: "rimb.", cv: 0.40, stdMin: 1.5, minimo: 5.5, scalini: [2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 14.5] },
  Assist: { k: "ast", unita: "ass.", cv: 0.45, stdMin: 1.3, minimo: 4.5, scalini: [1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5] },
};

// ---- Parametri per campionato. NBA = i valori di sempre; Eurolega e Serie A tarate sui tabellini 2025-26 e 2026-27 (gare da 40 minuti, vedi CLAUDE.md v171)
// sdG: variabilità reale di punti, rimbalzi e assist = a + b * stima; oltre: le stime alte vengono riportate verso il basso (i dati mostrano che erano troppo ottimiste)
export const PAR_NBA = { id: "NBA", campo: HOME_ADV, pend: 1, b2b: B2B_PUNTI, minMin: MIN_MINUTI, std: STD, tempo: 12, sqDa: 84.5, totDa: 190.5, blow: 26, panca: [24, 28], fermo: true, taglio: { Punti: 0.94, Rimbalzi: 0.95, Assist: 0.90 }, minimo: null, live: { Punti: 9.5, Rimbalzi: 3.5, Assist: 2.5 } };
const EUROPA = { b2b: 0.8, minMin: 15, tempo: 10, sqDa: 56.5, totDa: 126.5, blow: 22, panca: [18, 21], fermo: false, minimo: { Punti: 8.5, Rimbalzi: 3.5, Assist: 3.5 }, live: { Punti: 7.5, Rimbalzi: 2.5, Assist: 1.5 }, sdG: { Punti: [3.7, 0.19], Rimbalzi: [1.25, 0.24], Assist: [0.95, 0.29] }, oltre: { Punti: [11, 0.7], Rimbalzi: [5, 0.7], Assist: [4.5, 0.8] }, taglio: { Punti: 0.95, Rimbalzi: 0.92, Assist: 0.95 } };
export const PAR_LEGHE = {
  EL: { ...EUROPA, id: "EL", campo: 3.4, pend: 1.25, std: { Totale: 18.8, Spread: 12.3, Squadra: 11.4 } },
  LBA: { ...EUROPA, id: "LBA", campo: 3.1, pend: 1.05, std: { Totale: 17.8, Spread: 11.2, Squadra: 10.6 } },
};

const LINEE = { Punti: Array.from({ length: 41 }, (_, i) => 5.5 + i), Rimbalzi: Array.from({ length: 18 }, (_, i) => 1.5 + i), Assist: Array.from({ length: 16 }, (_, i) => 0.5 + i) };
// v172: i bookmaker aprono la linea vicino alla media del giocatore. Non si propone mai una linea più bassa di così rispetto alla stima (o alla linea vera, se c\'è)
const SOTTO = { Punti: (v) => Math.max(1.5, 0.12 * v), Rimbalzi: () => 1.6, Assist: () => 0.9 };
const lineaMinima = (m, v, mk, P) => Math.max(P.minimo ? P.minimo[m] : MERCATI[m].minimo, (mk && mk.linea > 0 ? mk.linea : v) - (mk && mk.linea > 0 ? (m === "Punti" ? 2 : 1) : SOTTO[m](v)));
function erf(x) {
  const s = x < 0 ? -1 : 1; x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
export const stdGiocatore = (val, minuti, m, P = PAR_NBA) => { if (P.sdG) return P.sdG[m][0] + P.sdG[m][1] * val; const sd = Math.max(val * MERCATI[m].cv * (1 + 0.02 * Math.max(0, 34 - minuti)), MERCATI[m].stdMin); return Math.sqrt(sd * sd + (0.10 * val) ** 2); }; // + incertezza sulla media stessa (ruolo, minuti, serate)
// unisce la probabilità del modello con quante volte il giocatore ha davvero superato la linea nelle ultime partite
export const mescolaEmp = (pm, arr, t, k = K_EMP) => { if (!arr || arr.length < 5) return { p: pm, h: null, n: 0 }; const l = arr.slice(0, 10), h = l.filter((x) => x > t).length; return { p: (h + k * pm) / (l.length + k), h, n: l.length }; };
export const probOver = (val, soglia, sd) => 1 - phi((soglia - val) / sd);
const r1 = (x) => Math.round(x * 10) / 10;

// ---------- Confronto con il mercato dei bookmaker
export const W_MODELLO = 0.4; // peso del nostro modello nella media finale (il resto è il mercato)
export const normNome = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
export function qnorm(p) { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
// media implicita nel mercato: da una linea e dalla probabilità di over (senza margine del bookmaker)
export const muMercato = (linea, pOver, sd) => linea - sd * qnorm(1 - Math.min(0.97, Math.max(0.03, pOver)));
// Unisce la stima del modello con quella del mercato. q = {linea, pOver, n, libri}
export function combina(muMod, sd, q) {
  if (!q || q.linea == null || q.pOver == null) return { mu: muMod, mk: null };
  const muMk = muMercato(q.linea, q.pOver, sd), diff = (muMod - muMk) / sd;
  // il mercato è di solito meglio calibrato: se il modello è lontano più di 1.5 deviazioni, lo si avvicina prima di unire
  const muModC = Math.min(muMk + 1.5 * sd, Math.max(muMk - 1.5 * sd, muMod)), mu = W_MODELLO * muModC + (1 - W_MODELLO) * muMk;
  return { mu, mk: { linea: q.linea, n: q.n || 1, libri: q.libri || [], pMk: q.pOver, pMod: 1 - phi((q.linea - muMod) / sd), pFin: 1 - phi((q.linea - mu) / sd), muMod, muMk, diff, div: Math.abs(diff) > 0.75 ? "alta" : Math.abs(diff) > 0.4 ? "media" : "bassa" } };
}

export function proiettaPartita(casa, trasf, teams, b2b = [], quote = null, P = PAR_NBA) {
  const T = teams, pace = 100, STD = P.std;
  let offCasa = (T[casa].pf + T[trasf].pa) / 2, offTr = (T[trasf].pf + T[casa].pa) / 2;
  if (P.pend !== 1) { const m = (offCasa + offTr) / 2, d = (offCasa - offTr) / 2 * P.pend; offCasa = m + d; offTr = m - d; }
  let ptCasa = offCasa * pace / 100 + P.campo / 2 - (b2b.includes(casa) ? P.b2b : 0);
  let ptTr = offTr * pace / 100 - P.campo / 2 - (b2b.includes(trasf) ? P.b2b : 0);
  const out = { ptCasa, ptTr, totale: ptCasa + ptTr, margine: ptCasa - ptTr };
  if (!quote) return out;
  // totale: linea del bookmaker; spread: linea della squadra di casa (negativa se favorita) -> margine = -linea
  const ct = combina(out.totale, STD.Totale, quote.tot);
  const sp = quote.spr ? combina(out.margine, STD.Spread, { linea: -quote.spr.linea, pOver: quote.spr.pCasa, n: quote.spr.n, libri: quote.spr.libri }) : { mu: out.margine, mk: null };
  if (!ct.mk && !sp.mk) return out;
  const tot = ct.mu, mar = sp.mu;
  return { ptCasa: (tot + mar) / 2, ptTr: (tot - mar) / 2, totale: tot, margine: mar, mk: { tot: ct.mk, spr: sp.mk, totaleModello: out.totale, margineModello: out.margine } };
}

// Minuti attesi: nelle partite molto sbilanciate i titolari giocano meno (circa -0.8% ogni punto oltre 8 di margine, max -8%)
export const fattoreMinuti = (margine) => { const m = Math.abs(margine); return m >= 8 ? 1 - Math.min(0.08, 0.008 * (m - 8)) : 1; };

export function proiettaGiocatori(sig, avv, teams, players, infortuni = {}, forma = {}, margine = 0, props = null, P = PAR_NBA) {
  const lega = Object.values(teams).reduce((a, t) => a + t.pa, 0) / Object.keys(teams).length;
  const fDif = teams[avv].pa / lega;
  const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  // assenti (out) della squadra: una parte dei loro punti, rimbalzi e assist passa ai compagni, in proporzione al loro peso
  const stOut = (p) => (infortuni[p.nome.trim().toLowerCase()] || {}).stato === "out";
  const sqPl = players.filter((p) => p.sq === sig && p.min >= P.minMin);
  const usciti = sqPl.filter(stOut), sani = sqPl.filter((p) => !stOut(p));
  const persi = { pts: usciti.reduce((a, p) => a + p.pts, 0), reb: usciti.reduce((a, p) => a + p.reb, 0), ast: usciti.reduce((a, p) => a + p.ast, 0) };
  const somma = { pts: sani.reduce((a, p) => a + p.pts, 0) || 1, reb: sani.reduce((a, p) => a + p.reb, 0) || 1, ast: sani.reduce((a, p) => a + p.ast, 0) || 1 };
  return players
    .filter((p) => p.sq === sig && p.min >= P.minMin && (infortuni[p.nome.trim().toLowerCase()] || {}).stato !== "out")
    .map((p) => {
      const inf = (infortuni[p.nome.trim().toLowerCase()] || {}).stato || "";
      const pg = inf === "dubbio" ? (infortuni[p.nome.trim().toLowerCase()].grado ?? 0.5) : 1; // probabilità che scenda in campo
      const f = forma[p.pid], ok = f && f.pts && f.pts.length >= 5;
      const l10 = ok ? { pts: media(f.pts), reb: media(f.reb), ast: media(f.ast), min: media(f.min) } : null;
      // rischio di non giocare o giocare poco, oltre alla lista infortuni (che arriva tardi): assenza recente, minuti in calo, ruolo da panchina
      const dl = ok && f.par && f.par[0] && f.par[0].d ? Date.parse(f.par[0].d) : NaN, stop = Number.isFinite(dl) ? (Date.now() - dl) / 86400000 : 0;
      const rdN = [];
      let rd = RISCHIO_DNP;
      if (!P.fermo) { /* le assenze si leggono dalle partite saltate (leghe.js) */ } else if (stop > 12) { rd *= 0.6; rdN.push(`non gioca da ${Math.round(stop)} giorni (rientro non confermato)`); } else if (stop > 7) { rd *= 0.8; rdN.push(`ultima partita ${Math.round(stop)} giorni fa (possibile rientro o assenza)`); }
      if (l10 && l10.min < 0.75 * p.min) { rd *= 0.9; rdN.push(`minuti in calo (${Math.round(l10.min)} nelle ultime partite contro ${Math.round(p.min)} di stagione)`); }
      if (p.min < P.panca[0]) { rd *= 0.92; rdN.push("giocatore di panchina: minuti non garantiti"); } else if (p.min < P.panca[1]) rd *= 0.96;
      // minuti attesi: mix tra ultime 10 e stagione, ridotti se la partita rischia di essere decisa presto
      const min0 = l10 && l10.min > 0 ? 0.5 * l10.min + 0.5 * p.min : p.min;
      const blow = Math.max(0, Math.abs(margine) - 8);
      const minAtt = p.min >= P.blow ? min0 * (1 - Math.min(0.10, 0.008 * blow)) : min0;
      const tasso = (v10, vSt) => (l10 ? PESO_FORMA * (v10 / Math.max(l10.min, 1)) + (1 - PESO_FORMA) * (vSt / p.min) : vSt / p.min);
      const val = { Punti: tasso(l10 && l10.pts, p.pts) * minAtt * fDif, Rimbalzi: tasso(l10 && l10.reb, p.reb) * minAtt, Assist: tasso(l10 && l10.ast, p.ast) * minAtt };
      if (P.oltre) for (const m of Object.keys(val)) { const [da, k] = P.oltre[m]; if (val[m] > da) val[m] = da + (val[m] - da) * k; }
      // più la forma recente già riflette l'assenza, meno si aggiunge
      const rid = l10 ? 0.25 : 0.45, bo = (k) => (usciti.length ? Math.min(0.2 * p[k], rid * persi[k] * p[k] / somma[k]) : 0);
      const boost = { pts: bo("pts"), reb: bo("reb"), ast: bo("ast") };
      val.Punti += boost.pts; val.Rimbalzi += boost.reb; val.Assist += boost.ast;
      const o = { nome: p.nome, pid: p.pid, nr: p.nr || null, sq: sig, min: r1(minAtt), minBase: r1(min0), dif: r1((fDif - 1) * 100), assenze: usciti.length ? usciti.slice(0, 3).map((u) => u.nome) : null, boost: usciti.length ? { pts: r1(boost.pts), reb: r1(boost.reb), ast: r1(boost.ast) } : null, inf, forma: r1(l10 ? l10.pts : p.pts), stagione: r1(p.pts), gp: p.gp ?? null, gs: p.gs ?? null, conForma: !!l10,
        ult: ok ? { pts: [...f.pts].reverse(), reb: [...f.reb].reverse(), ast: [...f.ast].reverse() } : null };
      const rdBase = rd;
      for (const [m, c] of Object.entries(MERCATI)) {
        const q = props && props[`${normNome(p.nome)}|${c.k}`];
        const rd = P.taglio && !(q && q.linea != null) ? rdBase * P.taglio[m] : rdBase; // correzione misurata sui tabellini; con la linea vera del bookmaker non serve
        const cb = q ? combina(val[m], stdGiocatore(val[m], minAtt, m, P), q) : null;
        const v = r1(cb && cb.mk ? cb.mu : val[m]);
        const sd = stdGiocatore(v, minAtt, m, P);
        const arrE = f && f[c.k], kE = cb && cb.mk ? 2 * K_EMP : K_EMP;
        const lad = LINEE[m].map((t) => { const e = mescolaEmp(probOver(v, t, sd), arrE, t, kE); return { t, p: e.p, h: e.h, n: e.n }; }).filter((x) => x.p >= 0.2 && x.p <= 0.97);
        const minL = lineaMinima(m, v, cb && cb.mk, P), alte = lad.filter((x) => x.t >= minL), buone70 = alte.filter((x) => x.p * pg * rd >= PROB_MIN);
        let buone = alte.filter((x) => x.p * pg * rd >= PROB_GIOC);
        if (!buone.length && alte.length && alte[0].p * pg * rd >= PROB_MINGIOC) buone = [alte[0]]; // la più bassa tra le linee realistiche
        o[c.k] = { v, vModello: r1(val[m]), mk: cb && cb.mk ? { ...cb.mk, pFin: probOver(v, cb.mk.linea, sd) } : null, sd: r1(sd * 100) / 100, media: r1(m === "Punti" ? p.pts : m === "Rimbalzi" ? p.reb : p.ast), lad: lad.map((x) => [x.t, Math.round(x.p * 1000) / 1000]),
                   rec: buone.length ? Math.max(...buone.map((x) => x.t)) : null, pg, rd, rdN, rec70: buone70.length ? Math.max(...buone70.map((x) => x.t)) : null, pRec70: buone70.length ? buone70.reduce((a, x) => (x.t > a.t ? x : a)).p : null,
                   ...(() => { const b = buone.length ? buone.reduce((a, x) => (x.t > a.t ? x : a)) : null; return b ? { pRec: b.p, emp: b.h == null ? null : { h: b.h, n: b.n } } : { pRec: null, emp: null }; })() };
      }
      return o;
    })
    .sort((a, b) => b.pts.v - a.pts.v);
}

const mezzo = (v) => { let l = Math.floor(v) + 0.5; if (Math.abs(l + 1 - v) < Math.abs(l - v)) l += 1; return l; };
// Dati per «Perché questa linea?»: tutto quello che il modello ha usato per la stima, in forma compatta
function dettaglio(p, c, o, pr) {
  const u = p.ult && p.ult[c.k], f10 = u && u.length ? Math.round(u.reduce((a, b) => a + b, 0) / u.length * 10) / 10 : null;
  const i = o.lad.findIndex((x) => x[0] === o.rec);
  return { st: o.media, f10, nf: u ? u.length : 0, min: p.min, minBase: p.minBase, dif: c.k === "pts" ? p.dif : null,
    ass: p.assenze, boost: p.boost ? p.boost[c.k] : null, vm: o.vModello, mk: o.mk ? { linea: o.mk.linea, pMk: o.mk.pMk } : null,
    emp: o.emp, sd: o.sd, lad: i >= 0 ? o.lad.slice(Math.max(0, i - 1), i + 4) : o.lad.slice(0, 5), pf: Math.round(pr * 1000) / 1000, sg: PROB_GIOC };
}
export function consigli(partite, P = PAR_NBA) {
  const STD = P.std;
  // partite: [{id, casa, trasf, r, giocatori}] -> lista di giocate ordinate per probabilità
  const out = [];
  for (const g of partite) {
    const { casa, trasf, r } = g, part = `${nome(casa, true)} - ${nome(trasf, true)}`;
    const base = { g: g.id, partita: part };
    const pw = phi(Math.abs(r.margine) / STD.Spread), fav = r.margine > 0 ? casa : trasf;
    if (pw >= 0.60) out.push({ ...base, id: `win_${g.id}`, tipo: "Vincente", squadra: fav, testo: `${nome(fav, true)} vince`, stima: `+${Math.abs(r.margine).toFixed(1)}`, prob: pw,
      motivo: `Margine stimato di ${Math.abs(r.margine).toFixed(1)} punti a favore di ${nome(fav, true)}: probabilità di vittoria circa ${Math.round(pw * 100)}%.` });
    for (const [sq, pt] of [[casa, r.ptCasa], [trasf, r.ptTr]]) {
      const buoni = Array.from({ length: 26 }, (_, i) => P.sqDa + 2 * i).filter((x) => 1 - phi((x - pt) / STD.Squadra) >= PROB_MIN);
      if (buoni.length) { const x = Math.max(...buoni), pr = 1 - phi((x - pt) / STD.Squadra);
        out.push({ ...base, id: `sq_${g.id}_${sq}`, tipo: "Squadra", squadra: sq, testo: `${nome(sq, true)} over ${x} punti`, stima: pt.toFixed(1), prob: pr,
          motivo: `Stima ${pt.toFixed(1)} punti per ${nome(sq, true)}: la probabilità di superare ${x} è circa ${Math.round(pr * 100)}%. Il bookmaker di solito parte da circa ${mezzo(pt)} (qui ${Math.round((1 - phi((mezzo(pt) - pt) / STD.Squadra)) * 100)}%): ${x} è una linea più bassa, più sicura ma pagata meno.` }); }
    }
    const scal = Array.from({ length: 36 }, (_, i) => P.totDa + 2 * i);
    const ov = scal.filter((x) => 1 - phi((x - r.totale) / STD.Totale) >= PROB_MIN);
    if (ov.length) { const x = Math.max(...ov), pr = 1 - phi((x - r.totale) / STD.Totale);
      out.push({ ...base, id: `tov_${g.id}`, tipo: "Totale", squadra: null, testo: `Totale over ${x}`, stima: r.totale.toFixed(1), prob: pr,
        motivo: `Stima ${r.totale.toFixed(1)} punti totali${r.mk && r.mk.tot ? ` (modello ${r.mk.totaleModello.toFixed(1)}, bookmaker linea ${r.mk.tot.linea})` : ""}: probabilità di superare ${x} circa ${Math.round(pr * 100)}%. Linea tipica del bookmaker: ${r.mk && r.mk.tot ? r.mk.tot.linea : mezzo(r.totale)} (over ${Math.round((1 - phi(((r.mk && r.mk.tot ? r.mk.tot.linea : mezzo(r.totale)) - r.totale) / STD.Totale)) * 100)}% per noi).` }); }
    const un = scal.filter((x) => phi((x - r.totale) / STD.Totale) >= PROB_MIN);
    if (un.length) { const x = Math.min(...un), pr = phi((x - r.totale) / STD.Totale);
      out.push({ ...base, id: `tun_${g.id}`, tipo: "Totale", squadra: null, testo: `Totale under ${x}`, stima: r.totale.toFixed(1), prob: pr,
        motivo: `Stima ${r.totale.toFixed(1)} punti totali${r.mk && r.mk.tot ? ` (modello ${r.mk.totaleModello.toFixed(1)}, bookmaker linea ${r.mk.tot.linea})` : ""}: probabilità di restare sotto ${x} circa ${Math.round(pr * 100)}%.` }); }
    for (const sq of [casa, trasf]) {
      const ds = g.giocatori.filter((p) => p.sq === sq);
      for (const [m, c] of Object.entries(MERCATI)) {
        for (const p of [...ds].sort((a, b) => b[c.k].v - a[c.k].v).slice(0, 8)) {
          const o = p[c.k];
          if (o.rec === null || o.rec < (P.minimo ? P.minimo[m] : c.minimo)) continue;
          const pg = o.pg ?? 1, rd = o.rd ?? RISCHIO_DNP, pr = (o.pRec ?? probOver(o.v, o.rec, o.sd)) * pg * rd, mk = o.mk;
          const motivo = mk
            ? `Bookmaker: linea ${mk.linea}, over ${Math.round(mk.pMk * 100)}% (${mk.n} ${mk.n === 1 ? "libro" : "libri"}). Il nostro modello da solo stimava ${o.vModello.toFixed(1)} ${c.unita}; unito al mercato la stima è ${o.v.toFixed(1)} e la probabilità di superare ${o.rec} è circa ${Math.round(pr * 100)}%.`
            : `Stima ${o.v.toFixed(1)} ${c.unita} (media stagione ${o.media.toFixed(1)}, ${Math.round(p.min)} min). Con la variabilità tipica${o.emp ? ` e il fatto che negli ultimi ${o.emp.n} incontri ha superato ${o.rec} ${o.emp.h} volte` : ""}, la probabilità di superare ${o.rec} è circa ${Math.round(pr * 100)}%. Senza quote dei bookmaker: controlla la linea offerta.`;
          const motivoRd = rd < 0.93 && o.rdN && o.rdN.length ? ` Rischio presenza: ${o.rdN.join("; ")}. La percentuale lo tiene già in conto.` : "";
          const motivoPg = pg < 1 ? ` Attenzione: è in dubbio e scende in campo con probabilità del ${Math.round(pg * 100)}%: la percentuale tiene già conto di questo rischio.` : "";
          out.push({ ...base, id: `${c.k}_${g.id}_${p.pid || p.nome}`, tipo: m, squadra: sq, pid: p.pid, nr: p.nr || null, testo: `${p.nome} over ${o.rec} ${c.unita}`, stima: o.v.toFixed(1), prob: pr, motivo: motivo + motivoPg + motivoRd, rischio: rd < 0.93 && o.rdN && o.rdN.length ? o.rdN : null, dubbio: pg < 1 ? pg : null,
            det: dettaglio(p, c, o, pr),
            sic: o.rec70 != null && o.rec70 !== o.rec ? { testo: `${p.nome} over ${o.rec70} ${c.unita}`, prob: o.pRec70 * pg * rd } : null, soloAlta: o.rec70 == null,
            mercato: mk ? { linea: mk.linea, pMk: mk.pMk, pMod: mk.pMod, pFin: mk.pFin, div: mk.div } : null });
        }
      }
    }
  }
  return out.sort((a, b) => b.prob - a.prob);
}

// Valuta una giocata con il risultato reale. 1 azzeccata, 0 sbagliata, 2 non valida
export function valuta(x, g, box) {
  const { ptCasa: pc, ptTr: pt } = g;
  if (pc == null || pt == null) return [2, "punteggio non disponibile"];
  if (x.tipo === "Vincente") return [(pc > pt ? g.casa : g.trasf) === x.squadra ? 1 : 0, `finale ${pt}-${pc}`];
  const m = /(over|under) (\d+(?:\.\d+)?)/.exec(x.testo);
  if (!m) return [2, "giocata non valutabile"];
  const lato = m[1], soglia = parseFloat(m[2]);
  let val;
  if (x.tipo === "Squadra") val = x.squadra === g.casa ? pc : pt;
  else if (x.tipo === "Totale") val = pc + pt;
  else if (MERCATI[x.tipo]) {
    if (!box) return [2, "tabellino non disponibile"];
    const nomeG = x.testo.split(" over")[0].trim().toLowerCase();
    val = (box[nomeG] || {})[MERCATI[x.tipo].k];
    if (val == null) return [2, "non ha giocato"];
  } else return [2, "giocata non valutabile"];
  const ok = lato === "over" ? val > soglia : val < soglia;
  return [ok ? 1 : 0, `fatto ${val}`];
}

// ---------- LIVE
export function frazioneGara(periodo, orologio, tempo = 12) {
  const m = /^(\d+):(\d+)/.exec(orologio || "") || /^(\d+)(?:\.\d+)?$/.exec(orologio || "");
  let rem = 0;
  if (m) rem = m[2] !== undefined && /:/.test(orologio) ? parseInt(m[1]) + parseInt(m[2]) / 60 : parseFloat(orologio);
  const rimasto = periodo <= 4 ? (4 - periodo) * tempo + rem : rem;
  return Math.max(0, Math.min(0.995, 1 - rimasto / (4 * tempo)));
}

// Probabilità aggiornata di una giocata a partita in corso. gara: {casa,trasf,ptCasa,ptTr,r,f,finita}; box: boxscore live
export function probLive(x, gara, box, giocatori, P = PAR_NBA) {
  const STD = P.std;
  const { casa, trasf, ptCasa, ptTr, r, f, finita } = gara, rest = Math.max(0, 1 - f);
  const sdR = (sd) => Math.max(sd * Math.sqrt(rest), finita ? 0.01 : 0.6);
  const m = /(over|under) (\d+(?:\.\d+)?)/.exec(x.testo);
  const lato = m && m[1], T = m && parseFloat(m[2]);
  if (x.tipo === "Vincente") {
    const media = ptCasa - ptTr + r.margine * rest, pc = phi(media / sdR(STD.Spread));
    return { adesso: `${ptCasa - ptTr > 0 ? casa : trasf} +${Math.abs(ptCasa - ptTr)}`, p: x.squadra === casa ? pc : 1 - pc };
  }
  if (!m) return null;
  let cur, exp, sd;
  if (x.tipo === "Squadra") { const sq = x.squadra === casa; cur = sq ? ptCasa : ptTr; exp = cur + (sq ? r.ptCasa : r.ptTr) * rest; sd = sdR(STD.Squadra); }
  else if (x.tipo === "Totale") { cur = ptCasa + ptTr; exp = stimaTotale(cur, f, r.totale); sd = sdR(STD.Totale); }
  else if (MERCATI[x.tipo]) {
    const k = MERCATI[x.tipo].k, pl = giocatori.find((q) => (q.pid && q.pid === x.pid) || q.nome === x.testo.split(" over")[0].trim());
    if (!pl) return null;
    const o = pl[k], b = (box || {})[pl.nome.trim().toLowerCase()];
    const mp = b && b.min != null ? b.min : 0, c = b && b[k] != null ? b[k] : 0;
    const restoMin = finita ? 0 : Math.max(pl.min - mp, 2);
    const pm = o.v / pl.min, w = mp / (mp + 12), ritmo = mp > 0 ? c / mp : pm;
    cur = c; exp = c + restoMin * (pm * (1 - w) + ritmo * w); sd = Math.max(o.sd * Math.sqrt(restoMin / pl.min), finita ? 0.01 : 0.6);
    const out = lato === "over" ? (cur > T ? 1 : 1 - phi((T - exp) / sd)) : (cur > T ? 0 : phi((T - exp) / sd));
    return { adesso: `${cur} ${MERCATI[x.tipo].unita} (${Math.round(mp)} min)`, p: out, cur, exp, mp };
  } else return null;
  const out = lato === "over" ? (cur > T ? 1 : 1 - phi((T - exp) / sd)) : (cur > T ? 0 : phi((T - exp) / sd));
  return { adesso: String(cur), p: out, cur, exp };
}

// Stima del totale finale: punti già fatti + resto del tempo, mescolando il ritmo previsto e quello visto in campo
export function stimaTotale(cur, f, preTot) {
  const rest = Math.max(0, 1 - f), ritmo = f > 0.1 ? cur / f : preTot, w = Math.min(f, 0.6);
  return cur + rest * (ritmo * w + preTot * (1 - w));
}

// Segnali nati durante la partita: soglie con probabilità >= 70% in base a punteggio, tempo e minuti giocati
export function segnaliLive(gara, box, giocatori, P = PAR_NBA) {
  const STD = P.std;
  const { casa, trasf, ptCasa, ptTr, r, f } = gara, rest = Math.max(0, 1 - f), out = [];
  if (rest < 0.03) return out;
  const part = `${nome(casa, true)} - ${nome(trasf, true)}`, MIN_P = 0.70;
  const cur = ptCasa + ptTr, exp = stimaTotale(cur, f, r.totale), sd = Math.max(STD.Totale * Math.sqrt(rest), 0.6);
  const tt = []; for (let T = Math.floor(exp - 6 * sd) + 0.5; T <= exp + 6 * sd; T += 1) if (T > cur) tt.push(T);
  const ov = tt.filter((T) => 1 - phi((T - exp) / sd) >= MIN_P), un = tt.filter((T) => phi((T - exp) / sd) >= MIN_P);
  if (ov.length) { const T = Math.max(...ov); out.push({ tipo: "Totale", testo: `Totale over ${T}`, adesso: `${cur} ora`, stima: exp.toFixed(0), prob: 1 - phi((T - exp) / sd), motivo: `Con ${cur} punti e il ${Math.round(f * 100)}% giocato, la stima finale è ${exp.toFixed(0)}.` }); }
  if (un.length) { const T = Math.min(...un); out.push({ tipo: "Totale", testo: `Totale under ${T}`, adesso: `${cur} ora`, stima: exp.toFixed(0), prob: phi((T - exp) / sd), motivo: `Con ${cur} punti e il ${Math.round(f * 100)}% giocato, la stima finale è ${exp.toFixed(0)}.` }); }
  const media = ptCasa - ptTr + r.margine * rest, pc = phi(media / Math.max(STD.Spread * Math.sqrt(rest), 0.6));
  if (Math.max(pc, 1 - pc) >= 0.75) { const sq = pc >= 0.5 ? casa : trasf; out.push({ tipo: "Vincente", testo: `${nome(sq, true)} vince`, adesso: `${ptCasa}-${ptTr}`, stima: `${media >= 0 ? "+" : ""}${media.toFixed(0)}`, prob: Math.max(pc, 1 - pc), motivo: `Margine atteso a fine partita di circa ${Math.abs(media).toFixed(0)} punti.` }); }
  const minimi = P.live;
  for (const pl of giocatori) {
    const b = (box || {})[pl.nome.trim().toLowerCase()];
    if (!b || !b.min || b.min < 4) continue;
    for (const [m, c] of Object.entries(MERCATI)) {
      const o = pl[c.k], c0 = b[c.k] != null ? b[c.k] : 0, mp = b.min;
      const restoMin = Math.max(pl.min - mp, 2), pm = o.v / pl.min, w = mp / (mp + 12), ritmo = c0 / mp;
      const e = c0 + restoMin * (pm * (1 - w) + ritmo * w), sdp = Math.max(o.sd * Math.sqrt(restoMin / pl.min), 0.6);
      const buoni = []; for (let T = Math.floor(c0) + 1.5; T <= e + 4 * sdp; T += 1) if (T >= minimi[m] && 1 - phi((T - e) / sdp) >= MIN_P) buoni.push(T);
      if (!buoni.length) continue;
      const T = Math.max(...buoni), pr = 1 - phi((T - e) / sdp);
      out.push({ tipo: m, pid: pl.pid, sq: pl.sq, testo: `${pl.nome} over ${T} ${c.unita}`, adesso: `${c0} ${c.unita} in ${Math.round(mp)} min`, stima: e.toFixed(1), prob: pr,
        motivo: `Ora ${c0} ${c.unita} in ${Math.round(mp)} minuti: ritmo e minuti rimasti portano la stima finale a ${e.toFixed(1)} (prima della gara ${o.v.toFixed(1)}).` });
    }
  }
  return out.sort((a, b) => b.prob - a.prob);
}

// ---------- PROPOSTE DI SCHEDINA
// Una sola giocata per partita (le giocate della stessa partita sono legate tra loro). Probabilità unita = prodotto delle singole.

// schedine "a quota": 2, 5, 10 e una bomba da 20. La quota è quella "giusta" (1/probabilità): i bookmaker pagano un po' meno.
// v172: anche le schedine usano le linee realistiche dei giocatori (prima scendevano a linee che nessun bookmaker offre)
function sicure(picks) {
  return [...picks].sort((a, b) => b.prob - a.prob);
}
export function proposteQuota(picks0, gare) {
  const picks = sicure(picks0);
  const pre = new Map(gare.filter((g) => g.stato === "pre").map((g) => [g.id, g]));
  const cand = picks.filter((x) => pre.has(x.g)).sort((a, b) => b.prob - a.prob);
  const nomi = { 2: ["Quota 2", "Poche giocate sicure", "ok", 0.66], 5: ["Quota 5", "Una via di mezzo", "mid", 0.56], 10: ["Quota 10", "Rischio alto, paga bene", "alta", 0.54], 20: ["La bomba quota 20", "Difficile: giocala solo con poco", "alta", 0.53] };
  const out = [];
  const ammessa = (x, legs, usati, perGara) => {
    const chiave = x.pid || x.testo; if (usati.has(chiave)) return false;
    if ((perGara[x.g] || 0) >= 2) return false;
    if (legs.some((l) => l.g === x.g && l.tipo === x.tipo)) return false;
    const gr = ["Totale", "Squadra", "Vincente"]; // totale, squadra e vincente della stessa partita sono molto correlati
    if (legs.some((l) => l.g === x.g && gr.includes(l.tipo) && gr.includes(x.tipo))) return false;
    return true;
  };
  for (const t of [2, 5, 10, 20]) {
    const [nome, sotto, tono, minP] = nomi[t];
    let legs = [], q = 1;
    // meno giocate possibile: ognuna con probabilità vicina a t^(-1/k), così la quota totale arriva al bersaglio
    for (let k = 2; k <= 8; k++) {
      const voluta = Math.pow(t, -1 / k), L = [], usati = new Set(), perGara = {};
      const ord = cand.filter((x) => x.prob >= minP).sort((a, b) => Math.abs(a.prob - voluta) - Math.abs(b.prob - voluta));
      for (const x of ord) { if (L.length >= k) break; if (ammessa(x, L, usati, perGara)) { L.push(x); usati.add(x.pid || x.testo); perGara[x.g] = (perGara[x.g] || 0) + 1; } }
      const qq = L.reduce((a, x) => a / x.prob, 1);
      if (L.length === k && qq >= t * 0.85 && qq <= t * 1.4) { legs = L; q = qq; break; }
      if (L.length < k) break;
    }
    if (legs.length < 2) continue;
    const p = legs.reduce((a, x) => a * x.prob, 1);
    out.push({ id: "q" + t, nome, sotto, tono, prob: p, quotaEqua: 1 / p, prima: legs.map((x) => pre.get(x.g).ora).sort()[0], stessaPartita: new Set(legs.map((x) => x.g)).size < legs.length, obiettivo: t,
      legs: legs.map((x) => ({ g: x.g, testo: x.testo, tipo: x.tipo, partita: x.partita, prob: x.prob, pid: x.pid || null, squadra: x.squadra || null, stima: x.stima, ora: pre.get(x.g).ora })) });
  }
  return out;
}
export function proposte(picks0, gare) {
  const picks = sicure(picks0);
  const pre = new Map(gare.filter((g) => g.stato === "pre").map((g) => [g.id, g]));
  const valide = picks.filter((x) => pre.has(x.g) && !["Squadra"].includes(x.tipo));
  const migliorePerPartita = (soglia, escludi = []) => {
    const m = new Map();
    for (const x of valide) {
      if (x.prob < soglia || escludi.includes(x.tipo)) continue;
      const k = x.g, cur = m.get(k);
      if (!cur || x.prob > cur.prob) m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.prob - a.prob);
  };
  const costruisciSchedina = (id, nomeS, sotto, n, soglia, tono) => {
    let legs = migliorePerPartita(soglia).slice(0, n);
    if (legs.length < 2) legs = valide.filter((x) => x.prob >= soglia).slice(0, Math.min(n, 3));
    if (legs.length < 2) return null;
    const p = legs.reduce((a, x) => a * x.prob, 1);
    const prima = legs.map((x) => pre.get(x.g).ora).sort()[0];
    return { id, nome: nomeS, sotto, tono, prob: p, quotaEqua: 1 / p, legs: legs.map((x) => ({ g: x.g, testo: x.testo, tipo: x.tipo, partita: x.partita, prob: x.prob, pid: x.pid || null, squadra: x.squadra || null, stima: x.stima, ora: pre.get(x.g).ora })), prima,
      stessaPartita: new Set(legs.map((x) => x.g)).size < legs.length };
  };
  const out = [
    costruisciSchedina("sicura", "La sicura", "Poche giocate, le più solide del giorno", 3, 0.70, "ok"),
    costruisciSchedina("equilibrata", "L'equilibrata", "Qualche giocata in più, tutte sopra il 65%", 4, 0.65, "mid"),
    costruisciSchedina("ambiziosa", "L'ambiziosa", "Tante giocate: paga di più, ma è molto più difficile", 6, 0.58, "alta"),
  ].filter(Boolean);
  // giocatori: solo punti/rimbalzi/assist di giocatori in partite diverse
  const gioc = [...pre.values()].length ? (() => {
    const m = new Map();
    for (const x of valide) { if (!["Punti", "Rimbalzi", "Assist"].includes(x.tipo) || x.prob < 0.55) continue; const cur = m.get(x.g); if (!cur || x.prob > cur.prob) m.set(x.g, x); }
    const legs = [...m.values()].sort((a, b) => b.prob - a.prob).slice(0, 4);
    if (legs.length < 2) return null;
    const p = legs.reduce((a, x) => a * x.prob, 1);
    return { id: "giocatori", nome: "Solo giocatori", sotto: "Punti, rimbalzi e assist dei migliori in campo", tono: "mid", prob: p, quotaEqua: 1 / p, prima: legs.map((x) => pre.get(x.g).ora).sort()[0], stessaPartita: false,
      legs: legs.map((x) => ({ g: x.g, testo: x.testo, tipo: x.tipo, partita: x.partita, prob: x.prob, pid: x.pid || null, squadra: x.squadra || null, stima: x.stima, ora: pre.get(x.g).ora })) };
  })() : null;
  if (gioc) out.push(gioc);
  // le vincenti: il segno 1 (casa) o 2 (trasferta) delle partite più chiare, come una schedina all'italiana
  {
    const m = new Map();
    for (const x of valide) { if (x.tipo !== "Vincente" || x.prob < 0.62) continue; const cur = m.get(x.g); if (!cur || x.prob > cur.prob) m.set(x.g, x); }
    const legs = [...m.values()].sort((a, b) => b.prob - a.prob).slice(0, 6);
    if (legs.length >= 2) {
      const p = legs.reduce((a, x) => a * x.prob, 1);
      out.push({ id: "vincenti", nome: "Le vincenti", sotto: "Chi vince le partite più chiare: 1 casa, 2 trasferta", tono: "mid", prob: p, quotaEqua: 1 / p, prima: legs.map((x) => pre.get(x.g).ora).sort()[0], stessaPartita: false,
        legs: legs.map((x) => ({ g: x.g, testo: `${x.squadra === pre.get(x.g).casa ? "1" : "2"} · ${x.testo}`, tipo: x.tipo, partita: x.partita, prob: x.prob, pid: null, squadra: x.squadra || null, stima: x.stima, ora: pre.get(x.g).ora })) });
    }
  }
  // evita proposte identiche
  const viste = new Set();
  return out.filter((s) => { const k = s.legs.map((l) => l.testo).join("|"); if (viste.has(k)) return false; viste.add(k); return true; });
}
