// Lettura e preparazione dei dati di Eurolega e Serie A (funzioni pure, provate con dati veri). Le usa anche il Worker per il Live.
// Codici: squadre con una lettera davanti (E = Eurolega, L = Serie A: "EMIL", "LMIL"), così non si confondono con le sigle NBA.
// Partite e giocatori hanno numeri che iniziano per 91 (Eurolega) o 92 (Serie A): partita 9 cifre, giocatore 8 cifre.
export const PRE = { EL: "91", LBA: "92" };
export const idGara = (l, n) => PRE[l] + String(n).padStart(7, "0");
export const siglaLega = (l, x) => (l === "EL" ? "E" : "L") + x;
export const idGioc = (l, n) => PRE[l] + String(+n).padStart(6, "0");
export const legaDaId = (id) => { const s = String(id || ""); return s.length === 9 || s.length === 8 ? (s.startsWith("91") ? "EL" : s.startsWith("92") ? "LBA" : null) : null; };
export const legaDaSigla = (s) => (/^E[A-Z]{3}$/.test(s) ? "EL" : /^L[A-Z]{3}$/.test(s) ? "LBA" : null);

const NOMI_EL = { MCO: ["Monaco", "#d4213d"], ULK: ["Fenerbahçe", "#f2c230"], OLY: ["Olympiacos", "#e2202c"], PAN: ["Panathinaikos", "#0b9a55"], IST: ["Efes", "#2f6fd0"], BAR: ["Barcellona", "#b0234f"], MAD: ["Real Madrid", "#c9b46a"], PRS: ["Paris", "#3d6fd8"], MUN: ["Bayern", "#dc052d"], RED: ["Stella Rossa", "#d8232a"], VIR: ["Virtus Bologna", "#8a8f98"], ZAL: ["Zalgiris", "#0b8f5a"], BER: ["ALBA Berlino", "#f0c419"], PAR: ["Partizan", "#9aa0ab"], MIL: ["Olimpia Milano", "#e0202f"], BAS: ["Baskonia", "#a3264b"], TEL: ["Maccabi", "#f4c51c"], ASV: ["ASVEL", "#c8ccd4"], PAM: ["Valencia", "#ee7d22"], HTA: ["Hapoel Tel Aviv", "#d3222c"], DUB: ["Dubai", "#5c8fd6"], BES: ["Beşiktaş", "#8d929c"] };
const CLUB_LBA = [["VIR", "Virtus Bologna", ["virtus", "bologna"], "#8a8f98"], ["MIL", "Olimpia Milano", ["milano"], "#e0202f"], ["TOR", "Tortona", ["tortona"], "#c9cdd6"], ["VEN", "Venezia", ["venezia"], "#b3262e"], ["REG", "Reggio Emilia", ["reggio"], "#d8232a"], ["BCR", "BC Roma", ["bc roma"], "#c4452f"], ["MAX", "Maxima Roma", ["maxima"], "#d8a62b"], ["TRN", "Trento", ["trent"], "#4a90d9"], ["TRI", "Trieste", ["trieste"], "#d33a3a"], ["TRV", "Treviso", ["treviso"], "#2e86c8"], ["BRE", "Brescia", ["brescia"], "#3b78c9"], ["SAS", "Sassari", ["sassari"], "#2f62b0"], ["NAP", "Napoli", ["napoli"], "#34a0dd"], ["VAR", "Varese", ["varese"], "#d64141"], ["CAN", "Cantù", ["cantu"], "#3f72c6"], ["UDI", "Udine", ["udine"], "#b9bec8"], ["SCA", "Scafati", ["scafati"], "#e6b422"], ["PIS", "Pistoia", ["pistoia"], "#d3403c"], ["CRE", "Cremona", ["cremona"], "#4384cf"], ["VRN", "Verona", ["verona"], "#e2b93b"], ["PES", "Pesaro", ["pesaro"], "#c93a3a"], ["TPS", "Trapani", ["trapani"], "#8b2f4d"], ["BRI", "Brindisi", ["brindisi"], "#4b86d1"], ["TRT", "Torino", ["torino"], "#d8b13a"], ["FOR", "Forlì", ["forli"], "#c84848"], ["CAS", "Caserta", ["caserta"], "#b9bec8"]];
const piano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function chiaveClub(nome) {
  const n = piano(nome);
  for (const [c, b, k, col] of CLUB_LBA) if (c === "VIR" ? k.every((x) => n.includes(x)) : k.some((x) => n.includes(x))) return [c, b, col];
  const w = n.replace(/[^a-z ]/g, "").trim().split(/\s+/).pop() || "xxx"; return [(w + "xxx").slice(0, 3).toUpperCase(), w[0].toUpperCase() + w.slice(1), "#4a5060"];
}
const num = (x) => { const n = parseFloat(x); return Number.isFinite(n) ? n : 0; };
export const nomeBello = (s) => { let t = String(s || "").trim(); if (t.includes(",")) { const [c, n] = t.split(",").map((x) => x.trim()); t = `${n} ${c}`; } return t.toLowerCase().replace(/(^|[\s'’.\-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv)\b/g, (x) => x.toUpperCase()).replace(/\bMc(\p{L})/gu, (_, a) => "Mc" + a.toUpperCase()).replace(/\s+/g, " "); };
const minEL = (s) => { const m = /^(\d+):(\d+)/.exec(String(s || "")); return m ? Math.round((+m[1] + +m[2] / 60) * 10) / 10 : 0; };

// riga di tabellino: [codice, minuti, punti, rimbalzi, assist, titolare, tiri da 3 fatti, tentati, rubate, stoppate, perse, falli, +/-, maglia, nome, segnati, tirati]
export function leggiBoxEL(d) {
  const st = (d && d.Stats) || []; if (st.length !== 2) return null;
  const lato = (x) => (x.PlayersStats || []).filter((r) => /\d/.test(String(r.Player_ID || ""))).map((r) => [+String(r.Player_ID).trim().replace(/^P/, ""), minEL(r.Minutes), num(r.Points), num(r.TotalRebounds), num(r.Assistances), num(r.IsStarter) ? 1 : 0, num(r.FieldGoalsMade3), num(r.FieldGoalsAttempted3), num(r.Steals), num(r.BlocksFavour), num(r.Turnovers), num(r.FoulsCommited), num(r.Plusminus), String(r.Dorsal || "").trim(), nomeBello(r.Player), num(r.FieldGoalsMade2) + num(r.FieldGoalsMade3), num(r.FieldGoalsAttempted2) + num(r.FieldGoalsAttempted3)]).filter((r) => Number.isFinite(r[0]));
  const b = { c: lato(st[0]), t: lato(st[1]) }; return b.c.some((r) => r[1] > 0) && b.t.some((r) => r[1] > 0) ? b : null;
}
export function leggiGaraEL(g) {
  const L = g.local || {}, R = g.road || {}, c = L.club || {}, t = R.club || {}; if (!c.code || !t.code || !g.utcDate) return null;
  const q = (x) => { const p = x.partials || {}; const base = [p.partials1, p.partials2, p.partials3, p.partials4].map(num), ex = Object.values(p.extraPeriods || {}).map(num); return base.some((v) => v > 0) ? [...base, ...ex] : []; };
  const iso = String(g.utcDate).endsWith("Z") ? g.utcDate : g.utcDate + "Z";
  return { id: String(g.gameCode), cod: g.gameCode, iso, c: c.code, t: t.code, nc: c.name, nt: t.name, lc: (c.images || {}).crest || null, lt: (t.images || {}).crest || null, fin: !!g.played, pc: num(L.score), pt: num(R.score), qc: q(L), qt: q(R), g: g.round ?? null };
}
export function leggiPartitaLBA(d) {
  const m = d && d.match; if (!m || !m.h_team_name || !m.v_team_name || !m.match_datetime) return null;
  const c = chiaveClub(m.h_team_name)[0], t = chiaveClub(m.v_team_name)[0], S = d.scores || {}, foto = {}, st = String(m.game_status);
  const q = (l) => { const v = [1, 2, 3, 4].map((i) => num(m[`q${i}_${l}`])); const ot = num(m[`ot_${l}`]); return v.some((x) => x > 0) ? (ot ? [...v, ot] : v) : []; };
  const lato = (x) => ((x || {}).rows || []).filter((r) => r.player_id).map((r) => { if (r.player_p_key) foto[r.player_id] = r.player_p_key; return [+r.player_id, Math.round(num(r.sec) / 6) / 10 || num(r.min), num(r.pun), num(r.rimbalzi_t), num(r.ass), String(r.sf) === "1" ? 1 : 0, num(r.t3_r), num(r.t3_t), num(r.palle_r), num(r.stoppate_dat), num(r.palle_p), num(r.falli_c), num(r.plus_minus), String(r.player_num ?? ""), nomeBello(`${r.player_surname || ""}, ${r.player_name || ""}`), num(r.t2_r) + num(r.t3_r), num(r.t2_t) + num(r.t3_t)]; });
  const b = { c: lato(S.ht), t: lato(S.vt) }, pieno = b.c.some((r) => r[1] > 0) && b.t.some((r) => r[1] > 0);
  return { g: { id: String(m.id), iso: new Date(m.match_datetime).toISOString(), c, t, nc: m.h_team_name, nt: m.v_team_name, lc: m.home_logo_key || null, lt: m.v_logo_key || null, fin: st === "2", live: st === "1", per: num(m.quarter), pc: num(m.home_final_score), pt: num(m.visitor_final_score), qc: q("hs"), qt: q("vs"), g: m.number ?? null }, box: st === "2" && pieno ? b : null, boxLive: pieno ? b : null, foto };
}

// partite recenti di un giocatore come righe compatte (il file resta leggero per il server)
export const CAMPI_LOG = ["d", "a", "f", "r", "sc", "mn", "pt", "rb", "as", "tp", "tpa", "st", "bl", "tv", "fl", "fg", "fga"];
export const apriLog = (l) => l.map((r) => { const o = Object.fromEntries(CAMPI_LOG.map((k, i) => [k, r[i]])); o.f = !!o.f; return o; });
const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), r1 = (x) => Math.round(x * 100) / 100;
const CDN_LBA = "https://lba-media.s3.eu-south-1.amazonaws.com/";
const urlImg = (l, k) => (!k ? null : /^https:/.test(k) ? k : l === "LBA" && /^[A-Za-z0-9]+$/.test(k) ? CDN_LBA + "variants/" + k + "/thumb" : null);

// Il file che legge l'app: squadre, medie, forma, calendario di tutta la stagione e i tabellini delle ultimi 8 giorni
export function costruisciFile(lega, anno, gare0, box, foto = {}, ora = Date.now()) {
  const L = lega === "EL" ? "E" : "L", sig = (x) => L + x, gid = (g) => idGara(lega, lega === "EL" ? anno * 1000 + +g.cod : g.id), pid = (n) => idGioc(lega, n);
  const gare = [...gare0].sort((a, b) => (a.iso < b.iso ? -1 : 1)), squadre = {}, tm = {}, P = {}, partite = [], tab = {};
  for (const g of gare) {
    for (const [s, n, lg] of [[g.c, g.nc, g.lc], [g.t, g.nt, g.lt]]) { const [b, c] = lega === "EL" ? NOMI_EL[s] || [n, "#4a5060"] : chiaveClub(n).slice(1); squadre[sig(s)] = { n, b, c, l: urlImg(lega, lg) || (squadre[sig(s)] || {}).l || null }; }
    const id = gid(g); partite.push([id, sig(g.c), sig(g.t), g.iso, g.fin ? 1 : 0, g.fin ? g.pc : null, g.fin ? g.pt : null, g.qc, g.qt, g.g]);
    if (!g.fin) continue;
    for (const [s, casa, pf, pa] of [[g.c, 1, g.pc, g.pt], [g.t, 0, g.pt, g.pc]]) (tm[sig(s)] ||= []).push({ id, casa, pf, pa });
    const b = box[g.id]; if (!b) continue;
    if (ora - Date.parse(g.iso) < 8 * 86400e3) tab[id] = b;
    for (const [s, avv, casa, righe] of [[g.c, g.t, 1, b.c], [g.t, g.c, 0, b.t]]) {
      const visti = new Set(righe.filter((r) => r[1] > 0).map((r) => r[0]));
      for (const q of Object.values(P)) if (q.sq === sig(s) && !visti.has(q.n)) q.salt++; // partite di fila saltate: qui non c'è un elenco infortuni
      for (const r of righe) { if (!(r[1] > 0)) continue; const q = (P[r[0]] ||= { n: r[0], g: [] }); q.sq = sig(s); q.nome = r[14]; q.nr = r[13]; q.salt = 0; q.g.push({ d: g.iso.slice(0, 10), a: sig(avv), f: !casa, r: (casa ? g.pc > g.pt : g.pt > g.pc) ? "W" : "L", sc: `${casa ? g.pc : g.pt}-${casa ? g.pt : g.pc}`, mn: r[1], pt: r[2], rb: r[3], as: r[4], ti: r[5], tp: r[6], tpa: r[7], st: r[8], bl: r[9], tv: r[10], fl: r[11], fg: r[15], fga: r[16] }); }
    }
  }
  const teams = {}, fsq = {}, giocatori = [], forma = {};
  for (const [s, l] of Object.entries(tm)) {
    // poche partite: la media si avvicina a quella del campionato (3 partite "finte")
    teams[s] = { pf: l.map((x) => x.pf), pa: l.map((x) => x.pa) };
    const u = l.slice(-10), c = u.filter((x) => x.casa), t = u.filter((x) => !x.casa), m = (a, k) => r1(media(a.map((x) => x[k])));
    fsq[s] = { n: u.length, pf: m(u, "pf"), pa: m(u, "pa"), nc: c.length, pfc: m(c, "pf"), pac: m(c, "pa"), nt: t.length, pft: m(t, "pf"), pat: m(t, "pa"), v: u.filter((x) => x.pf > x.pa).length };
  }
  const tutti = Object.values(teams).flatMap((t) => t.pf), mL = media(tutti) || 82;
  for (const s of Object.keys(squadre)) { const t = teams[s] || { pf: [], pa: [] }, n = t.pf.length; teams[s] = { pf: r1((t.pf.reduce((a, b) => a + b, 0) + 3 * mL) / (n + 3)), pa: r1((t.pa.reduce((a, b) => a + b, 0) + 3 * mL) / (n + 3)), n }; }
  for (const q of Object.values(P)) {
    const m = (k) => r1(media(q.g.map((x) => x[k]))), id = pid(q.n), u = q.g.slice(-10).reverse();
    giocatori.push({ nome: q.nome, pid: id, nr: q.nr || null, sq: q.sq, min: m("mn"), pts: m("pt"), reb: m("rb"), ast: m("as"), gp: q.g.length, gs: q.g.filter((x) => x.ti).length, salt: q.salt, foto: urlImg(lega, foto[q.n]) });
    forma[id] = { pts: u.map((x) => x.pt), reb: u.map((x) => x.rb), ast: u.map((x) => x.as), min: u.map((x) => x.mn), log: [...q.g].reverse().slice(0, 12).map((x) => CAMPI_LOG.map((k) => (k === "f" ? +x.f : x[k]))) };
  }
  return { v: 1, lega, anno, agg: new Date(ora).toISOString(), squadre, teams, fsq, giocatori, forma, partite, tab };
}
