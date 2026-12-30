// Eurolega (EL) e Serie A di basket (LBA). I dati li prepara GitHub ogni poche ore (cartella raccolta/, ramo "dati"): qui si leggono,
// si passa tutto allo stesso modello dell'NBA con i parametri europei, e per le partite in corso si chiede il punteggio alla fonte.
import { ALTRE, info } from "./squadre.js";
import { PAR_LEGHE, proiettaPartita, proiettaGiocatori, consigli, proposte, proposteQuota, valuta, phi, frazioneGara, probLive, segnaliLive } from "./modello.js";
import { oraRoma, romaYMD, aggiungiGiorni } from "./espn.js";
import { legaDaId, legaDaSigla, idGioc, leggiBoxEL, leggiPartitaLBA, apriLog } from "./raccolta/leggi.mjs";

export { legaDaId, legaDaSigla };
export const LEGHE = ["EL", "LBA"];
const DATI = "https://raw.githubusercontent.com/ignaziolombardo1/nba-schedine-app/dati/", UA = { "user-agent": "Mozilla/5.0 (compatible; nba-schedine-app)", accept: "application/json" };
const nomeLega = (l) => (l === "EL" ? "Eurolega" : "Serie A");

const MEM = {}, VIVE = new Map();
export async function caricaLega(l) {
  const m = MEM[l]; if (m && Date.now() - m.t < 3 * 60000) return m.f;
  try {
    const r = await fetch(DATI + (l === "EL" ? "el.json" : "lba.json"), { headers: UA, cf: { cacheTtl: 240, cacheEverything: true } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const f = await r.json(); for (const [ab, s] of Object.entries(f.squadre)) ALTRE[ab] = [s.n, s.b, s.c];
    f.perPid = new Map(f.giocatori.map((q) => [q.pid, q])); f.storia ||= []; f.perId = new Map([...f.storia, ...f.partite].map((p) => [p[0], p])); MEM[l] = { t: Date.now(), f }; return f;
  } catch (e) { if (m) return m.f; throw new Error(`Dati ${nomeLega(l)} non disponibili: ${e.message}`); }
}

// ---- partita in corso (o appena finita e non ancora nel file): punteggio e tabellino dalla fonte, al massimo una volta ogni 12 secondi
async function diretta(l, id, ttl = 12000) {
  const v = VIVE.get(id); if (v && Date.now() - v.t < ttl) return v.p;
  const p = (async () => {
    const chiedi = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(7000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
    if (l === "LBA") {
      const x = leggiPartitaLBA(await chiedi("https://www.legabasket.it/api/championships/get-championships-matches-by-id?id=" + +id.slice(2))); if (!x) return null;
      const g = x.g; return { pc: g.pc, pt: g.pt, qc: g.qc, qt: g.qt, box: x.boxLive, fin: g.fin, viva: g.live || g.pc + g.pt > 0, per: g.per || g.qc.length || 1, orol: "" };
    }
    const n = +id.slice(2), q = `?gamecode=${n % 1000}&seasoncode=E${Math.floor(n / 1000)}`, B = "https://live.euroleague.net/api/";
    const [h, b] = await Promise.all([chiedi(B + "Header" + q), chiedi(B + "Boxscore" + q).catch(() => null)]);
    const pc = +h.ScoreA || 0, pt = +h.ScoreB || 0, bq = ((b && b.ByQuarter) || []).map((x) => [1, 2, 3, 4].map((i) => +x["Quarter" + i] || 0));
    const per = +h.Quarter || Math.max(1, (bq[0] || []).filter((x, i) => x || (bq[1] || [])[i]).length);
    return { pc, pt, qc: (bq[0] || []).slice(0, Math.min(4, per)), qt: (bq[1] || []).slice(0, Math.min(4, per)), box: b ? leggiBoxEL(b) : null, fin: h.Live === false && pc + pt > 60, viva: h.Live === true || pc + pt > 0, per, orol: /^\d+:\d+$/.test(h.RemainingPartialTime || "") ? h.RemainingPartialTime : "" };
  })();
  VIVE.set(id, { t: Date.now(), p }); if (VIVE.size > 60) VIVE.delete(VIVE.keys().next().value);
  p.catch(() => VIVE.delete(id)); return p;
}
// minuti di gara giocati: dai minuti dei giocatori (5 in campo per squadra), utile quando la fonte non dà il cronometro
const giocati = (box) => (box ? Math.max(box.c.reduce((a, r) => a + r[1], 0), box.t.reduce((a, r) => a + r[1], 0)) / 5 : 0);

async function garaDa(l, r) {
  const [id, casa, trasf, iso, fin, pc, pt, qc, qt, gior] = r, g = { id, casa, trasf, iso, ora: oraRoma(iso), giornata: gior, stato: fin ? "post" : "pre", dettaglio: fin ? "Finale" : "", ptCasa: pc, ptTr: pt, periodo: 0, orologio: "", qCasa: fin ? qc : [], qTr: fin ? qt : [] };
  const eta = Date.now() - Date.parse(iso);
  if (!fin && eta > 0 && eta < 30 * 3600e3) {
    const d = await diretta(l, id, eta > 4 * 3600e3 ? 300000 : 12000).catch(() => null);
    if (d && d.viva) {
      const f = d.orol ? frazioneGara(d.per, d.orol, 10) : Math.min(0.995, giocati(d.box) / 40);
      Object.assign(g, { stato: d.fin ? "post" : "in", ptCasa: d.pc, ptTr: d.pt, qCasa: d.qc, qTr: d.qt, periodo: d.per, orologio: d.orol, f, box: d.box, dettaglio: d.fin ? "Finale" : d.per > 4 ? "Supplementare" : `${d.orol ? d.orol + " · " : ""}${d.per}º quarto` });
    } else if (eta > 4 * 3600e3) Object.assign(g, { dettaglio: "Risultato in arrivo" });
  }
  return g;
}
async function giorno(l, ymd) {
  const f = await caricaLega(l), ieriY = aggiungiGiorni(ymd, -1), del = (y) => f.partite.filter((r) => romaYMD(Date.parse(r[3])) === y);
  const [partite, ieri] = await Promise.all([Promise.all(del(ymd).map((r) => garaDa(l, r))), Promise.all(del(ieriY).map((r) => garaDa(l, r)))]);
  return { f, partite, ieri: ieri.filter((p) => p.stato === "post") };
}
// Non c'è un elenco infortuni: chi salta le partite si vede dai tabellini. Misurato su Eurolega e Serie A: dopo 1 gara saltata gioca il 47% delle volte, dopo 2 il 27%, dopo 4 il 12%
function assenze(f) {
  const inf = {}, pl = [];
  for (const q of f.giocatori) {
    if (q.gp < 4 || q.salt >= 4) continue; pl.push(q);
    if (q.salt === 1) inf[q.nome.toLowerCase()] = { stato: "dubbio", grado: 0.5, etichetta: "In dubbio", dettaglio: "Non ha giocato l'ultima partita: controlla se rientra" };
    else if (q.salt >= 2) inf[q.nome.toLowerCase()] = { stato: "out", grado: 0, etichetta: "Assente", dettaglio: `Non gioca da ${q.salt} partite` };
  }
  return { inf, pl };
}
function squadraForma(f, casa, trasf) { // stagione 70%, ultime 10 partite 30%
  const o = { ...f.teams }; for (const s of [casa, trasf]) { const T = f.teams[s], u = f.fsq[s]; if (T && u && u.n >= 5) o[s] = { pf: 0.7 * T.pf + 0.3 * u.pf, pa: 0.7 * T.pa + 0.3 * u.pa }; } return o;
}
function costruisci(l, f, partite, b2b) {
  const P = PAR_LEGHE[l], { inf, pl } = assenze(f);
  return partite.filter((p) => f.teams[p.casa] && f.teams[p.trasf]).map((p) => {
    const T = squadraForma(f, p.casa, p.trasf), r = proiettaPartita(p.casa, p.trasf, T, b2b, null, P), due = pl.filter((q) => q.sq === p.casa || q.sq === p.trasf);
    const giocatori = [...proiettaGiocatori(p.casa, p.trasf, T, due, inf, f.forma, r.margine, null, P), ...proiettaGiocatori(p.trasf, p.casa, T, due, inf, f.forma, -r.margine, null, P)];
    return { ...p, r, giocatori, inf: due.filter((q) => q.min >= P.minMin && inf[q.nome.toLowerCase()]).map((q) => ({ nome: q.nome, sq: q.sq, ...inf[q.nome.toLowerCase()] })), fs: { casa: f.fsq[p.casa] || null, trasf: f.fsq[p.trasf] || null } };
  });
}
const immagini = (f, sigle, pids = []) => { const o = {}; for (const s of sigle) if (f.squadre[s] && f.squadre[s].l) o[s] = f.squadre[s].l; for (const p of pids) { const q = f.perPid.get(p); if (q && q.foto) o[p] = q.foto; } return o; };
const sqInfo = (sigle) => Object.fromEntries([...new Set(sigle)].map((s) => [s, info(s)]));
const parLega = (l) => ({ id: l, std: PAR_LEGHE[l].std, tempo: 10 });
const consigliL = (l, gare) => consigli(gare, PAR_LEGHE[l]).map((x) => ({ ...x, cal: 1 })); // cal: la correzione fatta sui risultati NBA non si applica qui

export async function apiGiornoLega(l, ymd, offset) {
  const { f, partite, ieri } = await giorno(l, ymd), b2b = [...new Set(ieri.flatMap((p) => [p.casa, p.trasf]))];
  const gare = costruisci(l, f, partite, b2b), picks = consigliL(l, gare), sigle = [...partite, ...ieri].flatMap((p) => [p.casa, p.trasf]);
  const salute = [], ore = (Date.now() - Date.parse(f.agg)) / 3600e3;
  if (ore > 30) salute.push({ liv: "err", t: `I dati di ${nomeLega(l)} sono fermi da ${Math.round(ore)} ore: controlla le ultime notizie prima di giocare.` });
  const primo = f.partite.find((r) => !r[4] && romaYMD(Date.parse(r[3])) > ymd); // se oggi non si gioca: il prossimo giorno con partite
  const S = [...proposte(picks, gare), ...proposteQuota(picks, gare)].map((s) => ({ ...s, chiave: `${l}|${ymd}|${s.id}` }));
  return { lega: l, par: parLega(l), prossimo: primo ? romaYMD(Date.parse(primo[3])) : null, aggiornato: new Date().toISOString(), datiDel: f.agg, offset, squadre: sqInfo(sigle), img: immagini(f, new Set(sigle), gare.flatMap((g) => g.giocatori.map((q) => q.pid))), linee: {}, ieri: ieri.map(({ box, ...x }) => x), b2b, salute, schedine: S, valore: [], quote: null,
    partite: gare.map((x) => ({ id: x.id, casa: x.casa, trasf: x.trasf, ora: x.ora, iso: x.iso, giornata: x.giornata, fs: x.fs, stato: x.stato, dettaglio: x.dettaglio, periodo: x.periodo, ptCasa: x.ptCasa, ptTr: x.ptTr, qCasa: x.qCasa, qTr: x.qTr, r: { ...x.r, pw: phi(x.r.margine / PAR_LEGHE[l].std.Spread) }, giocatori: x.giocatori, inf: x.inf })),
    picks, diag: [`${nomeLega(l)}: ${f.partite.length} partite, ${f.giocatori.length} giocatori, dati del ${f.agg}`] };
}

// ---- tabellini
const riga = (l, sq, r) => ({ nome: r[14], sq, pid: idGioc(l, r[0]), min: r[1], pts: r[2], reb: r[3], ast: r[4], tit: !!r[5], tre: `${r[6]}-${r[7]}`, stl: r[8], blk: r[9], to: r[10], pf: r[11], pm: String(r[12] > 0 ? "+" + r[12] : r[12]), nr: r[13] || null, fg: `${r[15]}-${r[16]}` });
const righe = (l, g, box) => (box ? [...box.c.map((r) => riga(l, g.casa, r)), ...box.t.map((r) => riga(l, g.trasf, r))] : []);
const ordina = (v) => v.filter((b) => b.tit || b.min > 0).sort((a, b) => b.tit - a.tit || b.pts - a.pts);
const MEM_BOX = {};
async function vecchioBox(l, id) {
  try {
    if (!MEM_BOX[l] || Date.now() - MEM_BOX[l].t > 3600e3) { const r = await fetch(DATI + (l === "EL" ? "el-box.json" : "lba-box.json"), { headers: UA, cf: { cacheTtl: 3600, cacheEverything: true } }); if (!r.ok) return null; MEM_BOX[l] = { t: Date.now(), box: (await r.json()).box }; }
    return MEM_BOX[l].box[String(l === "EL" ? +id.slice(2) % 1000 : +id.slice(2))] || null;
  } catch { return null; }
}
async function garaCompleta(id) {
  const l = legaDaId(id), f = await caricaLega(l), r = f.perId.get(id); if (!r) throw new Error("partita non trovata");
  const g = await garaDa(l, r); let box = f.tab[id] || g.box || null;
  if (!box && r[4] && f.partite.includes(r)) box = await vecchioBox(l, id); // partite più vecchie: archivio della stagione
  if (!box && g.stato === "post") box = ((await diretta(l, id, 600000).catch(() => null)) || {}).box || null; // partite più vecchie di due settimane
  return { l, f, g, box };
}
export async function esitoLega(id) {
  const { l, g, box } = await garaCompleta(id), b = {};
  for (const x of righe(l, g, box)) b[x.pid] = { pts: x.pts, reb: x.reb, ast: x.ast, min: x.min };
  if (g.stato === "post" && !box) throw new Error("tabellino non ancora disponibile"); // altrimenti risulterebbe «non sceso in campo»
  return { finita: g.stato === "post", inCorso: g.stato === "in", casa: g.casa, trasf: g.trasf, ptCasa: g.ptCasa, ptTr: g.ptTr, box: b };
}
export async function tabellinoLega(id) { const { l, g, f, box } = await garaCompleta(id), v = ordina(righe(l, g, box)); return { giocatori: v, casa: g.casa, trasf: g.trasf, ptCasa: g.ptCasa, ptTr: g.ptTr, img: immagini(f, [g.casa, g.trasf], v.map((x) => x.pid)) }; }
export async function quintettiLega(id) { const { l, g, box } = await garaCompleta(id), t = {}; for (const x of righe(l, g, box)) if (x.tit) t[x.pid] = true; return { id, pubblicato: Object.keys(t).length >= 10, titolari: t }; }
export async function apiEsitiLega(l, ymd) {
  const { f, partite, ieri } = await giorno(l, ymd), fin = [...ieri, ...partite.filter((p) => p.stato === "post")], gare = costruisci(l, f, fin, []), ris = [];
  const box = {}; for (const g of gare) { const b = f.tab[g.id] || g.box; box[g.id] = b ? Object.fromEntries(righe(l, g, b).filter((x) => x.min > 0).map((x) => [x.nome.toLowerCase(), x])) : null; }
  for (const p of consigliL(l, gare)) { const g = gare.find((x) => x.id === p.g), [esito, dettaglio] = valuta(p, g, box[p.g]); ris.push({ ...p, esito, dettaglio }); }
  return { squadre: sqInfo(gare.flatMap((x) => [x.casa, x.trasf])), img: immagini(f, new Set(gare.flatMap((x) => [x.casa, x.trasf]))), risultati: ris };
}

export async function apiLiveLega(l) {
  const oggi = romaYMD(Date.now()), { f, partite, ieri } = await giorno(l, oggi), P = PAR_LEGHE[l], vive = partite.filter((p) => p.stato === "in");
  const gare = costruisci(l, f, vive, [...new Set(ieri.flatMap((p) => [p.casa, p.trasf]))]), picks = consigliL(l, gare);
  const out = gare.map((x) => {
    const f0 = Math.max(0, Math.min(0.995, x.f || 0)), v = righe(l, x, x.box), box = Object.fromEntries(v.map((b) => [b.nome.toLowerCase(), b])), ga = { ...x, f: f0, finita: false }; delete ga.box;
    const mie = picks.filter((q) => q.g === x.id).map((q) => { const y = probLive(q, ga, box, x.giocatori, P); return y ? { ...q, adesso: y.adesso, pLive: y.p, cur: y.cur } : null; }).filter(Boolean);
    return { id: x.id, casa: x.casa, trasf: x.trasf, ptCasa: x.ptCasa, ptTr: x.ptTr, qCasa: x.qCasa, qTr: x.qTr, periodo: x.periodo, orologio: x.orologio, dettaglio: x.dettaglio, f: f0, proiTot: x.ptCasa + x.ptTr + x.r.totale * (1 - f0), pwLive: phi((x.ptCasa - x.ptTr + x.r.margine * (1 - f0)) / Math.max(P.std.Spread * Math.sqrt(1 - f0), 0.6)),
      r: x.r, mercato: null, giocatori: ordina(v), picks: mie, segnali: v.length ? segnaliLive(ga, box, x.giocatori, P).slice(0, 8) : [] };
  });
  const sigle = partite.flatMap((p) => [p.casa, p.trasf]);
  return { lega: l, par: parLega(l), aggiornato: new Date().toISOString(), squadre: sqInfo(sigle), img: immagini(f, new Set(sigle), out.flatMap((x) => x.giocatori.map((q) => q.pid))), partite: out, totali: partite.length, finite: partite.filter((x) => x.stato === "post").length, prossime: partite.filter((x) => x.stato === "pre").map((x) => ({ id: x.id, casa: x.casa, trasf: x.trasf, ora: x.ora })) };
}

// ---- squadre e giocatori
const dalPunto = (r, s) => { const c = r[1] === s; return { id: r[0], data: r[3].slice(0, 10), avv: c ? r[2] : r[1], casa: c, pf: c ? r[5] : r[6], pa: c ? r[6] : r[5], vinta: c ? r[5] > r[6] : r[6] > r[5] }; };
const finite = (f, s, tutte = false) => (tutte ? [...f.storia, ...f.partite] : f.partite).filter((r) => r[4] && (r[1] === s || r[2] === s)).sort((x, y) => (x[3] < y[3] ? 1 : -1)).map((r) => dalPunto(r, s)); // dalla più recente
export async function ultimeLega(s, n) { return finite(await caricaLega(legaDaSigla(s)), s).slice(0, n); }
export async function testaLega(a, b) { return finite(await caricaLega(legaDaSigla(a)), a, true).filter((x) => x.avv === b).slice(0, 6); }
export async function extraLega(sigle) { const s = [...new Set(sigle)], f = await caricaLega(legaDaSigla(s[0])); return { squadre: sqInfo(s), img: immagini(f, s) }; }
export async function squadraLega(s) {
  const l = legaDaSigla(s), f = await caricaLega(l), { inf } = assenze(f); if (!f.squadre[s]) throw new Error("squadra non trovata");
  const cl = Object.keys(f.squadre).map((ab) => { const u = finite(f, ab), v = u.filter((x) => x.vinta).length; let k = 0; while (k < u.length && u[k].vinta === u[0].vinta) k++; const m = (y) => (u.length ? u.reduce((a, x) => a + x[y], 0) / u.length : 0); return { ab, v, p: u.length - v, pct: u.length ? v / u.length : 0, gb: null, strk: u.length ? (u[0].vinta ? "W" : "L") + k : null, ultime10: `${u.slice(0, 10).filter((x) => x.vinta).length}-${u.slice(0, 10).filter((x) => !x.vinta).length}`, pf: m("pf"), pa: m("pa") }; }).sort((a, b) => b.pct - a.pct || b.pf - b.pa - (a.pf - a.pa));
  const i = cl.findIndex((x) => x.ab === s), fatte = finite(f, s).slice(0, 10).map((x) => ({ ...x, data: x.data })), prossime = f.partite.filter((r) => !r[4] && (r[1] === s || r[2] === s) && Date.parse(r[3]) > Date.now()).slice(0, 8).map((r) => ({ id: r[0], data: r[3], ora: oraRoma(r[3]), avv: r[1] === s ? r[2] : r[1], casa: r[1] === s }));
  const g = f.giocatori.filter((q) => q.sq === s).sort((a, b) => b.pts - a.pts).slice(0, 12).map((q) => { const x = inf[q.nome.toLowerCase()]; return { ...q, inf: x ? { stato: x.stato, e: x.etichetta } : null }; });
  return { s, conf: nomeLega(l), pos: i + 1, riga: cl[i], fatte, prossime, giocatori: g, squadre: sqInfo([s, ...fatte.map((x) => x.avv), ...prossime.map((x) => x.avv)]), img: immagini(f, [s, ...fatte.map((x) => x.avv), ...prossime.map((x) => x.avv)], g.map((q) => q.pid)) };
}
export async function giocatoreLega(pid) {
  const f = await caricaLega(legaDaId(pid)), q = f.perPid.get(pid); if (!q) return null;
  const F = { ...f.forma[pid], log: apriLog(f.forma[pid].log) }, i = assenze(f).inf[q.nome.toLowerCase()], rv = (a) => [...a].reverse();
  return { pid, nome: q.nome, nr: q.nr, sq: q.sq, min: q.min, pts: q.pts, reb: q.reb, ast: q.ast, ult: { pts: rv(F.pts), reb: rv(F.reb), ast: rv(F.ast), min: rv(F.min) }, inf: i ? { stato: i.stato, e: i.etichetta, d: i.dettaglio } : null, log: F.log, par: F.log.slice(0, 5).map((x) => ({ ...x, ai: info(x.a) })), senzaStat: false, squadre: sqInfo([q.sq, ...F.log.map((x) => x.a)]), img: immagini(f, [q.sq, ...F.log.map((x) => x.a)], [pid]) };
}
export async function cercaLega(l, q) { const f = await caricaLega(l); return f.giocatori.filter((x) => x.nome.toLowerCase().includes(q)).sort((a, b) => b.pts - a.pts).slice(0, 15).map((x) => ({ pid: x.pid, nome: x.nome, sq: x.sq, pts: x.pts, reb: x.reb, ast: x.ast })); }
// controllo: dati raccolti e raggiungibilità della diretta da Cloudflare (ultima partita finita)
export async function diagLega(l) {
  const f = await caricaLega(l), u = [...f.partite].reverse().find((r) => r[4]); let d;
  try { const x = u ? await diretta(l, u[0], 0) : null; d = x && x.box ? "diretta raggiungibile" : "diretta: risposta senza tabellino"; } catch (e) { throw new Error(`dati ok (${f.partite.filter((r) => r[4]).length} partite), ma la diretta non risponde: ${e.message}`); }
  return `${f.partite.filter((r) => r[4]).length} partite giocate, ${f.giocatori.length} giocatori, aggiornati alle ${oraRoma(f.agg)} · ${d}`;
}
