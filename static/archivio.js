/* L'archivio degli avvenimenti, tutto nel browser: scarica dati/*.json e risponde a filtri, ricerca, elenco e quiz.
   Gli avvenimenti aggiunti con "Approfondisci" si conservano in IndexedDB, quindi restano in questo browser. */
"use strict";
const Archivio = (() => {
  const COMMONS = "https://commons.wikimedia.org/wiki/Special:FilePath/";
  const GRUPPI = ["materie", "paesi", "continenti"];
  const COLONNE = ["qid", "tipo", "verbo", "anno", "fine", "data", "prec", "dataFine", "precFine", "titolo", "descr",
    "it", "en", "img", "autore", "peso", ...GRUPPI];
  const MAX_TRATTI = 6;
  const annoOggi = new Date().getUTCFullYear();

  /* Una colonna per campo: centomila oggetti peserebbero molto di più. In tipo, verbo, materie, paesi e continenti
     c'è un numero: la posizione in `tipi`, `verbi` o `valori`. */
  const col = Object.fromEntries(COLONNE.map(c => [c, []]));
  const cercabili = [], id = [], posto = new Map(); // id -> riga
  let indice, tipi, verbi, valori, ordine = [], conDurata = [], completo = false, guasto = false;
  const copertura = new Map(); // anno -> quando è stato approfondito, in secondi

  const semplifica = t => t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  // la parità segue quella dell'elemento Wikidata: decide in quale corsia provare per prima
  const idDi = (qid, tipo) => tipo * 1e10 + qid;

  function aggiungiRiga(r) {
    const chiave = idDi(r.qid, r.tipo);
    if (posto.has(chiave)) return false;
    posto.set(chiave, id.length);
    id.push(chiave);
    const it = r.it === 0 ? r.titolo : r.it, en = r.en === 0 ? r.titolo : r.en;
    for (const c of COLONNE) col[c].push(r[c]);
    col.it[id.length - 1] = it;
    col.en[id.length - 1] = en;
    cercabili.push(semplifica([r.titolo, it, en, r.autore].filter(Boolean).join(" ")));
    if (r.fine !== null) conDurata.push(id.length - 1);
    return true;
  }
  function riordina() {
    ordine = Array.from(id, (_, i) => i).sort((a, b) => col.anno[a] - col.anno[b] || col.peso[b] - col.peso[a]);
  }
  /* prima posizione in `ordine` con anno >= a */
  function dove(a) {
    let da = 0, fino = ordine.length;
    while (da < fino) { const m = (da + fino) >> 1; col.anno[ordine[m]] < a ? da = m + 1 : fino = m; }
    return da;
  }

  const urlWiki = (lingua, titolo) => titolo
    ? `https://${lingua}.wikipedia.org/wiki/` + encodeURIComponent(titolo.replaceAll(" ", "_")).replace(/%(2F|3A|2C)/g, decodeURIComponent)
      .replace(/[!'*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    : null;
  const voci = t => t ? t.split(",") : [];
  function evento(i) {
    return {
      id: id[i], qid: "Q" + col.qid[i], tipo: tipi[col.tipo[i]], verbo: verbi[col.verbo[i]], anno: col.anno[i], fine: col.fine[i],
      data: col.data[i], prec: col.prec[i], dataFine: col.dataFine[i], precFine: col.precFine[i],
      titolo: col.titolo[i], descr: col.descr[i], autore: col.autore[i], peso: col.peso[i],
      img: col.img[i] ? COMMONS + col.img[i] + "?width=640" : null,
      ...Object.fromEntries(GRUPPI.map(g => [g, voci(valori[g][col[g][i]])])),
      it: urlWiki("it", col.it[i]), en: urlWiki("en", col.en[i]), wikidata: "https://www.wikidata.org/wiki/Q" + col.qid[i],
    };
  }

  /* Dai filtri a una funzione riga -> sì/no. Basta una voce scelta per gruppo, e i gruppi valgono insieme.
     Un gruppo assente non filtra; "-" sta per "nessuna voce indicata". */
  function setaccio(filtri) {
    const tipiSi = tipi.map(t => filtri.tipi.has(t));
    const prove = GRUPPI.filter(g => filtri[g]).map(g => {
      const scelte = new Set([...filtri[g]].flatMap(v => v.split(","))); // le nazioni omonime sono una voce sola
      if (g === "paesi") for (const p of [...scelte]) for (const s of indice.storici[p] || []) scelte.add(s);
      const si = valori[g].map(v => v ? v.split(",").some(x => scelte.has(x)) : scelte.has("-"));
      return [col[g], si];
    });
    return i => tipiSi[col.tipo[i]] && prove.every(([c, si]) => si[c[i]]);
  }
  const perPeso = (a, b) => col.peso[b] - col.peso[a];

  /* Avvenimenti della finestra [da, a], i più noti di ogni tratto, più quelli già in corso.
     Si legge anche mezza finestra per lato, così lo scorrimento trova subito qualcosa. */
  function eventi(filtri, da, a) {
    const passa = setaccio(filtri), ampiezza = a - da, tratto = ampiezza / 24, gruppi = new Map();
    let totale = 0;
    for (let k = dove(da - ampiezza / 2); k < ordine.length; k++) {
      const i = ordine[k], anno = col.anno[i];
      if (anno >= a + ampiezza / 2) break;
      if (!passa(i)) continue;
      if (anno >= da && anno < a) totale++;
      const g = Math.floor(anno / tratto + 1e12); // sommando 1e12 un avvenimento sul confine cade sempre nel tratto dopo
      gruppi.has(g) ? gruppi.get(g).push(i) : gruppi.set(g, [i]);
    }
    const comparsa = verbi.indexOf("comparsa");
    return {
      totale,
      eventi: [...gruppi.values()].flatMap(g => g.sort(perPeso).slice(0, 16)).map(evento),
      inCorso: conDurata.filter(i => col.fine[i] > da && col.anno[i] < da && col.verbo[i] !== comparsa && passa(i))
        .sort(perPeso).slice(0, 8).map(evento),
      approfonditi: [...copertura].filter(([y, quando]) => y >= Math.floor(da) && y <= a && coperto(y, quando)).map(([y]) => y),
      cercabile: tratti(...confini(da, a)).length <= MAX_TRATTI,
    };
  }

  /* cento per volta, in ordine di data */
  async function elenco(filtri, da, a, pagina) {
    await tutto;
    const passa = setaccio(filtri), fine = dove(a), scelti = [];
    let salta = pagina * 100;
    for (let k = dove(da); k < fine && scelti.length <= 100; k++) if (passa(ordine[k]) && salta-- <= 0) scelti.push(ordine[k]);
    return { eventi: scelti.slice(0, 100).map(evento), altri: scelti.length > 100 };
  }

  /* primo avvenimento prima (verso < 0) o dopo (verso > 0) un certo anno, con i filtri attivi */
  async function vicino(filtri, anno, verso) {
    await tutto;
    const passa = setaccio(filtri);
    if (verso > 0) { for (let k = dove(anno); k < ordine.length; k++) if (col.anno[ordine[k]] > anno && passa(ordine[k])) return evento(ordine[k]); }
    else for (let k = dove(anno) - 1; k >= 0; k--) if (passa(ordine[k])) return evento(ordine[k]);
    return null;
  }

  async function cerca(testo) {
    const parole = semplifica(testo).split(/\s+/).filter(Boolean).slice(0, 6);
    if (parole.join("").length < 2) return [];
    const trova = () => {
      const trovati = [];
      for (let i = 0; i < cercabili.length; i++) if (parole.every(p => cercabili[i].includes(p))) trovati.push(i);
      return trovati.sort(perPeso).slice(0, 8);
    };
    let trovati = trova();
    if (trovati.length < 8 && !completo) { await tutto; trovati = trova(); } // i meno noti arrivano dopo
    return trovati.map(evento);
  }

  /* Cinque avvenimenti noti del periodo, a caso, con date che non lasciano dubbi sull'ordine. */
  async function quiz(filtri, da, a) {
    await tutto;
    const passa = setaccio(filtri), fine = dove(a), noti = [];
    for (let k = dove(da); k < fine; k++) if (passa(ordine[k])) noti.push(ordine[k]);
    // un titolo come "Terremoto di Haiti del 2010" darebbe la risposta
    const indizio = /\d{2}|secolo|millennio|century/i;
    const adatti = noti.sort(perPeso).slice(0, 400).filter(i => !indizio.test(col.titolo[i]));
    const distacco = (a - da) / 100;
    const incertezza = i => { // intervallo di anni in cui può cadere la data, secondo la sua precisione
      const p = col.prec[i], mezzo = { 11: .003, 10: .05, 9: .5, 8: 5, 7: 50, 6: 1000 }[p] || 10 ** (9 - p) / 2;
      const centro = p === 9 ? Math.floor(col.anno[i]) + .5 : col.anno[i];
      return [centro - mezzo, centro + mezzo];
    };
    const materia = i => valori.materie[col.materie[i]].split(",")[0];
    // prima i più noti e di materie diverse (gli elementi chimici sarebbero ovunque); se non bastano, tutti
    for (const [quanti, perMateria] of [[150, 1], [150, 2], [400, 5]]) {
      const scelti = [];
      const mescolati = adatti.slice(0, quanti).map(i => [Math.random(), i]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
      for (const i of mescolati) {
        const [ini, fin] = incertezza(i);
        if (scelti.filter(s => materia(s.i) === materia(i)).length >= perMateria) continue;
        if (!scelti.every(s => col.qid[s.i] !== col.qid[i] && (ini >= s.fin + distacco || fin <= s.ini - distacco))) continue;
        scelti.push({ i, ini, fin });
        if (scelti.length === 5) return scelti.sort((x, y) => x.ini - y.ini).map(s => {
          const e = evento(s.i);
          if (indizio.test(e.descr)) e.descr = "";
          return e;
        });
      }
    }
    return [];
  }

  /* ------------------------------------------------ cosa si può ancora cercare su Wikidata */
  /* anni interi da cercare per la finestra [da, a] */
  function confini(da, a) {
    da = Math.floor(da); a = Math.min(Math.ceil(a), annoOggi + 1);
    return [da, Math.max(a, da + 1)];
  }
  /* divide un periodo in tratti che Wikidata riesce a cercare in pochi secondi */
  function tratti(da, a) {
    const esiti = [];
    while (da < a) {
      const passo = da >= 1950 ? 5 : da >= 1800 ? 25 : da >= 1000 ? 100 : 2e7;
      const fino = Math.min(a, da + passo, [1000, 1800, 1950, 1e10].find(s => s > da));
      esiti.push([da, fino]);
      da = fino;
    }
    return esiti;
  }
  /* un anno già cercato non si ripete; quello in corso e il precedente si possono rifare dopo un giorno */
  const coperto = (anno, quando) => anno < annoOggi - 1 || Date.now() / 1000 - quando < 86400;

  /* --------------------------------------------------------- memoria del browser (IndexedDB) */
  const CASSETTI = ["eventi", "scartati", "classi", "paesi", "copertura"];
  let memoria;
  const apriMemoria = () => memoria ||= new Promise((si, no) => {
    const r = indexedDB.open("linea-del-tempo", 1);
    r.onupgradeneeded = () => CASSETTI.forEach(c => r.result.createObjectStore(c));
    r.onsuccess = () => si(r.result);
    r.onerror = () => no(r.error);
  });
  /* tutto un cassetto, come [[chiave, valore], …]; vuoto se il browser non concede memoria */
  async function leggi(cassetto) {
    try {
      const t = (await apriMemoria()).transaction(cassetto).objectStore(cassetto);
      const attendi = r => new Promise((si, no) => { r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); });
      const [chiavi, contenuti] = await Promise.all([attendi(t.getAllKeys()), attendi(t.getAll())]);
      return chiavi.map((k, i) => [k, contenuti[i]]);
    } catch { return []; }
  }
  async function conserva(cassetti) {
    try {
      const t = (await apriMemoria()).transaction(Object.keys(cassetti), "readwrite");
      for (const [c, coppie] of Object.entries(cassetti)) for (const [k, v] of coppie) t.objectStore(c).put(v, k);
      await new Promise((si, no) => { t.oncomplete = si; t.onerror = t.onabort = () => no(t.error); });
      return true;
    } catch { return false; } // gli avvenimenti restano comunque fino alla chiusura della pagina
  }

  /* righe con nomi e codici ("evento", "guerra,politica") -> righe con numeri, come nei file */
  function innesta(righe) {
    let n = 0;
    for (const r of righe) {
      const x = { ...r, tipo: tipi.indexOf(r.tipo), verbo: verbi.indexOf(r.verbo) };
      for (const g of GRUPPI) {
        x[g] = valori[g].indexOf(r[g]);
        if (x[g] < 0) x[g] = valori[g].push(r[g]) - 1;
      }
      if (x.tipo >= 0 && x.verbo >= 0 && aggiungiRiga(x)) n++;
    }
    if (n) riordina();
    return n;
  }

  /* ------------------------------------------------------------------------ avvio */
  async function scarica(nome) {
    for (let prova = 0; ; prova++) {
      try {
        const r = await fetch(`dati/${nome}${indice ? "?v=" + indice.versione : ""}`, indice ? {} : { cache: "no-cache" });
        if (!r.ok) throw new Error(`${nome}: HTTP ${r.status}`);
        return await r.json();
      } catch (e) {
        if (prova === 2) throw e;
        await new Promise(f => setTimeout(f, 1000 * (prova + 1)));
      }
    }
  }
  function aggiungiParte(p) {
    for (let i = 0; i < p.qid.length; i++) aggiungiRiga(Object.fromEntries(COLONNE.map(c => [c, p[c][i]])));
    riordina();
  }
  let finito;
  const tutto = new Promise(f => { finito = f; }); // anche se una parte non arriva: si usa quel che c'è

  /* Scarica l'indice e gli avvenimenti più noti; gli altri arrivano mentre già si usa il sito. */
  async function avvia(cambiato) {
    indice = await scarica("indice.json");
    ({ tipi: tipi, verbi, valori } = { ...indice, tipi: Object.keys(indice.tipi) });
    const [prima, miei, mieiPaesi, mieiAnni] = await Promise.all([scarica(indice.parti[0]), leggi("eventi"), leggi("paesi"), leggi("copertura")]);
    for (const [y, quando] of [...indice.copertura, ...mieiAnni]) copertura.set(y, quando);
    aggiungiParte(prima);
    (async () => {
      try {
        for (const nome of indice.parti.slice(1)) { aggiungiParte(await scarica(nome)); cambiato(); }
      } catch { guasto = true; }
      innesta(miei.map(m => m[1])); // per ultimi: se nel frattempo l'archivio li ha accolti, vale la sua versione
      completo = true;
      finito();
      cambiato();
    })();
    // nazioni comparse solo tra gli avvenimenti aggiunti qui
    const note = new Set(indice.paesi.flatMap(p => p.id.split(",")));
    for (const [qid, [nome]] of mieiPaesi) if (!note.has(qid)) {
      const n = miei.filter(m => m[1].paesi.split(",").includes(qid)).length;
      if (n) indice.paesi.push({ id: qid, nome, n });
    }
    const { materie, famiglie, continenti, paesi } = indice;
    return { materie, famiglie, tipi: indice.tipi, continenti, paesi, annoMin: -14e9, annoMax: annoOggi + 1, finestraMin: 1, finestraMax: 2e7 };
  }

  return {
    avvia, eventi, elenco, vicino, cerca, quiz, semplifica,
    // per static/wikidata.js
    scarica, leggi, conserva, innesta, tutto, copertura, coperto, confini, tratti, COMMONS, MAX_TRATTI, annoOggi,
    presenti: () => col.qid,
    get stato() { return guasto ? "Una parte dell'archivio non è arrivata. Ricarica la pagina." : completo ? "" : "Carico gli altri avvenimenti…"; },
  };
})();
