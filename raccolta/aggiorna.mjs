// Raccoglie i dati di Eurolega (EL) e Serie A di basket (LBA) e scrive un file pronto per l'app: <uscita>/el.json, <uscita>/lba.json
// Gira su GitHub Actions (.github/workflows/dati-europa.yml); il risultato finisce nel ramo "dati", che il Worker legge.
// Uso: node raccolta/aggiorna.mjs <cartella di uscita> [EL|LBA]
import fs from "node:fs";
import path from "node:path";
import { costruisciFile, idGara, siglaLega, leggiPartitaLBA, leggiBoxEL, leggiGaraEL } from "./leggi.mjs";

const USCITA = process.argv[2] || "dati-uscita", SOLO = process.argv[3] || null;
const UA = "Mozilla/5.0 (compatible; nba-schedine-app; uso personale)";
const attendi = (ms) => new Promise((r) => setTimeout(r, ms));
let ultima = 0;
async function get(url, pausa) {
  let err = null;
  for (let i = 0; i < 3; i++) {
    const w = pausa - (Date.now() - ultima); if (w > 0) await attendi(w); ultima = Date.now();
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(40000) });
      if (r.ok) return await r.json();
      err = new Error(`HTTP ${r.status}`); if (r.status === 404) break;
    } catch (e) { err = e; }
    await attendi(3000 * (i + 1));
  }
  throw new Error(`${url}: ${err && err.message}`);
}
const leggi = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(USCITA, f), "utf8")); } catch { return d; } };
const scrivi = (f, o) => { fs.mkdirSync(USCITA, { recursive: true }); fs.writeFileSync(path.join(USCITA, f), JSON.stringify(o)); };
const oggi = new Date(), ANNO = oggi.getUTCMonth() >= 7 ? oggi.getUTCFullYear() : oggi.getUTCFullYear() - 1;

// risultati della stagione passata, per i testa a testa: si leggono una volta sola e restano in <lega>-storia.json
const righeStoria = (lega, anno, gare) => gare.filter((g) => g.fin && g.pc > 0).map((g) => [idGara(lega, lega === "EL" ? anno * 1000 + +g.cod : g.id), siglaLega(lega, g.c), siglaLega(lega, g.t), g.iso, 1, g.pc, g.pt, [], [], g.g]);
async function storia(lega, leggiAnno) {
  const f = lega.toLowerCase() + "-storia.json", v = leggi(f, {}); if (v.anno === ANNO - 1 && v.partite && v.partite.length) return v.partite;
  try { const partite = righeStoria(lega, ANNO - 1, await leggiAnno(ANNO - 1)); if (partite.length) scrivi(f, { anno: ANNO - 1, partite }); console.log(`${lega}: ${partite.length} partite della stagione passata`); return partite; } catch (e) { console.log(`storia ${lega}: ${e.message}`); return []; }
}

// ---- Eurolega: una richiesta per il calendario, una per ogni tabellino nuovo
async function eurolega() {
  const API = `https://api-live.euroleague.net/v2/competitions/E/seasons/E${ANNO}`, P = 600;
  const vecchio = leggi("el-box.json", {}), S = vecchio.anno === ANNO ? vecchio : { anno: ANNO, box: {}, foto: {} };
  const d = await get(`${API}/games?limit=500`, P), gare = (d.data || []).map(leggiGaraEL).filter(Boolean);
  if (!gare.length) throw new Error("calendario Eurolega vuoto");
  let nuove = 0, errori = 0;
  for (const g of gare.filter((x) => x.fin && !S.box[x.id])) {
    try { const b = leggiBoxEL(await get(`https://live.euroleague.net/api/Boxscore?gamecode=${g.cod}&seasoncode=E${ANNO}`, P)); if (b) { S.box[g.id] = b; nuove++; } } catch (e) { errori++; console.log("saltata", g.id, e.message); if (errori > 8) break; }
  }
  // foto: dalle rose delle squadre, una volta a settimana
  if (!S.fotoT || Date.now() - S.fotoT > 7 * 86400e3) {
    try {
      for (const c of new Set(gare.flatMap((g) => [g.c, g.t]))) { const r = await get(`${API}/clubs/${c}/people`, P); for (const x of Array.isArray(r) ? r : r.data || []) { const cod = String(((x.person || {}).code) || "").replace(/^P/, ""), im = { ...((x.person || {}).images || {}), ...(x.images || {}) }; if (/^\d+$/.test(cod) && (im.headshot || im.action)) S.foto[+cod] = im.headshot || im.action; } }
      S.fotoT = Date.now();
    } catch (e) { console.log("foto:", e.message); }
  }
  scrivi("el-box.json", S); const passate = await storia("EL", async (a) => ((await get(`https://api-live.euroleague.net/v2/competitions/E/seasons/E${a}/games?limit=500`, P)).data || []).map(leggiGaraEL).filter(Boolean));
  scrivi("el.json", { ...costruisciFile("EL", ANNO, gare, S.box, S.foto), storia: passate });
  console.log(`Eurolega: ${gare.length} partite, ${nuove} tabellini nuovi, ${errori} errori, ${Object.keys(S.foto).length} foto`);
}

// ---- Serie A: legabasket.it chiede 2 secondi tra una richiesta e l'altra
async function serieA() {
  const API = "https://www.legabasket.it/api/championships/", P = 2000;
  const vecchio = leggi("lba-box.json", {}), S = vecchio.anno === ANNO ? vecchio : { anno: ANNO, gare: {}, box: {}, foto: {} };
  const comp = ((await get(`${API}get-championships?s=${ANNO}&cs_id=1&items=1000`, P)).competitions || []).filter((c) => +c.year === ANNO && ["RS", "PO"].includes(c.ctype_code) && +(c.championship_series_id ?? 1) === 1).map((c) => c.id);
  if (!comp.length) throw new Error("campionato non trovato");
  let nuove = 0, errori = 0;
  for (const id of comp) {
    const tab = (await get(`${API}get-championships-summary-by-id?id=${id}`, P)).summary_table || {}, elenco = [];
    for (const h of Object.values(tab)) for (const g of Object.values(h || {})) if (g && g.match_id) elenco.push({ id: String(g.match_id), fin: !["", "0-0"].includes(String(g.score || "0-0")) });
    const ora = Date.now(), daLeggere = elenco.filter((e) => {
      const g = S.gare[e.id]; if (!g) return true; if (S.box[e.id] && g.fin) return false; if (e.fin) return true;
      const t = Date.parse(g.iso); return t < ora + 12 * 86400e3 && ora - (g.letta || 0) > 20 * 3600e3 || t < ora; // date ed orari delle prossime: una volta al giorno
    });
    for (const e of daLeggere) {
      try { const x = leggiPartitaLBA(await get(`${API}get-championships-matches-by-id?id=${e.id}`, P)); if (!x) continue; S.gare[e.id] = { ...x.g, letta: Date.now() }; if (x.box) { S.box[e.id] = x.box; nuove++; } Object.assign(S.foto, x.foto); } catch (er) { errori++; console.log("saltata", e.id, er.message); if (errori > 8) break; }
    }
  }
  const gare = Object.values(S.gare); if (!gare.length) throw new Error("calendario Serie A vuoto");
  scrivi("lba-box.json", S); const passate = await storia("LBA", async (a) => {
    const c = ((await get(`${API}get-championships?s=${a}&cs_id=1&items=1000`, P)).competitions || []).filter((x) => +x.year === a && ["RS", "PO"].includes(x.ctype_code) && +(x.championship_series_id ?? 1) === 1), out = new Map();
    for (const x of c) for (let d = 1; d <= (x.ctype_code === "RS" ? 34 : 12); d++) { const m = (await get(`${API}get-championships-calendar-by-id?id=${x.id}&d=${d}`, P)).matches || []; if (!m.length) break; for (const y of m) { const g = leggiPartitaLBA({ match: y }); if (g) out.set(g.g.id, g.g); } }
    return [...out.values()];
  });
  scrivi("lba.json", { ...costruisciFile("LBA", ANNO, gare, S.box, S.foto), storia: passate });
  console.log(`Serie A: ${gare.length} partite, ${nuove} tabellini nuovi, ${errori} errori, ${Object.keys(S.foto).length} foto`);
}

// se una fonte non risponde si tiene il file precedente e si va avanti con l'altra
let falliti = 0;
for (const [n, f] of [["EL", eurolega], ["LBA", serieA]]) { if (SOLO && SOLO !== n) continue; try { await f(); } catch (e) { falliti++; console.log(`ERRORE ${n}: ${e.message}`); } }
if (falliti === (SOLO ? 1 : 2)) process.exit(1);
