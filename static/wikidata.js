/* "Approfondisci questo periodo": cerca altri avvenimenti su Wikidata, li classifica e li aggiunge all'archivio.
   Si carica solo quando serve. Le regole sono quelle di strumenti/wikidata.py: se ne cambi una, cambia anche l'altra. */
const ENDPOINT = "https://query.wikidata.org/sparql", ENT = "http://www.wikidata.org/entity/";
const FOTO = "http://commons.wikimedia.org/wiki/Special:FilePath/";
const PROP_DATE = ["P585", "P580", "P582", "P575", "P577", "P571", "P569", "P570", "P619"];

class ErroreWikidata extends Error {}
const dormi = ms => new Promise(f => setTimeout(f, ms));
const div = (a, b) => Math.floor(a / b);
const blocchi = (v, n) => Array.from({ length: Math.ceil(v.length / n) }, (_, i) => v.slice(i * n, i * n + n));

/* Wikidata accetta al massimo 5 richieste insieme */
let liberi = 4;
const inFila = [];
async function conPosto(f) {
  if (liberi) liberi--; else await new Promise(si => inFila.push(si));
  try { return await f(); } finally { inFila.length ? inFila.shift()() : liberi++; }
}

/* Esegue una query e restituisce una lista di oggetti {variabile: valore}. */
async function sparql(query, tentativi = 4) {
  let errore = "nessuna risposta";
  for (let n = 0; n < tentativi; n++) {
    let attesa = 2000 * (n + 1);
    try {
      const [stato, corpo] = await conPosto(async () => {
        const r = await fetch(ENDPOINT, { method: "POST", body: new URLSearchParams({ query }),
          headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(50000) });
        return [r.status, await r.text()];
      });
      if (stato === 200) return JSON.parse(corpo).results.bindings.map(x =>
        Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.value.startsWith(ENT) ? v.value.slice(ENT.length) : v.value])));
      errore = "HTTP " + stato;
      if (stato === 429) attesa = 10000 * (n + 1);
      else if (stato === 500 && corpo.includes("Timeout")) throw new ErroreWikidata("timeout"); // inutile ripetere la stessa query
    } catch (e) {
      if (e instanceof ErroreWikidata) throw e;
      if (e.name === "TimeoutError") throw new ErroreWikidata("timeout");
      errore = e.message; // rete assente, o troppe richieste: il browser non dice quale delle due
    }
    if (n < tentativi - 1) await dormi(attesa);
  }
  throw new ErroreWikidata(errore);
}

/* ------------------------------------------------------------------ ricerca e dettagli */
const dataXsd = anno => `${anno < 0 ? "-" : ""}${String(Math.abs(anno)).padStart(4, "0")}-01-01T00:00:00Z`;

/* coppie [ID, numero di lingue] degli elementi con `prop` tra gli anni da (incluso) e a (escluso) */
async function cercaPerData(prop, da, a, minimo, limite, altro = "") {
  if (prop === "P575") altro += " FILTER NOT EXISTS { ?e wdt:P31 wd:Q3863 }"; // gli asteroidi sommergerebbero le scoperte
  const righe = await sparql(`SELECT DISTINCT ?e ?sl WHERE { hint:Query hint:optimizer "None" .
    ?e wdt:${prop} ?t . hint:Prior hint:rangeSafe true .
    FILTER(?t >= "${dataXsd(da)}"^^xsd:dateTime && ?t < "${dataXsd(a)}"^^xsd:dateTime)
    ?e wikibase:sitelinks ?sl . FILTER(?sl >= ${minimo}) ${altro} } ORDER BY DESC(?sl) LIMIT ${limite}`);
  return righe.map(x => [x.e, Number(x.sl)]);
}

/* tutto quello che serve sugli elementi, come {qid: {chiave: [valori]}} */
async function dettagli(ids) {
  const valori = "VALUES ?e {" + ids.map(i => "wd:" + i).join(" ") + "}", testa = `SELECT ?e ?k ?v WHERE { hint:Query hint:optimizer "None" . ${valori} `;
  const date = PROP_DATE.map(p => `{ ?e p:${p} ?s . ?s a wikibase:BestRank; psv:${p} ?n . BIND("${p}" AS ?k) }`).join(" UNION ");
  const qDate = `${testa}${date} ?n wikibase:timeValue ?t; wikibase:timePrecision ?p; wikibase:timeCalendarModel ?c .
    BIND(CONCAT(STR(?t),"|",STR(?p),"|",STR(?c)) AS ?v) }`;
  const qTesti = `${testa}
    { ?a schema:about ?e; schema:isPartOf <https://it.wikipedia.org/>; schema:name ?v . BIND("it" AS ?k) }
    UNION { ?a schema:about ?e; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?v . BIND("en" AS ?k) }
    UNION { ?e rdfs:label ?v . FILTER(LANG(?v)="it") BIND("lit" AS ?k) }
    UNION { ?e schema:description ?v . FILTER(LANG(?v)="it") BIND("dit" AS ?k) }
    UNION { ?e schema:description ?v . FILTER(LANG(?v)="en") BIND("den" AS ?k) }
    UNION { ?e wikibase:sitelinks ?v . BIND("sl" AS ?k) } }`;
  // un ramo per proprietà: con i percorsi alternativi (P17|P495|…) Wikidata è molto più lento
  const rami = [["tipo", "P31"], ["img", "P18"], ["lavoro", "P106"], ["paese", "P17"], ["paese", "P495"], ["paese", "P27"], ["cont", "P30"]]
    .map(([k, p]) => `{ ?e wdt:${p} ?v . BIND("${k}" AS ?k) }`);
  for (const [k, p] of [["paese", "P17"], ["cont", "P30"]]) rami.push(`{ ?e wdt:P276 ?x . ?x wdt:${p} ?v . BIND("${k}" AS ?k) }`);
  for (const p of ["P50", "P170", "P86", "P57", "P61"]) rami.push(`{ ?e wdt:${p} ?x . ?x wdt:P27 ?v . BIND("paese2" AS ?k) }`,
    `{ ?e wdt:${p} ?x . ?x rdfs:label ?v . FILTER(LANG(?v)="it") BIND("autore" AS ?k) }`);
  const out = Object.fromEntries(ids.map(i => [i, {}]));
  for (const q of [qDate, qTesti, testa + rami.join(" UNION ") + " }"]) for (const r of await sparql(q)) {
    if (!("v" in r) || !(r.e in out)) continue;
    const lista = out[r.e][r.k] ||= [];
    if (!lista.includes(r.v)) lista.push(r.v);
  }
  return out;
}

/* ------------------------------------------------------------------------------ date */
function jdnDaGregoriano(a, m, g) {
  const k = div(14 - m, 12), y = a + 4800 - k, n = m + 12 * k - 3;
  return g + div(153 * n + 2, 5) + 365 * y + div(y, 4) - div(y, 100) + div(y, 400) - 32045;
}
function giulianoDaJdn(j) {
  const c = j + 32082, d = div(4 * c + 3, 1461), e = c - div(1461 * d, 4), m = div(5 * e + 2, 153);
  return [d - 4800 + div(m, 10), m + 3 - 12 * div(m, 10), e - div(153 * m + 2, 5) + 1];
}
/* "iso|precisione|calendario" -> [anno astronomico, mese, giorno, precisione].
   Wikidata esporta le date convertite nel calendario gregoriano: quelle giuliane al giorno vanno riportate
   alla forma usata dai libri di storia. */
function leggiData(v) {
  const [iso, prec, cal] = v.split("|");
  const m0 = iso.match(/^([+-]*)(\d+)-(\d+)-(\d+)T/);
  if (!m0) return null;
  let a = (iso.startsWith("-") ? -1 : 1) * Number(m0[2]), m = Number(m0[3]) || 1, g = Number(m0[4]) || 1;
  const p = Number(prec);
  if (p <= 6 && a > -(10 ** (9 - p)) / 10) return null; // es. "anno 1000, precisione: milioni di anni": dato inserito male
  if (p < 9 && a < 0) a += 1; // sotto la precisione dell'anno Wikidata non converte in anni astronomici
  if (p >= 11 && cal.endsWith("Q1985786")) [a, m, g] = giulianoDaJdn(jdnDaGregoriano(a, m, g));
  return [a, m, g, Math.min(p, 11)];
}
const TAVOLA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = t => { let c = 0xffffffff; for (const x of new TextEncoder().encode(t)) c = TAVOLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/* anno decimale a cui disegnare la data */
function posizione([a, m, g, p], qid) {
  if (p >= 11) return a + (m - 1) / 12 + (g - 1) / 372;
  if (p === 10) return a + (m - .5) / 12;
  if (p === 9) return a + .03 + (crc32(qid) % 1000) / 1000 * .94; // giorno ignoto: distribuito nell'anno, sempre nello stesso punto
  if (p === 8) return div(a, 10) * 10 + 5;
  if (p === 7) return a > 0 ? Math.ceil(a / 100) * 100 - 50 : div(a - 1, 100) * 100 + 50;
  return a;
}
function scegliData(valori = []) {
  const date = valori.map(leggiData).filter(Boolean), anni = date.map(d => d[0]);
  if (!date.length) return null;
  if (Math.max(...anni) - Math.min(...anni) > 50 && Math.min(...anni) > -1000) return null; // ricorrenze o fonti inconciliabili
  const chiave = d => [-Math.min(d[3], 9), d[0], -d[3], d[1], d[2]];
  return date.reduce((x, y) => {
    const kx = chiave(x), ky = chiave(y), i = kx.findIndex((v, n) => v !== ky[n]);
    return i >= 0 && ky[i] < kx[i] ? y : x;
  });
}

/* ------------------------------------------------------------------- classificazione */
/* `regole` viene da dati/approfondisci.json; `su` è l'albero delle sottoclassi: classe -> genitori */
export function classificatore(regole, su) {
  const memo = new Map();
  /* radici più vicine al tipo: ci si ferma al primo livello che ne contiene */
  function sali(tipo, radici) {
    const visti = new Set([tipo]);
    let fronte = [tipo];
    for (let n = 0; n < 9; n++) {
      const trovate = fronte.filter(t => t in radici);
      if (trovate.length) return trovate;
      fronte = [...new Set(fronte.flatMap(t => (su.get(t) || []).filter(g => !visti.has(g))))];
      fronte.forEach(g => visti.add(g));
    }
    return [];
  }
  const ricorda = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  return {
    dimentica: () => memo.clear(),
    materie(tipi) {
      const conta = new Map();
      for (const t of tipi) for (const m of ricorda("m" + t, () => [...new Set(sali(t, regole.radiciMaterie).flatMap(r => regole.radiciMaterie[r]))]))
        conta.set(m, (conta.get(m) || 0) + 1);
      return [...conta].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
    },
    gruppo(tipi) {
      const trovati = new Set(tipi.flatMap(t => ricorda("g" + t, () => sali(t, regole.gruppi).map(r => regole.gruppi[r]))));
      return regole.ordineGruppi.find(g => trovati.has(g)) || null;
    },
  };
}

const PESI = { evento: 1.6, periodo: 1.6, scoperta: 1, opera: .9, nascita: .6, morte: .6 };

/* trasforma un elemento Wikidata in zero o più avvenimenti: [tipo, verbo, inizio, fine, moltiplicatore] */
function avvenimenti(qid, x, classi) {
  const nome = (x.it || x.en || [])[0];
  if (!nome || !x.sl) return [];
  const lingue = Number(x.sl[0]), tipi = x.tipo || [], gruppo = classi.gruppo(tipi);
  if (gruppo === "escludi" || /^[A-Z][\p{L}\p{N}_]+:[\p{L}\p{N}_]/u.test(nome)) return []; // pagine di servizio
  const d = Object.fromEntries(PROP_DATE.map(p => [p, scegliData(x[p])])), esiti = [];
  if (gruppo === "persona") {
    if (lingue >= 40) {
      if (d.P569) esiti.push(["nascita", "nascita", d.P569, null, 1]);
      if (d.P570) esiti.push(["morte", "morte", d.P570, null, 1]);
    }
  } else if (gruppo === "opera") {
    const inizio = d.P577 || d.P571 || d.P580 || d.P585;
    if (inizio) esiti.push(["opera", d.P577 ? "pubblicazione" : "creazione", inizio, null, 1]);
  } else if (gruppo === "taxon") {
    if (d.P580 && d.P580[0] < -1000 && lingue >= 10) esiti.push(["evento", "comparsa", d.P580, d.P582, .5]);
  } else if (d.P575) {
    const asteroide = tipi.includes("Q3863");
    if (!asteroide || lingue >= 60) esiti.push(["scoperta", "scoperta", d.P575, null, asteroide ? .4 : 1]);
    const avvenuto = d.P585 || (gruppo === "evento" ? d.P580 : null);
    if (avvenuto && avvenuto[0] < d.P575[0] - 50) esiti.push(["evento", "evento", avvenuto, null, 1]); // es. Big Bang, crateri
  } else if (d.P619) esiti.push(["scoperta", "lancio", d.P619, null, 1.3]);
  else if (["citta", "stato", "org"].includes(gruppo)) {
    const inizio = d.P571 || d.P580;
    if (gruppo !== "citta" && d.P580 && d.P582) esiti.push(["evento", "inizio", d.P580, d.P582, .3]);
    else if (inizio && lingue >= 25) esiti.push(["evento", "fondazione", inizio, null, gruppo === "citta" ? .12 : .22]);
  } else if (d.P580 && ["evento", "periodo"].includes(gruppo)) esiti.push(["evento", "inizio", d.P580, d.P582, 1]);
  else if (d.P585) esiti.push(["evento", "evento", d.P585, null, 1]);
  else if (d.P580 && d.P582 && lingue >= 10) esiti.push(["evento", "inizio", d.P580, d.P582, .35]); // popoli, lingue, regioni storiche…
  return esiti.filter(e => posizione(e[2], qid) < new Date().getUTCFullYear() + 1);
}

const maiuscola = t => { const [c = ""] = t; return c.toUpperCase() + t.slice(c.length); };
const concetto = x => !!x.P575 || !x.tipo; // spesso sono classi essi stessi: contano anche i loro genitori

/* gli avvenimenti di un elemento, pronti per l'archivio. `paesi`: qid -> [nome, continenti] */
export function righeDi(qid, x, regole, classi, paesi) {
  return avvenimenti(qid, x, classi).map(([tipo, verbo, ini, fine, molt]) => {
    let materie = classi.materie((tipo === "nascita" || tipo === "morte" ? x.lavoro : x.tipo) || []);
    if (concetto(x) && (!materie.length || materie.join() === "societa")) materie = classi.materie([qid]);
    if (verbo === "comparsa" && regole.ominidi.some(o => (x.it || x.en)[0].startsWith(o))) materie = ["antropologia", ...materie];
    if (!materie.length) materie = [tipo === "scoperta" ? "scienze" : "societa"];
    if (verbo === "scoperta" && !materie.includes("invenzioni")) materie = [...materie, "invenzioni"];
    if (materie.includes("sport")) molt *= .4;
    const nazioni = [...new Set(x.paese || x.paese2 || [])].filter(p => paesi.has(p)).slice(0, 40);
    let cont = (x.cont || []).filter(c => c in regole.continenti).map(c => regole.continenti[c]);
    if (!cont.length) cont = nazioni.flatMap(p => paesi.get(p)[1]);
    const it = x.it?.[0] ?? null, en = x.en?.[0] ?? null, titolo = maiuscola(x.lit?.[0] ?? it ?? en);
    if (tipo === "scoperta" && /^(NGC|IC|UGC|PGC|HD|HR|LHS|Gliese|Messier|Kepler-|\d+ )[ -]?[\p{L}\p{N}_]*\d/u.test(titolo)) molt *= .25; // voci di catalogo
    const anno = posizione(ini, qid);
    let annoFine = fine ? posizione(fine, qid) : null;
    if (annoFine !== null && annoFine <= anno) annoFine = fine = null;
    if (verbo === "inizio" && annoFine !== null && annoFine - anno >= .99) tipo = "periodo";
    const img = x.img?.[0];
    return {
      qid: Number(qid.slice(1)), tipo, verbo, anno, fine: annoFine, data: ini.slice(0, 3).join("/"), prec: ini[3],
      dataFine: fine ? fine.slice(0, 3).join("/") : null, precFine: fine ? fine[3] : null,
      titolo, descr: maiuscola(x.dit?.[0] ?? x.den?.[0] ?? ""), it, en,
      img: img?.startsWith(FOTO) ? img.slice(FOTO.length) : null, // "valore sconosciuto" non è un'immagine
      autore: (x.autore || []).slice(0, 2).join(", ") || null, peso: Number(x.sl[0]) * PESI[tipo] * molt,
      materie: materie.join(), paesi: nazioni.join(), continenti: [...new Set(cont)].sort().join(),
    };
  });
}

/* ------------------------------------------------------------- ricerca di altri avvenimenti */
let pronto;
/* regole, albero delle classi, nazioni ed elementi già visti: dai file del sito e dalla memoria del browser */
export const prepara = () => pronto ||= (async () => {
  const [regole, mieClassi, mieiPaesi, scartati] = await Promise.all([
    Archivio.scarica("approfondisci.json"), Archivio.leggi("classi"), Archivio.leggi("paesi"), Archivio.leggi("scartati"), Archivio.tutto]);
  const su = new Map(Object.entries(regole.classi).map(([q, g]) => ["Q" + q, g ? g.split(" ").map(x => "Q" + x) : []]));
  for (const [q, g] of mieClassi) if (!su.has(q)) su.set(q, g);
  const paesi = new Map([...mieiPaesi, ...Object.entries(regole.paesi)]);
  const visti = new Set(Archivio.presenti());
  let q = 0;
  for (const passo of regole.scartati) visti.add(q += passo);
  for (const [n] of scartati) visti.add(n);
  return { regole, su, paesi, visti, classi: classificatore(regole, su) };
})().catch(e => { pronto = null; throw e; });

async function completaClassi({ regole, su, classi }, tipi) {
  const nuove = [];
  let fronte = new Set([...tipi].filter(t => t.startsWith("Q")));
  for (let livello = 0; livello < 9 && fronte.size; livello++) {
    const mancanti = [...fronte].filter(t => !su.has(t)).sort();
    await Promise.all(blocchi(mancanti, 400).map(async b => {
      const righe = await sparql("SELECT ?e ?v WHERE { VALUES ?e {" + b.map(t => "wd:" + t).join(" ") + "} ?e wdt:P279 ?v }");
      const genitori = new Map(b.map(t => [t, []]));
      for (const r of righe) if (/^Q\d+$/.test(r.v)) genitori.get(r.e)?.push(r.v);
      for (const [t, g] of genitori) { su.set(t, g); nuove.push([t, g]); }
    }));
    fronte = new Set([...fronte].filter(t => !(t in regole.radiciMaterie) || !(t in regole.gruppi)).flatMap(t => su.get(t) || []));
  }
  classi.dimentica();
  return nuove;
}

async function completaPaesi({ regole, paesi }, ids) {
  const nuovi = [];
  for (const b of blocchi([...ids].filter(i => /^Q\d+$/.test(i) && !paesi.has(i)).sort(), 300)) {
    const trovati = new Map();
    for (const r of await sparql("SELECT ?e ?it ?en ?k WHERE { VALUES ?e {" + b.map(q => "wd:" + q).join(" ") + `}
      OPTIONAL { ?e rdfs:label ?it FILTER(LANG(?it)="it") } OPTIONAL { ?e rdfs:label ?en FILTER(LANG(?en)="en") }
      OPTIONAL { ?e wdt:P30 ?k } }`)) {
      const v = trovati.get(r.e) || [maiuscola(r.it || r.en || r.e), new Set()];
      if (r.k in regole.continenti) v[1].add(regole.continenti[r.k]);
      trovati.set(r.e, v);
    }
    for (const [q, [nome, cont]] of trovati) {
      const v = [nome, cont.size ? [...cont].sort() : (regole.continenteDi[q] || "").split(" ").filter(Boolean)];
      paesi.set(q, v);
      nuovi.push([q, v]);
    }
  }
  return nuovi;
}

/* aggiunge all'archivio gli elementi mai visti, al massimo 1200 per volta */
async function scaricaEAggiungi(tutti) {
  const s = await prepara();
  const ids = tutti.filter(i => /^Q\d+$/.test(i) && !s.visti.has(Number(i.slice(1)))).slice(0, 1200);
  if (!ids.length) return 0;
  const dati = Object.assign({}, ...await Promise.all(blocchi(ids, 200).map(dettagli)));
  const elementi = Object.entries(dati);
  const tipi = new Set(elementi.flatMap(([q, x]) => [...concetto(x) ? [q] : [], ...x.tipo || [], ...x.lavoro || []]));
  const classi = await completaClassi(s, tipi);
  const paesi = await completaPaesi(s, new Set(elementi.flatMap(([, x]) => [...x.paese || [], ...x.paese2 || []])));
  const righe = [], scartati = [];
  for (const [q, x] of elementi) {
    const r = righeDi(q, x, s.regole, s.classi, s.paesi), n = Number(q.slice(1));
    r.length ? righe.push(...r) : scartati.push([n, 1]);
    s.visti.add(n);
  }
  const aggiunti = Archivio.innesta(righe);
  await Archivio.conserva({ eventi: righe.map(r => [`${r.qid}/${r.tipo}`, r]), scartati, classi, paesi });
  return aggiunti;
}

// l'archivio contiene già tutto ciò che ha almeno questo numero di lingue: si cerca sotto
const SOGLIE = { P585: [4, 7, 14], P580: [6, 6, 14], P575: [20, 20, 20], P619: [12, 12, 12] };

/* gli avvenimenti meno noti di un periodo; ripetendo la ricerca si scende ancora */
export async function approfondisciPeriodo(inizio, fine) {
  const [da, a] = Archivio.confini(inizio, fine), pezzi = Archivio.tratti(da, a);
  if (pezzi.length > Archivio.MAX_TRATTI) throw new Error("Periodo troppo ampio");
  const ricerche = ["P585", "P580"].flatMap(p => pezzi.map(t => [p, ...t]));
  for (const [p, dal] of [["P575", 1500], ["P619", 1957]]) if (a > dal) ricerche.push([p, da, a]);
  const lingue = new Map();
  for (const lista of await Promise.all(ricerche.map(([p, x, y]) => {
    const soglia = SOGLIE[p][x < 1800 ? 0 : x < 1950 ? 1 : 2];
    return cercaPerData(p, x, y, 2, 6000, y >= Archivio.annoOggi - 1 || x < -500 ? "" : `FILTER(?sl < ${soglia})`);
  }))) for (const [q, n] of lista) lingue.set(q, n);
  return scaricaEAggiungi([...lingue].sort((x, y) => y[1] - x[1]).map(x => x[0]));
}

/* altri avvenimenti di un singolo anno, anche poco noti */
export async function approfondisciAnno(anno) {
  if (Archivio.copertura.has(anno) && Archivio.coperto(anno, Archivio.copertura.get(anno))) return 0;
  const liste = await Promise.all(["P585", "P580", "P575", "P619"].map(p => cercaPerData(p, anno, anno + 1, 2, 1200)));
  let n = 0;
  for (const b of blocchi([...new Set(liste.flat().map(x => x[0]))], 1200)) n += await scaricaEAggiungi(b);
  const quando = Math.floor(Date.now() / 1000);
  Archivio.copertura.set(anno, quando);
  await Archivio.conserva({ copertura: [[anno, quando]] });
  return n;
}
