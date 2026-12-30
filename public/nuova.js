// NBA Schedine - nuova.js: grafica «Nuova» (prova: si accende dal riquadro in Home o da Impostazioni > Aspetto > Grafica)
"use strict";
const grafNuova = () => ls.get("aspetto", {}).grafica === "nuova";
function scegliGrafica(v) { ls.set("aspetto", { tema: "scuro", testo: "normale", ...ls.get("aspetto", {}), grafica: v }); applicaAspetto(); route("dolce"); }
function avvisoGrafica() {
  const st = ls.get("provaNuova", 0); // 0 mai vista, 1 in prova, 2 deciso
  if (st === 2 || (st === 1 && !grafNuova())) return "";
  return grafNuova() ? `<div class="card nvav"><span><b>Stai provando la grafica nuova</b></span><button class="btn" data-graf="tieni">Tieni questa</button><button class="btn" data-graf="via">Torna a prima</button></div>`
    : `<div class="card nvav"><span><b>C'è una grafica nuova da provare</b><br><span class="s">Puoi tornare indietro quando vuoi</span></span><button class="btn" data-graf="prova">Provala</button><button class="btn" data-graf="no">Non ora</button></div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-graf]"); if (!b) return; const k = b.dataset.graf;
  if (k === "prova") { ls.set("graficaPrima", ls.get("aspetto", {}).grafica || "classica"); ls.set("provaNuova", 1); scegliGrafica("nuova"); }
  else if (k === "via") { ls.set("provaNuova", 2); scegliGrafica(ls.get("graficaPrima", "classica")); }
  else { ls.set("provaNuova", 2); route("dolce"); }
});

const NV_U = { Punti: "punti", Rimbalzi: "rimbalzi", Assist: "assist", Squadra: "punti", Totale: "totale", Vincente: "vince" };
// una giocata per riga: chi, la linea nel riquadro, la probabilità, +. Toccando: ultime partite con i numeri e il perché
function rigaNuova(D, p, x) {
  const m = /^(.*?) ?(over|under) ([\d.]+)/i.exec(x.testo || ""), nome = x.tipo === "Vincente" ? T(D, x.squadra).b : x.tipo === "Totale" ? "Punti totali" : m ? m[1] : x.testo;
  const pl = x.pid ? p.giocatori.find((q) => q.pid === x.pid) : null, vis = x.pid ? foto(x.pid, 40) : x.squadra ? logo(x.squadra, 36) : `<i class="ti ti-ball-basketball" style="font-size:28px;color:var(--mut)"></i>`;
  const sotto = x.tipo === "Vincente" ? `scarto previsto ${esc(String(x.stima).replace("+", "").replace(".", ","))}` : `stima ${esc(String(x.stima).replace(".", ","))}`;
  let det = ""; try { det = (pl ? graficoPick(pl, x) : "") + quotaRow(x) + perche(x); } catch {}
  return `<details class="nvr"><summary><span class="fo">${vis}</span><span><span class="nm">${esc(nome)}</span><br><span class="s">${sotto}</span></span><span class="ln">${m ? `<b>${m[3].replace(".", ",")}</b><span>${m[2] === "under" ? "under" : "over"} ${x.pid ? { Punti: "pt", Rimbalzi: "rimb.", Assist: "ass." }[x.tipo] : ""}</span>` : `<b>${x.squadra === p.casa ? 1 : 2}</b><span>vince</span>`}</span><span class="pr" style="color:${colEsito(x, "inherit")}">${segnoEsito(x)}${pct(x.prob)}</span>${addBtn(x)}</summary><div class="dt2">${det}</div></details>`;
}
// prima cosa che si vede aprendo una partita: cosa giocare, in quest'ordine
function daGiocare(D, p, picks) {
  const ord = [...picks].sort((a, b) => b.prob - a.prob), pre = p.stato === "pre", visti = new Set(), gioc = [], per = {};
  for (const x of ord) { if (!x.pid || visti.has(x.pid) || (pre && (x.dubbio || x.rischio)) || (per[x.tipo] || 0) >= 2) continue; visti.add(x.pid); per[x.tipo] = (per[x.tipo] || 0) + 1; gioc.push(x); if (gioc.length === 4) break; }
  const sq = ["Vincente", "Totale", "Squadra"].map((t) => ord.find((x) => x.tipo === t)).filter(Boolean), lista = (l) => `<div class="nvl">${l.map((x) => rigaNuova(D, p, x)).join("")}</div>`;
  let h = gioc.length ? `<h2>Giocatori</h2>` + lista(gioc) : `<div class="vuoto">Nessun giocatore convince per questa partita. Guarda le giocate sulle squadre qui sotto.</div>`;
  if (sq.length) h += `<h2>Squadre</h2>` + lista(sq);
  if (pre) h += comboRiga(D, p);
  return h + `<div class="cap">Tocca una riga per le ultime partite e il perché. Sono stime, non certezze.</div>`;
}
{
  const _sp = schedaPartita;
  schedaPartita = function (D, p, topPick, cliccabile) {
    if (!grafNuova()) return _sp(D, p, topPick, cliccabile);
    const pc = Math.round(p.r.pw * 100), c = T(D, p.casa), t = T(D, p.trasf), [cc, ct] = typeof coloriSfida === "function" ? coloriSfida(D, p) : [c.c, t.c], pre = p.stato === "pre";
    if (!cliccabile) {
      const lato = (ab, x, v) => `<a href="#/squadra/${esc(ab)}">${logo(ab, 40)}<span style="min-width:0"><b>${esc(x.b)}</b><em>${v}</em></span></a>`;
      return `<div data-gid="${p.id}" data-st="${p.stato}"><div class="nvt">${lato(p.casa, c, pre ? pc + "%" : p.ptCasa ?? 0)}<div class="nvo"><b>${pre ? esc(String(p.ora).slice(-5)) : p.stato === "in" ? "Live" : "Finale"}</b><div class="s">${pre ? `attesi ${p.r.totale.toFixed(0)}` : p.stato === "in" ? esc(p.dettaglio) : `attesi ${p.r.ptCasa.toFixed(0)}-${p.r.ptTr.toFixed(0)}`}</div>${pre ? campana(p.id) : ""}</div>${lato(p.trasf, t, pre ? 100 - pc + "%" : p.ptTr ?? 0)}</div><div class="nvb"><i style="width:${pc}%;background:${cc}"></i><i style="flex:1;background:${ct}"></i></div></div>`;
    }
    if (!pre) return _sp(D, p, topPick, cliccabile);
    const riga = (ab, x, v, fv) => `<div class="tq${fv ? " fv" : ""}">${logo(ab, 26)}<b>${esc(x.b)}</b><em>${v}%</em></div>`;
    // la giocata in vista: un giocatore, se ce n'è uno affidabile; altrimenti la migliore della partita
    const g = (D.picks || []).filter((x) => x.g === p.id && x.pid && !x.dubbio && !x.rischio).sort((a, b) => b.prob - a.prob)[0] || topPick;
    return `<a class="card nvg" href="#/partita/${p.id}" data-gid="${p.id}" data-st="pre"><div class="r1"><div>${riga(p.casa, c, pc, pc >= 50)}${riga(p.trasf, t, 100 - pc, pc < 50)}</div><div class="or">${esc(String(p.ora).slice(-5))}</div></div>${g ? `<div class="r2"><b>${esc(g.testo.replace(".", ","))}</b><b style="font-size:15px">${pct(g.prob)}</b>${addBtn(g)}</div>` : ""}</a>`;
  };
}
