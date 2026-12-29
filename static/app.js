"use strict";
/* Gli anni sono "astronomici": 1 a.C. = 0, 44 a.C. = -43. */

const $ = (s, el = document) => el.querySelector(s);
const crea = (tag, classe = "", testo) => {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (testo !== undefined) n.textContent = testo;
  return n;
};
const limita = (v, a, b) => Math.min(b, Math.max(a, v));
const nf = new Intl.NumberFormat("it-IT", { useGrouping: "always" });
const nf1 = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3 });

/* ------------------------------------------------------------------ date */
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const romano = n => {
  let s = "";
  for (const [v, r] of [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (n >= v) { s += r; n -= v; }
  return s;
};
function testoAnno(a) {
  if (a > 0) return String(a);
  const n = 1 - a;
  return (n >= 10000 ? nf.format(n) : n) + " a.C.";
}
function anniFa(a) {
  const n = Math.round(-a / 100) * 100;
  if (n >= 1e9) return `circa ${nf1.format(n / 1e9)} miliardi di anni fa`;
  if (n >= 1e6) return `circa ${nf1.format(n / 1e6)} milioni di anni fa`;
  return `circa ${nf.format(n)} anni fa`;
}
/* estremo di una finestra molto ampia: "20,1 mln di anni fa" */
const estremo = a => a <= -1e5 ? `${nf1.format(+(-a / 1e6).toPrecision(4))} mln di anni fa` : testoAnno(a);
function testoData(data, prec) {
  const [a, m, g] = data.split("/").map(Number);
  if (a <= -100000) return anniFa(a);
  if (prec >= 11) return `${g === 1 ? "1º" : g} ${MESI[m - 1]} ${testoAnno(a)}`;
  if (prec === 10) return `${MESI[m - 1]} ${testoAnno(a)}`;
  if (prec === 9) return testoAnno(a);
  if (prec === 8) return a > 0 ? `anni ${Math.floor(a / 10) * 10}` : `circa ${testoAnno(a)}`;
  const ac = a <= 0 ? " a.C." : "", v = a > 0 ? a : 1 - a;
  if (prec === 7 && v <= 3000) return `${romano(Math.ceil(v / 100))} secolo${ac}`;
  if (prec === 6 && v < 12000) return `${romano(Math.ceil(v / 1000))} millennio${ac}`;
  return "circa " + testoAnno(a);
}
function quando(e) {
  const inizio = testoData(e.data, e.prec);
  return e.dataFine ? `${inizio} – ${testoData(e.dataFine, e.precFine)}` : inizio;
}
const VERBI = { nascita: "nascita", morte: "morte", scoperta: "scoperta", lancio: "lancio", fondazione: "fondazione", comparsa: "comparsa", creazione: "opera", pubblicazione: "opera" };
/* parola che accompagna la data: "1876 · invenzione" */
function verbo(e) {
  if (e.verbo === "scoperta" && e.materie.includes("tecnologia")) return "invenzione";
  if (e.verbo === "creazione" && !["arte", "letteratura", "musica", "cinema"].some(m => e.materie.includes(m))) return "creazione";
  return VERBI[e.verbo];
}
function quandoBreve(e) {
  let d;
  if (e.dataFine && e.prec >= 9 && e.precFine >= 9 && Number(e.data.split("/")[0]) > -100000) {
    const a = parseInt(e.data), b = parseInt(e.dataFine);
    d = a === b ? testoData(e.data, e.prec) : a > 0 ? `${a}–${b}` : `${testoAnno(a)} – ${testoAnno(b)}`;
  } else d = testoData(e.data, e.prec);
  const nota = e.tipo === "opera" && e.autore ? e.autore : verbo(e);
  return nota ? `${d} · ${nota}` : d;
}
/* "44 a.C.", "-44", "1789", "66 milioni di anni fa" -> anno astronomico */
function leggiAnno(t) {
  const m = t.trim().toLowerCase().match(/^(-?)\s*([\d.]+(?:,\d+)?)\s*(mila|milioni|mln|ma|miliardi|mld)?\s*(?:di\s+)?(?:anni\s+)?(a\.?\s?c\.?|d\.?\s?c\.?|fa)?$/);
  if (!m) return null;
  let n = Number(m[2].replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const unita = { mila: 1e3, milioni: 1e6, mln: 1e6, ma: 1e6, miliardi: 1e9, mld: 1e9 }[m[3]];
  n *= unita || 1;
  if (m[4] === "fa" || unita > 1e3) return n < 1e5 ? conf.annoMax - 1 - n : -n;
  return m[1] || (m[4] || "").startsWith("a") ? 1 - n : n;
}
/* "1927" -> tutto e solo quell'anno; "1927-2007", "dal 300 al 44 a.C.", "70-60 milioni di anni fa" -> quel periodo.
   Restituisce i confini della finestra: a è l'inizio dell'anno dopo l'ultimo. */
function leggiPeriodo(t) {
  t = t.trim().toLowerCase().replace(/^(?:dal|da|tra il|tra|fra il|fra)\s+(?=[-\d])/, "").replace(/\b(?:oggi|adesso)$/, conf.annoMax - 1);
  const nome = y => y <= -1e5 ? estremo(y) : testoAnno(Math.round(y));
  const nomi = (x, y) => (y <= -1e5 ? nome(x).replace(" mln di anni fa", "") : nome(x)) + " – " + nome(y) + (x <= 0 && y > 0 && y < 1000 ? " d.C." : "");
  const uno = leggiAnno(t);
  if (uno !== null) {
    if (uno < conf.annoMin || uno >= conf.annoMax) return null;
    if (uno >= -1e4) { const y = Math.floor(uno); return { da: y, a: y + 1, nome: testoAnno(y), nota: "anno" }; }
    // nella preistoria le date sono approssimate: un anno solo sarebbe sempre vuoto
    const largo = Math.min(-uno / 5, conf.finestraMax);
    return { da: uno - largo / 2, a: uno + largo / 2, nome: uno <= -1e5 ? anniFa(uno) : testoAnno(Math.round(uno)), nota: "e dintorni" };
  }
  const m = t.match(/^(-?[^-–—]+?)(?:\s*[-–—]\s*|\s+(?:fino al|fino a|al|a|e il|e)\s+)(-?\d.*)$/);
  if (!m) return null;
  let [, x, y] = m;
  const coda = y.match(/^-?[\d.,]+\s*([^\d.,\s].*)$/);
  if (coda && /^[\d.,\s]+$/.test(x)) x += " " + coda[1]; // "300-44 a.C.": vale per entrambi
  if (/^\d{4}$/.test(x) && /^\d\d$/.test(y) && y > x.slice(2)) y = x.slice(0, 2) + y; // "1914-18"
  let da = leggiAnno(x), a = leggiAnno(y);
  if (da === null || a === null) return null;
  if (da > a) [da, a] = [a, da];
  da = Math.max(da, conf.annoMin);
  a = Math.min(a, conf.annoMax - 1);
  if (da > a) return null;
  const p = { da, a: a > -1e5 ? a + 1 : a, nome: da === a ? nome(da) : nomi(da, a), nota: "periodo" };
  if (p.a - p.da > conf.finestraMax) { p.a = p.da + conf.finestraMax; p.nota = "i primi 20 milioni di anni"; }
  return p;
}

/* ------------------------------------------------------------------ stato */
const ERE = [
  ["Ignoto", -1e12, -13.8e9],
  ["Universo primordiale", -13.8e9, -4.6e9], ["Adeano", -4.6e9, -4.031e9], ["Archeano", -4.031e9, -2.5e9],
  ["Proterozoico", -2.5e9, -538.8e6], ["Cambriano", -538.8e6, -486.85e6], ["Ordoviciano", -486.85e6, -443.1e6],
  ["Siluriano", -443.1e6, -419.62e6], ["Devoniano", -419.62e6, -358.86e6], ["Carbonifero", -358.86e6, -298.9e6],
  ["Permiano", -298.9e6, -251.902e6], ["Triassico", -251.902e6, -201.4e6], ["Giurassico", -201.4e6, -143.1e6],
  ["Cretacico", -143.1e6, -66e6], ["Paleocene", -66e6, -56e6], ["Eocene", -56e6, -33.9e6], ["Oligocene", -33.9e6, -23.04e6],
  ["Miocene", -23.04e6, -5.333e6], ["Pliocene", -5.333e6, -2.58e6], ["Paleolitico", -2.58e6, -9700],
  ["Mesolitico e Neolitico", -9700, -3500], ["Età antica", -3500, 476], ["Medioevo", 476, 1492],
  ["Età moderna", 1492, 1789], ["Età contemporanea", 1789, 1e4]];

let conf;
const vista = { centro: 1776, ampiezza: 500 };
/* voci spuntate = mostrate; all'avvio sono tutte spuntate tranne nascite e morti */
const filtri = { materie: new Set(), paesi: new Set(), continenti: new Set(), tipi: new Set(["evento", "periodo", "scoperta", "opera"]) };
const TIPI_INIZIALI = "evento,periodo,scoperta,opera";
const tutte = { materie: [], paesi: [], continenti: [], tipi: [] };
const filtrato = k => filtri[k].size < tutte[k].length;
let dati = [], inCorso = [], totale = 0, approfonditi = new Set();
const ricorda = (chiave, valore) => { try { localStorage.setItem(chiave, JSON.stringify(valore)); } catch { /* memoria piena o bloccata */ } };
const ricordato = (chiave, altrimenti) => { try { return JSON.parse(localStorage.getItem(chiave)) || altrimenti; } catch { return altrimenti; } };
let lista = ricordato("lista", []);
/* materie e tipi che l'utente vuole sopra ("su") o sotto ("giu") la linea. "altri" è il lato di tutto il resto:
   l'opposto dell'ultima scelta. Senza scelte manca, e ogni avvenimento va dove c'è posto. */
const posizioni = { materie: {}, tipi: {}, ...ricordato("posizioni", {}) };

const scena = $("#scena"), boxEventi = $("#eventi"), boxAste = $("#aste"), boxPunti = $("#puntini");
let W = 0, H = 0;
const X = anno => (anno - vista.centro) / vista.ampiezza * W + W / 2;
const annoA = x => vista.centro + (x - W / 2) / W * vista.ampiezza;
const inizioVista = () => vista.centro - vista.ampiezza / 2;
const fineVista = () => vista.centro + vista.ampiezza / 2;

/* i filtri per Archivio: un gruppo con tutte le voci spuntate non filtra */
const filtriScelti = () => ({ tipi: filtri.tipi,
  ...Object.fromEntries(["materie", "paesi", "continenti"].filter(filtrato).map(k => [k, filtri[k]])) });

/* ------------------------------------------------------- solo la mia lista */
let soloLista = false, vistaPrima = null;
const fineDi = e => e.fine || e.anno;
const listaTra = (da, a) => lista.filter(e => fineDi(e) >= da && e.anno <= a);
function mostraSoloLista(si) {
  if (si === soloLista) return;
  soloLista = si;
  $("#solo-lista").textContent = si ? "Mostra tutto" : "Mostra solo lista";
  $("[data-finestra=lista] span").textContent = si ? "Solo la mia lista" : "La mia lista";
  chiudiScheda();
  cercato = null;
  corsie.clear();
  if (si) {
    // se qualche avvenimento della lista è fuori dalla finestra, la si allarga per vederli tutti
    const da = Math.min(...lista.map(e => e.anno)), a = Math.max(...lista.map(fineDi));
    if (da < inizioVista() || a > fineVista()) {
      const ampiezza = limita((a - da) * 1.3, 10, conf.finestraMax), prima = { ...mira() };
      const centro = Math.min((a - da) * 1.3 > conf.finestraMax ? a - ampiezza * .4 : (da + a) / 2, conf.annoMax - ampiezza * .49);
      vistaPrima = { prima, centro, ampiezza };
      return animaA(centro, ampiezza);
    }
  } else if (vistaPrima) { // chi non si è mosso nel frattempo ritrova il periodo di prima
    const { prima, centro, ampiezza } = vistaPrima, ora = mira();
    vistaPrima = null;
    if (Math.abs(ora.centro - centro) < ampiezza * .01 && Math.abs(ora.ampiezza / ampiezza - 1) < .01) return animaA(prima.centro, prima.ampiezza);
  }
  carica();
}
$("#solo-lista").onclick = () => mostraSoloLista(!soloLista);

/* ------------------------------------------------- caricamento della vista */
let attesaCarica;
function vistaCambiata() {
  disegna();
  clearTimeout(attesaCarica);
  attesaCarica = setTimeout(carica, 130);
}
function carica() {
  const da = inizioVista(), a = fineVista();
  const d = soloLista ? { eventi: listaTra(da, a), inCorso: listaTra(da, a).filter(e => e.anno < da), totale: listaTra(da, a).length, cercabile, approfonditi: [] }
    : Archivio.eventi(filtriScelti(), da, a);
  // un periodo che occupa un buon tratto della finestra ha un po' di precedenza sui singoli fatti
  const rilievo = e => e.peso * (e.tipo === "periodo" && e.fine - e.anno > (a - da) / 10 ? 1.8 : 1);
  dati = d.eventi.sort((x, y) => rilievo(y) - rilievo(x));
  if (cercato) dati = [cercato, ...dati.filter(x => x.id !== cercato.id)]; // ha la precedenza sullo spazio
  inCorso = d.inCorso;
  totale = d.totale;
  cercabile = d.cercabile;
  d.approfonditi.forEach(y => approfonditi.add(y));
  if (!liveAttivo) stato(Archivio.stato);
  caricato = true;
  history.replaceState(null, "", `#c=${+vista.centro.toFixed(2)}&s=${+vista.ampiezza.toFixed(2)}`);
  disegna();
  if (daAprire && !meta) requestAnimationFrame(apriCercato);
}
let caricato = false;
const stato = t => { $("#stato").textContent = t; };

/* Ricerca su Wikidata di altri avvenimenti, solo quando la si chiede. Fino a 3 anni si cerca
   anno per anno e una volta sola; sui periodi più lunghi ogni ricerca scende ai meno noti. */
let liveAttivo = false, cercabile = true;
const perAnno = () => vista.ampiezza <= 3 && inizioVista() >= -4999;
function anniDaCercare() {
  const anni = [];
  for (let y = Math.floor(inizioVista() + 1e-6); y < fineVista() - 1e-6; y++) if (y < conf.annoMax && !approfonditi.has(y)) anni.push(y);
  return anni;
}
function aggiornaRicerca(testo) {
  const b = $("#cerca-periodo"), nota = $("#nota-ricerca");
  if (liveAttivo) { if (testo) b.textContent = testo; return; }
  const finito = perAnno() && !anniDaCercare().length, ampio = !perAnno() && !cercabile;
  b.textContent = "Approfondisci questo periodo";
  b.disabled = finito || ampio || soloLista;
  nota.textContent = soloLista ? "Stai vedendo solo la tua lista." : finito ? "Hai già approfondito questo periodo." : ampio ? "Per approfondire riduci il periodo." : "";
}
$("#cerca-periodo").onclick = async () => {
  if (liveAttivo) return;
  const anni = perAnno() ? anniDaCercare() : null, da = inizioVista(), a = fineVista();
  let nuovi = 0, esito;
  liveAttivo = true;
  $("#cerca-periodo").disabled = true;
  stato("Cerco altri avvenimenti su Wikidata: può volerci fino a un minuto.");
  try {
    const { approfondisciAnno, approfondisciPeriodo } = await import("./wikidata.js"); // si scarica solo se serve
    if (anni) for (const [i, anno] of anni.entries()) {
      aggiornaRicerca(`Cerco nel ${testoAnno(anno)}…` + (anni.length > 1 ? ` (${i + 1} di ${anni.length})` : ""));
      nuovi += await approfondisciAnno(anno);
      approfonditi.add(anno);
      carica();
    } else {
      aggiornaRicerca("Cerco…");
      nuovi = await approfondisciPeriodo(da, a);
      carica();
    }
    esito = nuovi === 1 ? "1 avvenimento aggiunto." : nuovi ? `${nf.format(nuovi)} avvenimenti aggiunti.` : "Nessun altro avvenimento trovato.";
  } catch {
    esito = "Wikidata non risponde. Riprova tra poco.";
  }
  liveAttivo = false;
  aggiornaRicerca();
  stato(esito);
};

/* ---------------------------------------------------------------- disegno */
const penna = document.createElement("canvas").getContext("2d");
const larghezze = new Map();
function larghezza(e) {
  let w = larghezze.get(e.id);
  if (!w) {
    penna.font = `${grande(e) ? 19 : 15.5}px Constantia, "Iowan Old Style", Palatino, Georgia, serif`;
    const t = penna.measureText(e.titolo).width;
    penna.font = '12.5px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
    w = Math.ceil(Math.min(grande(e) ? 280 : 230, Math.max(t, penna.measureText(quandoBreve(e)).width)) + 21);
    larghezze.set(e.id, w);
  }
  return inLista(e) ? w + 18 : w;
}
const grande = e => e.peso >= 130;
const famiglia = e => "f-" + (conf.famigliaDi[e.materie[0]] || "societa");
const ALTO = 40, PASSO = 47, NASTRO = 27, FASCIA = 32, COL = 10;

let quadro = 0;
function disegna() { quadro ||= requestAnimationFrame(() => { quadro = 0; disegnaOra(); }); }

const nodi = { ev: new Map(), asta: new Map(), durata: new Map(), punto: new Map() };
/* lato scelto per un avvenimento: 0 sopra, 1 sotto, -1 indifferente (nessuna scelta fatta). Le materie filtrate contano per prime. */
function latoDi(e) {
  const p = [...e.materie].sort((a, b) => filtri.materie.has(b) - filtri.materie.has(a)).map(m => posizioni.materie[m]).find(Boolean)
    || posizioni.tipi[e.tipo] || posizioni.altri;
  return p ? +(p === "giu") : -1;
}
const corsie = new Map(); // id -> corsia precedente, perché le etichette non saltino
function nodo(tipo, id, fabbrica, usati) {
  let n = nodi[tipo].get(id);
  if (!n) nodi[tipo].set(id, n = fabbrica());
  usati.add(id);
  return n;
}
function pulisci(tipo, usati) {
  for (const [id, n] of nodi[tipo]) if (!usati.has(id)) { n.remove(); nodi[tipo].delete(id); }
}

function disegnaOra() {
  if (!conf) return;
  disegnaNastro();
  aggiornaComandi();
  const meta = H / 2;
  const base = scena.getBoundingClientRect();
  const ostacoli = [$("#comandi"), $("#lista")].filter(n => !n.hidden).map(n => {
    const r = n.getBoundingClientRect();
    return { x1: r.left - 10, x2: r.right + 10, y1: r.top - base.top - 6, y2: r.bottom - base.top };
  });
  const nCorsie = Math.max(1, Math.floor((meta - NASTRO - FASCIA - 6) / PASSO));
  const occupato = Array.from({ length: nCorsie * 2 }, () => []);
  const barre = occupato.map(() => []); // durata dei periodi, sul bordo inferiore della corsia
  const y = c => c % 2 ? meta + NASTRO + FASCIA + (c >> 1) * PASSO : meta - NASTRO - FASCIA - ALTO - (c >> 1) * PASSO;
  const libera = (c, x1, x2, b1, b2) => c < occupato.length
    && !(b2 > b1 && barre[c].some(b => b1 < b[1] + 4 && b2 > b[0] - 4))
    && !occupato[c].some(b => x1 < b[1] + 10 && x2 > b[0] - 10)
    && !ostacoli.some(o => x1 < o.x2 && x2 > o.x1 && y(c) < o.y2 && y(c) + ALTO > o.y1);

  const visibili = [], visti = new Set();
  for (const e of inCorso) if (e.anno < inizioVista() && e.fine > inizioVista()) { visibili.push([e, 1]); visti.add(e.id); }
  for (const e of dati) {
    const x = X(e.anno);
    if (x >= 0 && x <= W && !visti.has(e.id)) visibili.push([e, x]);
  }
  const uEv = new Set(), uAsta = new Set(), uDur = new Set(), uPunto = new Set(), colonne = new Map();
  for (const [e, x] of visibili) {
    const w = larghezza(e);
    let sinistra = x + w > W - 4, x1 = sinistra ? x - w : x, x2 = x1 + w;
    const lato = latoDi(e), xf = e.fine ? limita(X(e.fine), 0, W) : x, barra = xf - x > 3;
    const b1 = barra ? x : 0, b2 = barra ? xf : 0;
    let corsia = -1;
    if (x1 >= 0) {
      const prima = corsie.get(e.id);
      if (prima !== undefined && libera(prima, x1, x2, b1, b2)) corsia = prima;
      else for (let i = 0; i < occupato.length; i++) {
        const c = e.id % 2 ? i ^ 1 : i;
        if (lato >= 0 && c % 2 !== lato) continue;
        if (libera(c, x1, x2, b1, b2)) { corsia = c; break; }
      }
    }
    if (corsia < 0 && soloLista) { // gli avvenimenti della lista sono pochi: pur di leggerne il titolo si gira l'etichetta o si cambia lato
      const versi = [[x, false], [x - w, true]].filter(([da]) => da >= 0 && da + w <= W);
      const cerca = l => { for (const [da, sin] of versi) for (let c = 0; c < occupato.length; c++)
        if ((l < 0 || c % 2 === l) && libera(c, da, da + w, b1, b2)) { corsia = c; sinistra = sin; x1 = da; x2 = da + w; return; } };
      cerca(lato);
      if (corsia < 0) cerca(-1);
    }
    if (corsia < 0) { // niente spazio: diventa un punto accanto al nastro
      corsie.delete(e.id);
      const col = Math.round(x / COL);
      if (!colonne.has(col)) colonne.set(col, [0, 0]);
      const n = colonne.get(col), giu = lato >= 0 ? lato : +(n[1] < n[0]);
      if (n[giu] >= 3) continue;
      const p = nodo("punto", e.id, () => nuovoEvento(e, "punto"), uPunto);
      const dy = 4 + n[giu]++ * 9;
      p.style.transform = `translate(${col * COL - 4.5}px,${giu ? meta + NASTRO + dy : meta - NASTRO - dy - 9}px)`;
      continue;
    }
    corsie.set(e.id, corsia);
    occupato[corsia].push([x1, x2]);
    const n = nodo("ev", e.id, () => nuovoEvento(e, "ev"), uEv);
    n.classList.toggle("sinistra", sinistra);
    n.style.width = w + "px";
    n.style.transform = `translate(${x1}px,${y(corsia)}px)`;
    const asta = nodo("asta", e.id, () => boxAste.appendChild(crea("div", "asta " + famiglia(e))), uAsta);
    const sotto = corsia % 2;
    const y1 = sotto ? meta + NASTRO : y(corsia);
    asta.style.height = (sotto ? y(corsia) + ALTO - y1 : meta - NASTRO - y1) + "px";
    asta.style.transform = `translate(${sinistra ? x - 1 : x}px,${y1}px)`;
    if (barra) {
      barre[corsia].push([x, xf]);
      const d = nodo("durata", e.id, () => boxAste.appendChild(crea("div", "durata " + famiglia(e))), uDur);
      d.style.width = xf - x + "px";
      d.style.transform = `translate(${x}px,${y(corsia) + ALTO}px)`;
      d.classList.toggle("finisce", xf < W);
    }
  }
  for (const id of corsie.keys()) if (!uEv.has(id)) corsie.delete(id);
  pulisci("ev", uEv); pulisci("asta", uAsta); pulisci("durata", uDur); pulisci("punto", uPunto);

  const nessuno = caricato && !totale && !inCorso.length && !visibili.length;
  $("#vuoto").hidden = !nessuno;
  if (nessuno) $("#vuoto p").textContent = soloLista ? "Nessun avvenimento della tua lista nel periodo visualizzato." : haFiltri()
    ? "Nessun avvenimento con questi filtri nel periodo visualizzato."
    : "Nessun avvenimento documentato in questo periodo.";
  const mostrati = uEv.size + uPunto.size;
  $("#apri-elenco").textContent = totale ? `Elenco (${nf.format(totale)})` : "";
  $("#apri-elenco").title = `Sulla linea ${nf.format(mostrati)} di ${nf.format(totale)}: i più noti per ogni tratto`;
  $("#apri-elenco").hidden = !totale;
}

function nuovoEvento(e, classe) {
  const n = crea("button", `${classe} ${famiglia(e)}`);
  n.type = "button";
  if (classe === "ev") {
    n.append(crea("span", "t", e.titolo), crea("span", "d", quandoBreve(e)));
    if (grande(e)) n.classList.add("grande");
    if (e.prec < 9) n.classList.add("incerto");
  } else n.setAttribute("aria-label", `${e.titolo}, ${quandoBreve(e)}`);
  n.classList.toggle("scelto", inLista(e));
  n._ev = e;
  (classe === "ev" ? boxEventi : boxPunti).append(n);
  return n;
}

const PASSI = [1, 2, 5];
function passoTacche(minPx) {
  const minimo = vista.ampiezza / W * minPx;
  for (let k = 1; ; k *= 10) for (const p of PASSI) if (p * k >= minimo) return p * k;
}
function disegnaNastro() {
  const a = inizioVista(), b = fineVista(), ere = $("#ere"), tacche = $("#tacche");
  const pezzi = [];
  ERE.forEach(([nome, da, fino], i) => {
    if (fino <= a || da >= b) return;
    const x1 = Math.max(-2, X(da)), x2 = Math.min(W + 2, X(fino));
    const n = crea("div", i ? "era" : "era ignoto");
    n.style.cssText = `left:${x1}px;width:${x2 - x1}px;${i ? `background:var(--tinta${(i - 1) % 5})` : ""}`;
    const s = crea("span", "", nome);
    s.style.left = "7px";
    n.append(s);
    pezzi.push(n);
  });
  ere.replaceChildren(...pezzi);

  const t = [];
  const tacca = (x, testo, minore) => {
    const n = crea("div", minore ? "tacca min" : "tacca");
    n.style.transform = `translateX(${x}px)`;
    if (testo) n.append(crea("b", "", testo));
    t.push(n);
  };
  const lontano = Math.abs(vista.centro) >= 1e5;
  const passo = passoTacche(lontano ? 175 : a < 0 ? 105 : 66);
  // Le etichette cadono su anni tondi anche prima di Cristo: N a.C. sta a 1 - N.
  const pos = k => k < 0 ? k + 1 : k === 0 ? 1 : k;
  for (let k = Math.floor((a - 1) / passo) * passo; pos(k) <= b; k += passo) {
    if (k === 0 && passo === 1) continue; // l'anno zero non esiste
    tacca(X(pos(k)), k === 0 ? "1 d.C." : k <= -1e6 && passo >= 1000 ? nf1.format(-k / 1e6) + " mln a.C." : testoAnno(pos(k)));
  }
  const pxAnno = W / vista.ampiezza;
  if (pxAnno > 190) {
    const ogni = pxAnno > 420 ? 1 : 3;
    for (let y = Math.floor(a); y <= b; y++) for (let m = ogni; m < 12; m += ogni) {
      const x = X(y + m / 12);
      if (x > 0 && x < W) tacca(x, m === ogni && ogni === 1 && pxAnno < 1100 ? "" : MESI[m].slice(0, 3), true);
    }
  } else {
    const fine = passo >= 10 ? passo / 10 : passo === 5 ? 1 : 0;
    if (fine) for (let k = Math.floor((a - 1) / fine) * fine; pos(k) <= b; k += fine)
      if (Math.round(k / fine) % Math.round(passo / fine)) tacca(X(pos(k)), "", true);
  }
  tacche.replaceChildren(...t);
}

/* --------------------------------------------------------- zoom e scorrimento */
const LOGMAX = Math.log(2e7);
function imposta(centro, ampiezza, daCursore) {
  vista.ampiezza = limita(ampiezza, conf.finestraMin, conf.finestraMax);
  // a destra ci si ferma poco dopo oggi
  vista.centro = limita(centro, conf.annoMin, conf.annoMax - vista.ampiezza * .49);
  vistaCambiata();
}
function zoom(fattore, x = W / 2) {
  const fermo = annoA(x), nuova = limita(vista.ampiezza * fattore, conf.finestraMin, conf.finestraMax);
  imposta(fermo - (x - W / 2) / W * nuova, nuova);
}
let animazione = 0, meta = null; // meta: dove porta l'animazione in corso
const mira = () => meta || vista;
function ferma() { cancelAnimationFrame(animazione); meta = null; }
function animaA(centro, ampiezza = mira().ampiezza) {
  ferma();
  chiudiScheda();
  ampiezza = limita(ampiezza, conf.finestraMin, conf.finestraMax);
  const c0 = vista.centro, s0 = vista.ampiezza, t0 = performance.now();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden || Math.abs(centro - c0) > 6 * Math.max(s0, ampiezza))
    return imposta(centro, ampiezza);
  meta = { centro, ampiezza };
  const passo = t => {
    const k = limita((t - t0) / 380, 0, 1), f = 1 - (1 - k) ** 3;
    imposta(c0 + (centro - c0) * f, s0 * (ampiezza / s0) ** f);
    if (k < 1) animazione = requestAnimationFrame(passo);
    else meta = null;
  };
  animazione = requestAnimationFrame(passo);
}
function aggiornaComandi() {
  const a = Math.floor(inizioVista() + 1e-6), b = Math.max(a, Math.min(conf.annoMax - 1, Math.floor(fineVista() - 1e-6)));
  const t = a <= -1e5 ? (estremo(a) === estremo(b) ? anniFa(Math.round(vista.centro)).replace(/^c/, "C")
    : `${estremo(a).replace(b <= -1e5 ? " mln di anni fa" : "", "")} – ${estremo(b)}`)
    : a === b ? testoAnno(a) : `${testoAnno(a)} – ${testoAnno(b)}`;
  $("#intervallo").textContent = $("#att-intervallo").textContent = t;
  $("#intervallo").classList.toggle("lungo", t.length > 26);
  aggiornaRicerca();
  const cur = $("#cursore"), n = $("#anni");
  if (document.activeElement !== n) n.value = Math.round(vista.ampiezza);
  $("#anni-nome").textContent = Math.round(vista.ampiezza) === 1 ? "anno" : "anni";
  if (!cur.matches(":active")) cur.value = 1000 - Math.log(vista.ampiezza) / LOGMAX * 1000;
  cur.setAttribute("aria-valuetext", `${Math.round(vista.ampiezza)} anni`);
}

scena.addEventListener("wheel", e => {
  e.preventDefault();
  ferma();
  chiudiScheda();
  const unita = e.deltaMode === 1 ? 30 : 1;
  const orizz = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))
    imposta(vista.centro + orizz * unita / W * vista.ampiezza, vista.ampiezza);
  else zoom(Math.exp(limita(e.deltaY * unita, -240, 240) * .0018), e.clientX);
}, { passive: false });

const dita = new Map();
let trascinato = false, partenza = null;
scena.addEventListener("pointerdown", e => {
  if (e.button) return;
  ferma();
  dita.set(e.pointerId, e.clientX);
  if (dita.size === 1) { trascinato = false; partenza = e.clientX; }
});
window.addEventListener("pointermove", e => {
  if (!dita.has(e.pointerId)) return;
  const prima = [...dita.values()];
  if (!trascinato && dita.size === 1 && Math.abs(e.clientX - partenza) < 5) return;
  if (!trascinato) { trascinato = true; scena.classList.add("trascina"); chiudiScheda(); }
  dita.set(e.pointerId, e.clientX);
  const ora = [...dita.values()];
  if (ora.length === 1) imposta(vista.centro - (ora[0] - prima[0]) / W * vista.ampiezza, vista.ampiezza);
  else {
    const d0 = Math.max(20, Math.abs(prima[0] - prima[1])), d1 = Math.max(20, Math.abs(ora[0] - ora[1]));
    zoom(d0 / d1, (ora[0] + ora[1]) / 2);
  }
});
const lascia = e => { dita.delete(e.pointerId); if (!dita.size) scena.classList.remove("trascina"); };
window.addEventListener("pointerup", lascia);
window.addEventListener("pointercancel", lascia);

scena.addEventListener("keydown", e => {
  const passi = { ArrowLeft: -.15, ArrowRight: .15, PageUp: -.9, PageDown: .9 };
  if (e.key in passi) animaA(mira().centro + passi[e.key] * mira().ampiezza);
  else if (e.key === "+" || e.key === "=") animaA(mira().centro, mira().ampiezza / 1.6);
  else if (e.key === "-") animaA(mira().centro, mira().ampiezza * 1.6);
  else return;
  e.preventDefault();
});
$("#stringi").onclick = () => animaA(mira().centro, mira().ampiezza / 2);
$("#allarga").onclick = () => animaA(mira().centro, mira().ampiezza * 2);
$("#cursore").oninput = e => { ferma(); imposta(vista.centro, Math.exp((1000 - e.target.value) / 1000 * LOGMAX)); };
$("#anni").onchange = e => {
  const n = limita(e.target.value === "" ? vista.ampiezza : Math.round(Number(e.target.value)), conf.finestraMin, conf.finestraMax);
  e.target.value = n;
  animaA(vista.centro, n);
};
document.addEventListener("click", async e => {
  const verso = e.target.closest?.("[data-verso]")?.dataset.verso;
  if (!verso) return;
  const anno = verso < 0 ? inizioVista() : fineVista();
  try {
    const evento = soloLista ? (verso < 0 ? lista.findLast(e => e.anno < anno) : lista.find(e => e.anno > anno))
      : await Archivio.vicino(filtriScelti(), anno, Number(verso));
    if (evento) animaA(evento.anno);
    else stato(verso < 0 ? "Non c'è nulla di precedente." : "Non c'è nulla di successivo.");
  } catch (err) { stato(err.message); }
});

/* ------------------------------------------------------------------ scheda */
const scheda = $("#scheda");
let aperto = null, bloccata = false, tApri, tChiudi;
const schede = new Map();

function evidenzia(id, si) {
  for (const t of ["ev", "asta", "punto"]) nodi[t].get(id)?.classList.toggle("su", si);
}
function chiudiScheda() {
  clearTimeout(tApri); clearTimeout(tChiudi);
  if (aperto) evidenzia(aperto.id, false);
  aperto = null; bloccata = false; scheda.hidden = true;
}
/* Introduzioni e immagini si chiedono a Wikipedia dal browser, una richiesta per lingua anche per più avvenimenti:
   ne accetta 200 al minuto. Se ne arrivano troppe dice quanto aspettare, e si aspetta. */
let fermiFino = 0;
async function leggiSchede(eventi) {
  const lingue = { it: new Map(), en: new Map() };
  for (const e of eventi) {
    if (schede.has(e.id)) continue;
    const titolo = decodeURIComponent((e.it || e.en).split("/wiki/")[1]).replaceAll("_", " "), m = lingue[e.it ? "it" : "en"];
    m.set(titolo, [...m.get(titolo) || [], e.id]);
  }
  await Promise.all(Object.entries(lingue).filter(([, m]) => m.size).map(async ([lingua, m]) => {
    if (Date.now() < fermiFino) return;
    try {
      const r = await fetch(`https://${lingua}.wikipedia.org/w/api.php?` + new URLSearchParams({
        action: "query", format: "json", formatversion: 2, origin: "*", redirects: 1, maxage: 86400, smaxage: 86400,
        prop: "extracts|pageimages", exintro: 1, explaintext: 1, exlimit: 20, piprop: "thumbnail", pithumbsize: 330, pilimit: 20,
        titles: [...m.keys()].join("|") }), { signal: AbortSignal.timeout(10000) });
      if (r.status === 429 || r.status === 503) fermiFino = Date.now() + (+r.headers.get("retry-after") || 60) * 1000;
      if (!r.ok) return;
      const { query } = await r.json();
      const nuovo = Object.fromEntries([...query.normalized || [], ...query.redirects || []].map(x => [x.from, x.to]));
      const pagine = new Map(query.pages.map(p => [p.title, p]));
      for (const [titolo, ids] of m) {
        const t = nuovo[titolo] || titolo, p = pagine.get(nuovo[t] || t);
        if (p && !p.missing) ids.forEach(id => schede.set(id, { testo: riassunto(p.extract || ""), img: p.thumbnail?.source }));
      }
    } catch { /* senza Wikipedia restano titolo, date e descrizione */ }
  }));
}
/* l'inizio di un'introduzione, tagliato alla fine di una frase */
function riassunto(t, massimo = 900) {
  t = t.replace(/\(\s*[,;]?\s*\)/g, "").replace(/\s+/g, " ").trim();
  if (t.length <= massimo) return t;
  const fine = t.lastIndexOf(". ", massimo);
  return fine > 200 ? t.slice(0, fine + 1) : t.slice(0, t.lastIndexOf(" ", massimo)) + "…";
}
const metaDi = e => {
  const nomi = e.paesi.map(p => conf.nomePaese[p]).filter(Boolean);
  return [e.materie.map(m => conf.nomeMateria[m]).join(", "),
    nomi.slice(0, 4).join(", ") + (nomi.length > 4 ? ` e altri ${nomi.length - 4}` : ""), e.autore].filter(Boolean).join(" · ");
};
async function apriScheda(e, ancora) {
  clearTimeout(tChiudi);
  if (aperto?.id === e.id) return;
  chiudiScheda();
  aperto = e;
  evidenzia(e.id, true);
  scheda.className = famiglia(e);
  $(".quando", scheda).textContent = quando(e) + (verbo(e) ? " · " + verbo(e) : "");
  $("h2", scheda).textContent = e.titolo;
  $(".testo-scheda", scheda).textContent = e.descr || "";
  $(".meta", scheda).textContent = metaDi(e);
  $(".fonti", scheda).replaceChildren(...fonti(e).map(([nome, url]) => collegamento(url, nome)));
  aggiornaPiu();
  const img = $("img", scheda), nota = $(".nota", scheda), figura = $(".figura", scheda);
  img.hidden = true; img.removeAttribute("src"); figura.classList.remove("senza");
  nota.textContent = "Carico l'immagine…";
  scheda.hidden = false;
  posizionaScheda(ancora);
  await leggiSchede([e]);
  const d = schede.get(e.id) || {};
  if (aperto !== e) return;
  if (d.testo) $(".testo-scheda", scheda).textContent = d.testo;
  const prove = [d.img, e.img].filter(Boolean);
  const senza = () => { img.hidden = true; nota.textContent = "Nessuna immagine su Wikipedia"; figura.classList.add("senza"); posizionaScheda(ancora); };
  img.onload = () => { if (aperto === e) img.hidden = false; };
  img.onerror = () => { if (aperto !== e) return; const u = prove.shift(); u ? img.src = u : senza(); };
  img.alt = e.titolo;
  img.onerror();
  posizionaScheda(ancora);
}
function posizionaScheda(r) {
  const w = scheda.offsetWidth, h = scheda.offsetHeight, m = 8, cima = scena.getBoundingClientRect().top + m;
  let x = limita(r.left, m, innerWidth - w - m), y;
  if (r.bottom + 6 + h < innerHeight - m) y = r.bottom + 4;
  else if (r.top - 6 - h > cima) y = r.top - h - 4;
  else { // non sta né sopra né sotto: di fianco
    y = limita(r.top - h / 2, cima, Math.max(cima, innerHeight - h - m));
    x = r.right + w + 6 < innerWidth ? r.right + 4 : Math.max(m, r.left - w - 4);
  }
  scheda.style.left = x + "px";
  scheda.style.top = y + "px";
}
const fonti = e => [["Wikipedia in italiano", e.it], ["Wikipedia in inglese", e.en], ["Wikidata", e.wikidata]].filter(f => f[1]);
function collegamento(url, testo) {
  const a = crea("a", "", testo);
  a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
  return a;
}
const eventoDi = t => t.closest?.(".ev, .punto");
scena.addEventListener("pointerover", e => {
  const n = eventoDi(e.target);
  if (!n || e.pointerType === "touch" || dita.size || bloccata) return;
  clearTimeout(tChiudi); clearTimeout(tApri);
  tApri = setTimeout(() => apriScheda(n._ev, n.getBoundingClientRect()), aperto ? 160 : 90);
});
const programmaChiusura = () => { clearTimeout(tApri); if (!bloccata) { clearTimeout(tChiudi); tChiudi = setTimeout(chiudiScheda, 320); } };
scena.addEventListener("pointerout", e => { if (eventoDi(e.target) && e.pointerType !== "touch") programmaChiusura(); });
scheda.addEventListener("pointerenter", () => { clearTimeout(tChiudi); clearTimeout(tApri); });
scheda.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") programmaChiusura(); });
// Un clic (o Invio) tiene aperta la scheda e porta il fuoco sul pulsante +
scena.addEventListener("click", e => {
  if (trascinato) return;
  const n = eventoDi(e.target);
  if (!n) return chiudiScheda();
  bloccata = false;
  apriScheda(n._ev, n.getBoundingClientRect());
  bloccata = true;
  if (e.detail === 0) $(".piu", scheda).focus();
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  chiudiScheda(); chiudiTendine();
});
$(".piu", scheda).onclick = () => { if (aperto) alterna(aperto); };

/* ---------------------------------------------------------------- mia lista */
const chiave = e => e.qid + (e.tipo === "periodo" ? "evento" : e.tipo);
const inLista = e => lista.some(v => chiave(v) === chiave(e));
function alterna(e) {
  lista = inLista(e) ? lista.filter(v => chiave(v) !== chiave(e)) : [...lista, e].sort((a, b) => a.anno - b.anno);
  aggiornaLista();
}
function segnaPiu(b, e) {
  const si = inLista(e);
  b.textContent = si ? "✓" : "+";
  b.classList.toggle("scelto", si);
  b.title = si ? "Togli dalla lista" : "Aggiungi alla lista";
  b.setAttribute("aria-label", `${b.title}: ${e.titolo}`);
}
const aggiornaPiu = () => { if (aperto) segnaPiu($(".piu", scheda), aperto); };
function aggiornaLista() {
  ricorda("lista", lista);
  $("#lista-n").textContent = lista.length;
  $(".invito").hidden = lista.length > 0;
  $(".azioni").hidden = !lista.length;
  $("#lista-voci").replaceChildren(...lista.map(e => {
    const li = crea("li"), d = crea("div"), b = crea("button", "", "×");
    b.title = "Togli dalla lista"; b.setAttribute("aria-label", "Togli " + e.titolo);
    b.onclick = () => alterna(e);
    d.append(collegamento(e.it || e.en, e.titolo), crea("small", "", quandoBreve(e)));
    li.append(d, b);
    return li;
  }));
  for (const t of ["ev", "punto"]) for (const n of nodi[t].values()) n.classList.toggle("scelto", inLista(n._ev));
  for (const n of document.querySelectorAll(".elenco-voce")) { n.classList.toggle("scelto", inLista(n._ev)); segnaPiu($(".piu", n), n._ev); }
  aggiornaPiu();
  if (soloLista && !lista.length) mostraSoloLista(false);
  else if (soloLista) carica();
  else disegna();
}
function comeTesto() {
  const righe = [`Lista di avvenimenti (${lista.length})`, ""];
  lista.forEach((e, i) => {
    const nota = verbo(e) ? ` (${verbo(e)})` : "";
    righe.push(`${i + 1}. ${quando(e)} — ${e.titolo}${nota}`);
    if (e.descr) righe.push("   " + e.descr);
    for (const [nome, url] of fonti(e)) righe.push(`   ${nome}: ${url}`);
    righe.push("");
  });
  return righe.join("\r\n");
}
$("#copia").onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(comeTesto()); b.textContent = "Copiato"; }
  catch { b.textContent = "Copia non riuscita"; }
  setTimeout(() => { b.textContent = "Copia"; }, 1800);
};
$("#svuota").onclick = () => { if (confirm("Togliere tutti gli avvenimenti dalla lista?")) { lista = []; aggiornaLista(); } };
/* ------------------------------------------- finestre e barra degli strumenti */
const finestre = { comandi: true, ...ricordato("finestre", {}), lista: false }; // la lista parte sempre chiusa
function mostraFinestra(nome, si) {
  if (si && innerWidth <= 720) for (const n in finestre) finestre[n] = false; // sul telefono una alla volta
  finestre[nome] = si;
  ricorda("finestre", finestre);
  aggiornaFinestre();
}
function aggiornaFinestre() {
  for (const nome in finestre) {
    $("#" + nome).hidden = !finestre[nome];
    const b = $(`[data-finestra=${nome}]`);
    b.setAttribute("aria-expanded", String(finestre[nome]));
    b.title = finestre[nome] ? "Riduci" : "Apri";
  }
  document.body.classList.toggle("con-comandi", finestre.comandi);
  disegna();
}
document.querySelectorAll("[data-finestra]").forEach(b => { b.onclick = () => mostraFinestra(b.dataset.finestra, !finestre[b.dataset.finestra]); });
document.querySelectorAll("[data-riduci]").forEach(b => {
  b.onclick = () => { mostraFinestra(b.dataset.riduci, false); $(`[data-finestra=${b.dataset.riduci}]`).focus(); };
});

/* ------------------------- pagina Wikipedia, nella barra laterale dell'elenco */
const elenco = $("#elenco"), riquadro = $("iframe", elenco);
let ritorno = null; // dove tornare nell'elenco dopo aver letto una pagina
let nPagina = 0;
function scriviPagina(html = "") { // senza riempire la cronologia
  nPagina++;
  const d = riquadro.contentDocument;
  d.open(); d.write(html); d.close();
}
const avvisoPagina = testo => scriviPagina(`<!DOCTYPE html><meta name="color-scheme" content="${temaScelto() === "scuro" ? "dark" : "light"}"><p style="font:16px sans-serif;padding:20px">${testo}</p>`);
/* La voce di Wikipedia, senza script, intestazione e menu, da mostrare nel riquadro. */
async function caricaPagina(url, lingua) {
  avvisoPagina("Carico la pagina…");
  const questa = nPagina, sito = `https://${lingua}.wikipedia.org`;
  let html;
  try {
    const r = await fetch(`${sito}/w/api.php?` + new URLSearchParams({
      action: "parse", format: "json", formatversion: 2, origin: "*", redirects: 1, prop: "text|headhtml|displaytitle", useskin: "minerva",
      disableeditsection: 1, maxage: 3600, smaxage: 3600, page: decodeURIComponent(url.split("/wiki/")[1]) }), { signal: AbortSignal.timeout(15000) });
    const { parse } = await r.json();
    const d = new DOMParser().parseFromString(parse.headhtml, "text/html"), titolo = d.createElement("h1"), voce = d.createElement("div");
    voce.className = "content";
    voce.innerHTML = parse.text;
    titolo.innerHTML = parse.displaytitle;
    voce.prepend(titolo);
    d.body.replaceChildren(voce);
    d.querySelectorAll("script, meta[name=referrer], link:not([rel=stylesheet])").forEach(n => n.remove());
    const base = d.createElement("base"), stile = d.createElement("style");
    base.href = sito + "/";
    stile.textContent = "body{padding:16px 0;box-sizing:border-box}h1{font-family:Georgia,serif;font-weight:400;font-size:1.8em;margin:0 0 .5em}.mw-editsection{display:none!important}";
    d.head.prepend(base);
    d.head.append(stile);
    for (const a of d.querySelectorAll("a[href]")) {
      const verso = a.getAttribute("href");
      if (verso.startsWith("#")) a.dataset.nota = verso.slice(1); // con la base cambierebbe pagina: si gestisce sotto
      else { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    }
    if (temaScelto() === "scuro") d.documentElement.classList.replace("skin-theme-clientpref-day", "skin-theme-clientpref-night"); // il tema scuro di Wikipedia
    html = "<!DOCTYPE html>" + d.documentElement.outerHTML;
  } catch { /* html resta vuoto */ }
  if (questa !== nPagina) return; // nel frattempo se n'è aperta un'altra
  if (!html) return avvisoPagina("Wikipedia non risponde. Riprova tra poco.");
  scriviPagina(html);
  // note e indice scorrono dentro la voce
  riquadro.contentDocument.addEventListener("click", e => {
    const nota = e.target.closest?.("a[data-nota]")?.dataset.nota;
    if (nota === undefined) return;
    e.preventDefault();
    riquadro.contentDocument.getElementById(decodeURIComponent(nota))?.scrollIntoView();
  });
}
function vistaElenco(quale) {
  $("#vista-elenco").hidden = quale !== "elenco";
  $("#vista-pagina").hidden = quale !== "pagina";
  elenco.classList.toggle("pagina", quale === "pagina");
  elenco.setAttribute("aria-labelledby", quale + "-titolo");
}
function apriPagina(e, pulsante) {
  const pagine = [["Italiano", e.it, "it"], ["English", e.en, "en"]].filter(p => p[1]);
  const bottoni = pagine.map(([nome, url, lingua]) => {
    const b = crea("button", "", nome);
    b.onclick = () => {
      bottoni.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      $("#pagina-link").href = url;
      caricaPagina(url, lingua);
    };
    return b;
  });
  ritorno = elenco.open ? { y: elenco.scrollTop, pulsante } : null;
  $("#pagina-indietro").hidden = !ritorno;
  $("#pagina-titolo").textContent = e.titolo;
  $("#pagina-lingue").replaceChildren(...bottoni);
  vistaElenco("pagina");
  if (!elenco.open) elenco.showModal();
  bottoni[0].click();
}
$("#pagina-indietro").onclick = () => {
  vistaElenco("elenco");
  scriviPagina();
  elenco.scrollTop = ritorno.y;
  ritorno.pulsante?.focus({ preventScroll: true });
};
$(".mostra", scheda).onclick = () => { if (aperto) apriPagina(aperto); };

/* ----------------------------------------------------------- elenco completo */
let pagina = 0, finestraElenco;
async function caricaElenco() {
  const b = $("#elenco-altri");
  b.disabled = true;
  try {
    const d = soloLista ? { eventi: listaTra(finestraElenco.da, finestraElenco.a), altri: false }
      : await Archivio.elenco(filtriScelti(), finestraElenco.da, finestraElenco.a, pagina);
    $("#elenco-voci").append(...d.eventi.map(e => {
      const li = crea("li", "elenco-voce " + famiglia(e)), c = crea("div"), h = crea("h3"), piu = crea("button", "piu"), mostra = crea("button", "mostra", "Mostra");
      h.append(collegamento(e.it || e.en, e.titolo));
      c.append(h, crea("p", "", quando(e) + (verbo(e) ? " · " + verbo(e) : "")), crea("p", "", e.descr || ""));
      li._ev = e;
      li.classList.toggle("scelto", inLista(e));
      segnaPiu(piu, e);
      piu.onclick = () => alterna(e);
      mostra.title = "Anteprima della pagina Wikipedia";
      mostra.setAttribute("aria-label", "Mostra la pagina Wikipedia: " + e.titolo);
      mostra.onclick = () => apriPagina(e, mostra);
      li.append(c, mostra, piu);
      return li;
    }));
    pagina++;
    b.hidden = !d.altri;
  } catch (e) { stato(e.message); }
  b.disabled = false;
}
$("#apri-elenco").onclick = () => {
  chiudiScheda();
  finestraElenco = { da: inizioVista(), a: fineVista() };
  pagina = 0;
  disegnaOra();
  $("#elenco-voci").replaceChildren();
  $("#elenco-titolo").textContent = `${$("#intervallo").textContent}: ${totale === 1 ? "1 avvenimento" : nf.format(totale) + " avvenimenti"}`;
  vistaElenco("elenco");
  elenco.showModal();
  elenco.scrollTop = 0;
  caricaElenco();
};
$("#elenco-altri").onclick = caricaElenco;
elenco.querySelectorAll(".elenco-chiudi").forEach(b => { b.onclick = () => elenco.close(); });
elenco.addEventListener("click", e => { if (e.target === elenco && e.clientX > elenco.getBoundingClientRect().right) elenco.close(); });
elenco.addEventListener("close", () => { if (!elenco.open && elenco.classList.contains("pagina")) scriviPagina(); });

/* -------------------------------------------------------------------- quiz */
const quiz = { periodo: $("#quiz-periodo"), blocchi: $("#quiz-blocchi"), esito: $("#quiz-esito"), finestra: $("#quiz"), soluzione: [] };
function periodiQuiz() {
  const gruppo = (nome, voci) => {
    const g = crea("optgroup");
    g.label = nome;
    g.append(...voci.map(([testo, da, a]) => { const o = crea("option", "", testo); o.value = `${da},${a}`; return o; }));
    return g;
  };
  const storiche = ERE.slice(-4), antiche = ERE.slice(3, -4).reverse(); // prima dell'Archeano ci sono troppo pochi eventi
  const vista = crea("option", "", "Periodo visualizzato sulla linea");
  vista.value = "vista";
  quiz.vista = vista;
  quiz.periodo.append(vista,
    gruppo("Storia", [["Tutta la storia", -3500, 1e4], ...storiche, ["Ottocento", 1801, 1901], ["Novecento", 1901, 2001], ["Dal 2001 a oggi", 2001, 1e4]]),
    gruppo("Preistoria ed ere geologiche", antiche));
}
async function avviaQuiz() {
  const [da, a] = quiz.periodo.value === "vista" ? [inizioVista(), fineVista()] : quiz.periodo.value.split(",").map(Number);
  const avvia = $("#quiz-avvia"), nota = $("#quiz-nota");
  avvia.disabled = true;
  try {
    const eventi = await Archivio.quiz(filtriScelti(), da, Math.min(a, conf.annoMax));
    $("#quiz-gioco").hidden = !eventi.length;
    nota.textContent = eventi.length ? (haFiltri() ? "Il quiz usa i filtri attivi." : "")
      : `In questo periodo ci sono troppo pochi avvenimenti adatti. Scegline un altro${haFiltri() ? " o togli qualche filtro" : ""}.`;
    if (eventi.length) preparaQuiz(eventi);
  } catch (e) { nota.textContent = e.message; }
  avvia.disabled = false;
}
function preparaQuiz(eventi) {
  quiz.soluzione = eventi.map(e => e.id);
  let ordine;
  do ordine = eventi.map(e => [Math.random(), e]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
  while (ordine.every((e, i) => e === eventi[i]));
  quiz.finito = false;
  const lette = leggiSchede(eventi);
  quiz.blocchi.replaceChildren(...ordine.map((e, i) => creaBlocco(e, i, lette)));
  quiz.blocchi.classList.remove("finito");
  quiz.esito.textContent = ""; quiz.esito.className = "";
  $("#quiz-verifica").hidden = false;
  $("#quiz-soluzione").hidden = true;
  $("#quiz-aiuto").hidden = false;
}
function creaBlocco(e, i, lette) {
  const li = crea("li", "blocco " + famiglia(e)), testo = crea("div", "testo-blocco");
  const nota = [e.tipo === "periodo" ? "inizio" : e.tipo === "opera" ? e.verbo : verbo(e), senzaDate(e.descr || "")].filter(Boolean).join(" · ");
  testo.append(crea("strong", "", e.titolo), crea("small", "", nota));
  const figura = crea("div", "foto"), img = crea("img");
  img.alt = ""; img.draggable = false; img.hidden = true;
  figura.append(img);
  const altro = crea("div", "dettagli"), b = crea("button", "apri-dettagli", "Dettagli");
  altro.id = "dettagli-" + i; altro.hidden = true;
  b.type = "button";
  b.setAttribute("aria-expanded", "false");
  b.setAttribute("aria-controls", altro.id);
  b.setAttribute("aria-label", "Dettagli: " + e.titolo);
  b.onclick = () => apriDettagli(li, altro.hidden);
  li.append(figura, testo, b, crea("span", "presa"), altro);
  li.tabIndex = 0;
  li._ev = e;
  li._dati = {};
  lette.then(() => {
    const d = schede.get(e.id) || {};
    li._dati = d;
    li._letto = true;
    riempiDettagli(li);
    const prove = [d.img, e.img].filter(Boolean);
    img.onload = () => { img.hidden = false; };
    img.onerror = () => { const u = prove.shift(); if (u) img.src = u; else { img.hidden = true; figura.append(crea("span", "", "Nessuna immagine")); } };
    img.onerror();
  });
  riempiDettagli(li);
  return li;
}
/* uno alla volta, così gli altri blocchi restano a portata di trascinamento */
function apriDettagli(li, si) {
  for (const b of quiz.blocchi.children) {
    const aperto = b === li && si, bottone = $(".apri-dettagli", b);
    b.classList.toggle("aperto", aperto);
    $(".dettagli", b).hidden = !aperto;
    bottone.textContent = aperto ? "Chiudi" : "Dettagli";
    bottone.setAttribute("aria-expanded", String(aperto));
  }
  if (si) li.scrollIntoView({ block: "nearest" });
}
function riempiDettagli(li) {
  const e = li._ev, testo = li._dati.testo || (li._letto ? "Wikipedia non ha dato altri dettagli." : "Carico i dettagli…");
  const p = [crea("p", "", quiz.finito ? testo : senzaDate(testo)), crea("p", "meta", metaDi(e))];
  if (quiz.finito) {
    const f = crea("p", "fonti");
    f.append(...fonti(e).map(([nome, url]) => collegamento(url, nome)));
    p.push(f);
  }
  $(".dettagli", li).replaceChildren(...p);
}
/* Toglie da un testo tutto ciò che svelerebbe la data: anni, secoli, decenni, milioni di anni, ere geologiche. */
const INDIZI = (() => {
  const mesi = "gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|january|february|march|april|may|june|july|august|september|october|november|december";
  const ere = "adean|archean|proterozo|paleozo|mesozo|cenozo|cambrian|ordovician|silurian|devonian|carbonifer|permian|triassi|giurassi|jurassi|cretac|paleocen|eocen|oligocen|miocen|pliocen|pleistocen|olocen|holocen|paleogen|neogen|quaternari|terziari|tertiary|paleoliti|mesoliti|neoliti";
  const n = "\\d[\\d.,]*", unita = "(?:milion\\p{L}*|miliard\\p{L}*|billion|mila|thousand|ma|mya|bya|anni fa|years ago|a\\.\\s?c\\.?|d\\.\\s?c\\.?|bce?|ce|ad)(?!\\p{L})";
  return [
    `(?:${n}\\s*(?:[-–—÷]|e|ed|ai?|to|and)\\s*)?${n}\\s*${unita}(?:\\s*(?:di anni|years))?(?:\\s*(?:fa|ago)(?!\\p{L}))?`,
    `(?:\\d{1,2}(?:º|°|st|nd|rd|th)?\\s+(?:of\\s+)?)?(?<!\\p{L})(?:${mesi})(?:\\s+\\d{1,2}(?!\\d))?(?:,?\\s+\\d{1,4}(?!\\d))`,
    `(?<!\\p{L})[ivx]+(?:\\s*(?:[-–]|(?<=\\s)(?:ed?|o|al?|il)\\s|(?<=\\s)e il\\s)\\s*[ivx]+)?\\s+(?:secol|millenni)\\p{L}*(?:\\s+[ad]\\.\\s?c\\.)?`,
    `(?<!\\p{L})[ivx]+(?:\\s*(?:[-–]|(?<=\\s)(?:ed?|o|al?|il)\\s|(?<=\\s)e il\\s)\\s*[ivx]+)?\\s+[ad]\\.\\s?c\\.`,
    `(?<![\\d.,])\\d{1,3}[.,]\\d{3}(?![\\d]|[.,]\\d)`,
    `(?:secolo|millennio)\\s+[ivx]+(?!\\p{L})(?:\\s+[ad]\\.\\s?c\\.)?`,
    `\\d+(?:º|°|st|nd|rd|th)[\\s-]+(?:secolo|millennio|century|millennium)(?:\\s+bce?)?`,
    `anni\\s+['’‘]?\\d0(?!\\d)`,
    `anni\\s+(?:dieci|venti|trenta|quaranta|cinquanta|sessanta|settanta|ottanta|novanta|duemila)`,
    `(?<!\\p{L})(?:due|tre|quattro|cinque|sei|sette|otto|nove)cento(?!\\p{L})`,
    `(?:(?:late|early|middle|upper|lower|tardo|primo|medio)[\\s-]+)?(?<!\\p{L})(?:${ere})\\p{L}*(?:\\s+(?:superiore|inferiore|medi[oa]|recente|epoch|period|era)(?!\\p{L}))?`,
    `(?<![\\d.,])\\d{3,4}(?:\\s*[-–/]\\s*\\d{1,4})?s?(?![\\d]|[.,]\\d)`,
  ].map(r => new RegExp(r, "giu"));
})();
const senzaDate = t => INDIZI.reduce((s, r) => s.replace(r, "▒▒▒"), t).replace(/▒▒▒(?:\s*[-–,/]?\s*▒▒▒)+/g, "▒▒▒");
$("#quiz-apri").onclick = () => {
  chiudiScheda(); chiudiTendine();
  quiz.vista.textContent = `Periodo visualizzato sulla linea (${$("#intervallo").textContent})`;
  quiz.finestra.showModal(); // rende inerte e sfoca tutto il resto: la linea mostrerebbe le date
};
$("#quiz-riduci").onclick = () => quiz.finestra.close();
const mossa = () => { quiz.esito.textContent = ""; quiz.esito.className = ""; };
function finisciQuiz() {
  quiz.finito = true;
  apriDettagli(null, false); // si vede l'ordine intero
  quiz.blocchi.classList.add("finito");
  for (const li of quiz.blocchi.children) {
    const e = li._ev, t = $("strong", li);
    t.replaceChildren(collegamento(e.it || e.en, e.titolo));
    $("small", li).textContent = quando(e);
    li.removeAttribute("tabindex");
    riempiDettagli(li);
  }
  $("#quiz-verifica").hidden = $("#quiz-soluzione").hidden = $("#quiz-aiuto").hidden = true;
}
$("#quiz-verifica").onclick = () => {
  const giusto = [...quiz.blocchi.children].every((li, i) => li._ev.id === quiz.soluzione[i]);
  quiz.esito.textContent = giusto ? "Corretto!" : "Non è corretto. Riprova.";
  quiz.esito.className = giusto ? "giusto" : "sbagliato";
  if (giusto) finisciQuiz(); else $("#quiz-soluzione").hidden = false;
};
$("#quiz-soluzione").onclick = () => {
  quiz.blocchi.append(...[...quiz.blocchi.children].sort((a, b) => quiz.soluzione.indexOf(a._ev.id) - quiz.soluzione.indexOf(b._ev.id)));
  mossa();
  quiz.esito.textContent = "Ecco l'ordine giusto.";
  finisciQuiz();
};
$("#quiz-avvia").onclick = avviaQuiz;

/* Il blocco preso segue il dito; sono i vicini a spostarsi attorno a lui.
   Con il dito si prende dalle tre righe, perché il resto del blocco serve a scorrere la finestra. */
const DISTACCO = 8;
quiz.blocchi.addEventListener("pointerdown", e => {
  const li = e.target.closest(".blocco");
  if (!li || quiz.finito || e.button || e.target.closest("button")) return;
  if (e.pointerType === "touch" && !e.target.closest(".presa")) return;
  let y0 = e.clientY;
  li.setPointerCapture(e.pointerId);
  li.classList.add("preso");
  const muovi = ev => {
    if (ev.pointerId !== e.pointerId) return;
    let dy = ev.clientY - y0, vicino;
    // con un gesto veloce si possono superare più blocchi in un colpo solo
    while (dy < 0 && (vicino = li.previousElementSibling) && -dy > (vicino.offsetHeight + DISTACCO) / 2) { li.after(vicino); y0 -= vicino.offsetHeight + DISTACCO; dy = ev.clientY - y0; mossa(); }
    while (dy > 0 && (vicino = li.nextElementSibling) && dy > (vicino.offsetHeight + DISTACCO) / 2) { li.before(vicino); y0 += vicino.offsetHeight + DISTACCO; dy = ev.clientY - y0; mossa(); }
    if (!li.previousElementSibling) dy = Math.max(dy, -8);
    if (!li.nextElementSibling) dy = Math.min(dy, 8);
    li.style.transform = `translateY(${dy}px)`;
  };
  const posa = ev => {
    if (ev.pointerId !== e.pointerId) return;
    li.classList.remove("preso");
    li.style.transform = "";
    li.removeEventListener("pointermove", muovi);
    li.removeEventListener("pointerup", posa);
    li.removeEventListener("pointercancel", posa);
  };
  li.addEventListener("pointermove", muovi);
  li.addEventListener("pointerup", posa);
  li.addEventListener("pointercancel", posa);
});
quiz.blocchi.addEventListener("keydown", e => {
  const li = e.target.closest(".blocco");
  if (!li || quiz.finito || e.target !== li || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault();
  const vicino = e.key === "ArrowUp" ? li.previousElementSibling : li.nextElementSibling;
  if (!vicino) return;
  e.key === "ArrowUp" ? li.after(vicino) : li.before(vicino);
  mossa();
  $("#quiz-voce").textContent = `${li._ev.titolo}: posizione ${[...quiz.blocchi.children].indexOf(li) + 1} di 5`;
});

/* ------------------------------------------------------------------ filtri */
const tipiIniziali = () => [...filtri.tipi].sort().join() === TIPI_INIZIALI.split(",").sort().join();
const haFiltri = () => filtrato("materie") || filtrato("paesi") || filtrato("continenti") || !tipiIniziali();
const chiudiTendine = tranne => document.querySelectorAll(".filtro").forEach(f => {
  if (f === tranne) return;
  $(".tendina", f).hidden = true;
  $("button", f).setAttribute("aria-expanded", "false");
});
function casella(gruppo, id, nome, n, classe = "") {
  const l = crea("label", classe), c = crea("input");
  c.type = "checkbox"; c.value = id;
  c._segna = () => { c.checked = filtri[gruppo].has(id); };
  c._segna();
  c.onchange = () => { c.checked ? filtri[gruppo].add(id) : filtri[gruppo].delete(id); filtriCambiati(); };
  l.append(c, nome);
  if (n) l.append(crea("small", "", nf.format(n)));
  if (!(gruppo in posizioni)) return l;
  const riga = crea("div", "voce"), lati = crea("span", "lati");
  for (const [lato, freccia, dove] of [["su", "↑", "sopra"], ["giu", "↓", "sotto"]]) {
    const b = crea("button", "", freccia);
    b.type = "button";
    b.setAttribute("aria-label", `${nome}: mostra ${dove} la linea`);
    b._segna = () => {
      b.setAttribute("aria-pressed", String(posizioni[gruppo][id] === lato));
      const opposto = !posizioni[gruppo][id] && posizioni.altri === lato;
      b.classList.toggle("opposto", opposto);
      b.title = `Mostra ${dove} la linea` + (opposto ? " (ora è qui perché ne hai messi altri dal lato opposto)" : "");
    };
    b._segna();
    b.onclick = () => {
      if (posizioni[gruppo][id] === lato) { delete posizioni[gruppo][id]; latoAltri(); }
      else { posizioni[gruppo][id] = lato; posizioni.altri = lato === "su" ? "giu" : "su"; }
      posizioniCambiate();
    };
    lati.append(b);
  }
  riga.append(l, lati);
  return riga;
}
/* casella che accende o spegne un'intera categoria; con il trattino se è accesa solo in parte */
function casellaTutte(gruppo, ids, nome) {
  const l = crea("label", "tutte"), c = crea("input");
  c.type = "checkbox";
  c._segna = () => {
    const n = ids.filter(id => filtri[gruppo].has(id)).length;
    c.checked = n === ids.length;
    c.indeterminate = n > 0 && n < ids.length;
  };
  c._segna();
  c.onchange = () => { ids.forEach(id => { c.checked ? filtri[gruppo].add(id) : filtri[gruppo].delete(id); }); filtriCambiati(); };
  l.append(c, nome);
  return l;
}
function categoria(gruppo, ids, nome, caselle, classe = "") {
  const f = crea("fieldset", classe), g = crea("legend");
  g.append(casellaTutte(gruppo, ids, nome));
  f.append(g, ...caselle);
  return f;
}
/* dopo aver tolto una scelta: il resto sta di fronte a quelle rimaste, o torna libero se non ce ne sono */
function latoAltri() {
  const scelti = new Set([...Object.values(posizioni.materie), ...Object.values(posizioni.tipi)]);
  if (!scelti.size) delete posizioni.altri;
  else if (scelti.size === 1) posizioni.altri = scelti.has("su") ? "giu" : "su";
  else posizioni.altri ||= "giu";
}
function posizioniCambiate() {
  ricorda("posizioni", posizioni);
  document.querySelectorAll(".lati button").forEach(b => b._segna());
  const qualcuna = Object.keys(posizioni.materie).length + Object.keys(posizioni.tipi).length;
  document.querySelectorAll(".automatiche").forEach(b => { b.hidden = !qualcuna; });
  corsie.clear();
  disegna();
}
function spiegaLati() {
  const p = crea("div", "spiega"), b = crea("button", "testo automatiche", "Togli scelte");
  b.onclick = () => { posizioni.materie = {}; posizioni.tipi = {}; delete posizioni.altri; posizioniCambiate(); };
  p.append(crea("span", "", "↑ sopra la linea, ↓ sotto"), b);
  return p;
}
/* tiene la tendina dentro lo schermo, anche quando i pulsanti cambiano larghezza */
function collocaTendina(t) {
  t.style.translate = "";
  const fuori = t.getBoundingClientRect().right - innerWidth + 8;
  if (fuori > 0) t.style.translate = `${-fuori}px 0`;
}
function creaFiltri() {
  const aggiungi = (titolo, scritta, riempi, classe = "") => {
    const f = crea("div", "filtro"), b = crea("button", "", titolo), t = crea("div", "tendina " + classe);
    b.setAttribute("aria-expanded", "false");
    t.hidden = true;
    riempi(t);
    b.onclick = () => {
      chiudiTendine(f);
      t.hidden = !t.hidden;
      b.setAttribute("aria-expanded", String(!t.hidden));
      if (!t.hidden) {
        t._aggiorna?.();
        collocaTendina(t);
        $("input[type=search]", t)?.focus();
      }
    };
    f.append(b, t);
    f._titolo = () => {
      const s = scritta();
      f.classList.toggle("attivo", !!s);
      b.textContent = s ? `${titolo}: ${s}` : titolo;
    };
    $("#filtri").append(f);
  };
  const conta = (gruppo, nome, nessuna) => {
    const s = [...filtri[gruppo]];
    return !filtrato(gruppo) ? "" : !s.length ? nessuna : s.length === 1 ? nome(s[0]) : `${s.length} di ${tutte[gruppo].length}`;
  };
  aggiungi("Materia", () => [conta("materie", id => conf.nomeMateria[id], "nessuna"),
    tipiIniziali() ? "" : conta("tipi", id => conf.tipi[id], "nessun tipo") || "tutti i tipi"].filter(Boolean).join(", "), t => {
    const materie = crea("div", "materie"), testa = crea("div", "testa-materie"), colonne = crea("div", "colonne"), tipi = crea("div", "tipi");
    for (const [k, nome] of Object.entries(conf.famiglie)) {
      const voci = conf.materie.filter(m => m.famiglia === k);
      colonne.append(categoria("materie", voci.map(m => m.id), nome, voci.map(m => casella("materie", m.id, m.nome)), "f-" + k));
    }
    testa.append(casellaTutte("materie", tutte.materie, "Seleziona tutte le materie"), spiegaLati());
    materie.append(testa, colonne);
    tipi.append(categoria("tipi", tutte.tipi, "Tipo di avvenimento", Object.entries(conf.tipi).map(([id, n]) => casella("tipi", id, n))));
    t.append(materie, tipi);
  }, "larga");
  aggiungi("Nazione", () => conta("paesi", id => conf.paesi.find(p => p.id === id).nome, "nessuna"), t => {
    const c = crea("input"), box = crea("div");
    c.type = "search"; c.placeholder = "Cerca una nazione"; c.setAttribute("aria-label", c.placeholder);
    const semplice = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const mostra = () => {
      const q = semplice(c.value.trim());
      const trovati = conf.paesi.filter(p => semplice(p.nome).includes(q));
      trovati.sort((a, b) => filtri.paesi.has(b.id) - filtri.paesi.has(a.id) || b.n - a.n);
      box.replaceChildren(...trovati.slice(0, 80).map(p => casella("paesi", p.id, p.nome, p.n)));
      if (!trovati.length) box.append(crea("p", "", "Nessuna nazione con questo nome."));
      else if (trovati.length > 80) box.append(crea("p", "", "Scrivi il nome per trovare le altre."));
    };
    c.oninput = mostra;
    t._aggiorna = mostra;
    t.append(c, casellaTutte("paesi", tutte.paesi, "Seleziona tutte le nazioni"), box);
  });
  aggiungi("Continente", () => conta("continenti", id => id === "-" ? "nessuno indicato" : id, "nessuno"), t => t.append(
    casellaTutte("continenti", tutte.continenti, "Seleziona tutti i continenti"),
    ...tutte.continenti.map(c => casella("continenti", c, c === "-" ? "Senza continente indicato" : c))));
  if (!posizioni.altri) latoAltri();
  posizioniCambiate();
  document.querySelectorAll(".filtro").forEach(f => f._titolo());
}
function filtriCambiati() {
  if (soloLista) { vistaPrima = null; mostraSoloLista(false); } // la lista non segue i filtri: chi li tocca vuole rivedere il resto
  document.querySelectorAll(".tendina input[type=checkbox]").forEach(c => c._segna());
  document.querySelectorAll(".filtro").forEach(f => f._titolo());
  $("#azzera").hidden = !haFiltri();
  document.querySelectorAll(".tendina:not([hidden])").forEach(collocaTendina);
  chiudiScheda();
  if (!daAprire) cercato = null;
  corsie.clear();
  clearTimeout(attesaCarica);
  attesaCarica = setTimeout(carica, 350); // più spunte di fila = una sola richiesta
}
function filtriIniziali() {
  for (const k of ["materie", "paesi", "continenti"]) filtri[k] = new Set(tutte[k]);
  filtri.tipi = new Set(TIPI_INIZIALI.split(","));
}
$("#azzera").onclick = () => { filtriIniziali(); filtriCambiati(); };
document.addEventListener("pointerdown", e => {
  if (!e.target.closest(".filtro")) chiudiTendine();
  if (!e.target.closest(".cerca")) mostraSuggerimenti([]);
  if (bloccata && !e.target.closest("#scheda, .ev, .punto")) chiudiScheda();
});

/* ------------------------------------------------------------------ ricerca */
const campo = $("#cerca"), box = $("#suggerimenti");
let voci = [], cercato = null, daAprire = false, attiva = -1, tCerca, nCerca = 0;
function mostraSuggerimenti(v) {
  voci = v; attiva = v.length ? 0 : -1;
  box.replaceChildren(...v.map((s, i) => {
    const li = crea("li");
    li.id = "sug" + i; li.setAttribute("role", "option");
    li.append(crea("span", "", s.titolo), crea("small", "", s.nota));
    li.onclick = () => scegli(i);
    return li;
  }));
  box.hidden = !v.length;
  campo.setAttribute("aria-expanded", String(v.length > 0));
  segnaAttiva();
}
function segnaAttiva() {
  [...box.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === attiva)));
  attiva >= 0 ? campo.setAttribute("aria-activedescendant", "sug" + attiva) : campo.removeAttribute("aria-activedescendant");
}
function scegli(i) {
  const s = voci[i];
  if (!s || !s.periodo && !s.evento) return;
  nCerca++; // i risultati ancora in arrivo non riaprono l'elenco
  clearTimeout(tCerca);
  mostraSuggerimenti([]);
  campo.blur();
  if (soloLista && (s.evento ? !inLista(s.evento) : s.periodo && !listaTra(s.periodo.da, s.periodo.a).length)) { vistaPrima = null; mostraSoloLista(false); }
  cercato = s.evento || null;
  daAprire = !!s.evento;
  if (s.evento && !filtri.tipi.has(s.evento.tipo)) { // la ricerca trova anche nascite e morti nascoste
    filtri.tipi.add(s.evento.tipo);
    filtriCambiati();
  }
  if (s.periodo) return animaA((s.periodo.da + s.periodo.a) / 2, s.periodo.a - s.periodo.da);
  if (s.evento) animaA(s.anno, Math.min(vista.ampiezza, s.anno < -1e5 ? Math.min(-s.anno / 5, conf.finestraMax) : s.anno < -1e4 ? 20000 : 60));
}
function apriCercato() {
  if (!daAprire) return;
  disegnaOra();
  daAprire = false;
  const n = nodi.ev.get(cercato.id) || nodi.punto.get(cercato.id);
  if (n) { apriScheda(n._ev, n.getBoundingClientRect()); bloccata = true; }
}
let invioAtteso = false; // Invio premuto prima che arrivino i risultati
campo.oninput = () => {
  clearTimeout(tCerca);
  invioAtteso = false;
  const q = campo.value.trim(), n = ++nCerca;
  if (!q) return mostraSuggerimenti([]);
  const periodo = leggiPeriodo(q), v = periodo ? [{ titolo: "Vai a: " + periodo.nome, nota: periodo.nota, periodo }] : [];
  mostraSuggerimenti(v); // il salto al periodo è pronto subito, gli avvenimenti arrivano dopo
  tCerca = setTimeout(async () => {
    try {
      v.push(...(await Archivio.cerca(q)).map(e => ({ titolo: e.titolo, nota: quandoBreve(e), anno: e.anno, evento: e })));
    } catch { /* resta il salto al periodo */ }
    if (n !== nCerca) return;
    const scelta = Math.max(attiva, 0);
    mostraSuggerimenti(v.length ? v : [{ titolo: "Nessun risultato nell'archivio", nota: "" }]);
    if (invioAtteso && v.length) scegli(0);
    else if (scelta < voci.length) { attiva = scelta; segnaAttiva(); }
    invioAtteso = false;
  }, 180);
};
campo.onkeydown = e => {
  if (e.key === "Enter") { if (voci.length) scegli(attiva); else invioAtteso = !!campo.value.trim(); }
  else if (e.key === "Escape") mostraSuggerimenti([]);
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    attiva = (attiva + (e.key === "ArrowDown" ? 1 : -1) + voci.length) % (voci.length || 1);
    segnaAttiva();
  } else return;
  e.preventDefault();
};

/* -------------------------------------------------------------------- tema */
const temaScelto = () => document.documentElement.dataset.tema;
function applicaTema(t) {
  document.documentElement.dataset.tema = t;
  const b = $("#tema");
  b.title = t === "scuro" ? "Passa al tema chiaro" : "Passa al tema scuro";
  b.setAttribute("aria-label", b.title);
}
applicaTema(temaScelto());
$("#tema").onclick = () => { applicaTema(temaScelto() === "scuro" ? "chiaro" : "scuro"); ricorda("tema", temaScelto()); };
// finché non si sceglie, segue il sistema
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => { if (!ricordato("tema")) applicaTema(e.matches ? "scuro" : "chiaro"); });

/* ------------------------------------------------------------------- avvio */
$("#epoche").append(...ERE.map(([nome], i) => { const o = crea("option", "", nome); o.value = i; return o; }).reverse());
$("#epoche").onchange = e => {
  if (e.target.value === "") return;
  const [, da, a] = ERE[e.target.value];
  e.target.value = "";
  const fine = Math.min(a, conf.annoMax);
  // le epoche più lunghe della finestra massima si aprono dal loro inizio
  if (fine - da <= conf.finestraMax) animaA((da + fine) / 2, fine - da);
  else animaA(da + conf.finestraMax * .45, conf.finestraMax);
};
function misura() {
  W = scena.clientWidth; H = scena.clientHeight;
  if (innerWidth <= 720 && finestre.comandi && finestre.lista) { finestre.lista = false; aggiornaFinestre(); } // finestra rimpicciolita: non c'è posto per due
  disegna();
}
new ResizeObserver(misura).observe(scena);

(async () => {
  const h = new URLSearchParams(location.hash.slice(1));
  const c = parseFloat(h.get("c")), s = parseFloat(h.get("s"));
  try { conf = await Archivio.avvia(() => { if (caricato) carica(); }); }
  catch { return stato("Non riesco a scaricare l'archivio. Ricarica la pagina."); }
  conf.nomeMateria = Object.fromEntries(conf.materie.map(m => [m.id, m.nome]));
  conf.famigliaDi = Object.fromEntries(conf.materie.map(m => [m.id, m.famiglia]));
  conf.nomePaese = Object.fromEntries(conf.paesi.flatMap(p => [p.id, ...p.id.split(",")].map(id => [id, p.nome])));
  tutte.materie = conf.materie.map(m => m.id);
  tutte.paesi = conf.paesi.map(p => p.id);
  tutte.continenti = [...conf.continenti, "-"];
  tutte.tipi = Object.keys(conf.tipi);
  filtriIniziali();
  creaFiltri();
  periodiQuiz();
  aggiornaFinestre();
  misura();
  aggiornaLista();
  imposta(Number.isFinite(c) ? c : vista.centro, Number.isFinite(s) ? s : vista.ampiezza);
})();
