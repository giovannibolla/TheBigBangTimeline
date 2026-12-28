"""Accesso a Wikidata, classificazione e salvataggio nel database locale."""
import gzip
import json
import re
import sqlite3
import threading
import time
import unicodedata
import zlib
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

from classi import CONTINENTE_DI, CONTINENTI, GRUPPI, OMINIDI, ORDINE_GRUPPI, RADICI_MATERIE

DB = Path(__file__).parent / "dati" / "eventi.db"
GREZZI = DB.parent / "grezzi.jsonl.gz"  # risposte di Wikidata, per riclassificare senza riscaricare
ENDPOINT = "https://query.wikidata.org/sparql"
# Wikimedia chiede un nome riconoscibile. Se pubblichi il sito aggiungi un tuo contatto.
USER_AGENT = "LineaDelTempo/1.0 (applicazione locale)"
PROP_DATE = ("P585", "P580", "P582", "P575", "P577", "P571", "P569", "P570", "P619")
ENT = "http://www.wikidata.org/entity/"
_slot = threading.Semaphore(4)  # Wikidata accetta al massimo 5 query insieme

SCHEMA = """
CREATE TABLE IF NOT EXISTS eventi(
  id INTEGER PRIMARY KEY, qid TEXT NOT NULL, tipo TEXT NOT NULL, verbo TEXT NOT NULL,
  anno REAL NOT NULL, fine REAL, data TEXT NOT NULL, prec INTEGER NOT NULL,
  data_fine TEXT, prec_fine INTEGER,
  titolo TEXT NOT NULL, descr TEXT, it TEXT, en TEXT, img TEXT, autore TEXT,
  peso REAL NOT NULL, materie TEXT NOT NULL, paesi TEXT NOT NULL, continenti TEXT NOT NULL,
  cerca TEXT NOT NULL, UNIQUE(qid, tipo));
CREATE INDEX IF NOT EXISTS i_anno ON eventi(anno);
CREATE INDEX IF NOT EXISTS i_vista ON eventi(anno, peso, tipo, materie, paesi, continenti, fine, verbo);
CREATE INDEX IF NOT EXISTS i_fine ON eventi(fine) WHERE fine IS NOT NULL;
CREATE TABLE IF NOT EXISTS classi(qid TEXT PRIMARY KEY, genitori TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS paesi(qid TEXT PRIMARY KEY, nome TEXT NOT NULL, continenti TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visti(qid TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS copertura(anno INTEGER PRIMARY KEY, quando REAL NOT NULL);
"""


class ErroreWikidata(RuntimeError):
    pass


def connetti():
    DB.parent.mkdir(exist_ok=True)
    con = sqlite3.connect(DB, timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    return con


def prepara_db():
    con = connetti()
    con.executescript(SCHEMA)
    con.commit()
    con.close()


def _scarica(query, timeout):
    """POST con scadenza complessiva: a volte Wikidata tiene aperta la risposta senza finirla."""
    scadenza = time.monotonic() + timeout
    with requests.post(ENDPOINT, data={"query": query}, timeout=(10, timeout), stream=True,
                       headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"}) as r:
        corpo = bytearray()
        for pezzo in r.iter_content(65536):
            corpo += pezzo
            if time.monotonic() > scadenza:
                raise requests.ReadTimeout("scadenza")
        return r, bytes(corpo)


def sparql(query, timeout=50, tentativi=4):
    """Esegue una query e restituisce una lista di dizionari {variabile: valore}."""
    errore = "nessuna risposta"
    for n in range(tentativi):
        attesa = 2 * (n + 1)
        try:
            with _slot:
                r, corpo = _scarica(query, timeout)
            if r.status_code == 200:
                righe = json.loads(corpo)["results"]["bindings"]
                return [{k: v["value"].removeprefix(ENT) for k, v in x.items()} for x in righe]
            errore = f"HTTP {r.status_code}"
            if r.status_code == 429:
                attesa = min(int(r.headers.get("Retry-After", 10) or 10), 60)
            elif r.status_code == 500 and b"Timeout" in corpo:
                raise ErroreWikidata("timeout")  # inutile ripetere la stessa query
        except (requests.ReadTimeout, requests.ConnectionError) as e:
            if isinstance(e, requests.ConnectTimeout):
                raise ErroreWikidata("irraggiungibile")
            raise ErroreWikidata("timeout")
        except (requests.RequestException, ValueError) as e:
            errore = type(e).__name__
        if n < tentativi - 1:
            time.sleep(attesa)
    raise ErroreWikidata(errore)


# ---------------------------------------------------------------- ricerca ID

def data_xsd(anno):
    return f"{'-' if anno < 0 else ''}{abs(anno):04d}-01-01T00:00:00Z"


def cerca_per_data(prop, da, a, minimo, limite=None, altro="", con_lingue=False):
    """ID (o coppie ID, numero di lingue) degli elementi con `prop` tra gli anni da (incluso) e a (escluso)."""
    if prop == "P575":  # gli asteroidi hanno pagine automatiche in decine di lingue: sommergerebbero le scoperte
        altro += " FILTER NOT EXISTS { ?e wdt:P31 wd:Q3863 }"
    coda = f"ORDER BY DESC(?sl) LIMIT {limite}" if limite else ""
    righe = sparql(f"""SELECT DISTINCT ?e ?sl WHERE {{ hint:Query hint:optimizer "None" .
      ?e wdt:{prop} ?t . hint:Prior hint:rangeSafe true .
      FILTER(?t >= "{data_xsd(da)}"^^xsd:dateTime && ?t < "{data_xsd(a)}"^^xsd:dateTime)
      ?e wikibase:sitelinks ?sl . FILTER(?sl >= {minimo}) {altro} }} {coda}""")
    return [(x["e"], int(x["sl"])) if con_lingue else x["e"] for x in righe]


def cerca_per_notorieta(condizione, da, a):
    """ID degli elementi con un numero di lingue tra da (incluso) e a (escluso)."""
    return [x["e"] for x in sparql(f"""SELECT DISTINCT ?e WHERE {{ hint:Query hint:optimizer "None" .
      ?e wikibase:sitelinks ?sl . hint:Prior hint:rangeSafe true .
      FILTER(?sl >= {da} && ?sl < {a}) {condizione} }}""")]


# ------------------------------------------------------------------ dettagli

def dettagli(ids):
    """Tutto quello che serve sugli elementi, come {qid: {chiave: [valori]}}."""
    date = " UNION ".join(
        f'{{ ?e p:{p} ?s . ?s a wikibase:BestRank; psv:{p} ?n . BIND("{p}" AS ?k) }}' for p in PROP_DATE)
    valori = "VALUES ?e {" + " ".join("wd:" + i for i in ids) + "}"
    q_date = f"""SELECT ?e ?k ?v WHERE {{ hint:Query hint:optimizer "None" . {valori} {date}
      ?n wikibase:timeValue ?t; wikibase:timePrecision ?p; wikibase:timeCalendarModel ?c .
      BIND(CONCAT(STR(?t),"|",STR(?p),"|",STR(?c)) AS ?v) }}"""
    q_testi = f"""SELECT ?e ?k ?v WHERE {{ hint:Query hint:optimizer "None" . {valori}
      {{ ?a schema:about ?e; schema:isPartOf <https://it.wikipedia.org/>; schema:name ?v . BIND("it" AS ?k) }}
      UNION {{ ?a schema:about ?e; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?v . BIND("en" AS ?k) }}
      UNION {{ ?e rdfs:label ?v . FILTER(LANG(?v)="it") BIND("lit" AS ?k) }}
      UNION {{ ?e schema:description ?v . FILTER(LANG(?v)="it") BIND("dit" AS ?k) }}
      UNION {{ ?e schema:description ?v . FILTER(LANG(?v)="en") BIND("den" AS ?k) }}
      UNION {{ ?e wikibase:sitelinks ?v . BIND("sl" AS ?k) }} }}"""
    # un ramo per proprietà: con i percorsi alternativi (P17|P495|…) Wikidata è molto più lento
    diretti = [("tipo", "P31"), ("img", "P18"), ("lavoro", "P106"), ("paese", "P17"), ("paese", "P495"),
               ("paese", "P27"), ("cont", "P30")]
    rami = [f'{{ ?e wdt:{p} ?v . BIND("{k}" AS ?k) }}' for k, p in diretti]
    rami += [f'{{ ?e wdt:P276 ?x . ?x wdt:{p} ?v . BIND("{k}" AS ?k) }}' for k, p in (("paese", "P17"), ("cont", "P30"))]
    for p in ("P50", "P170", "P86", "P57", "P61"):
        rami.append(f'{{ ?e wdt:{p} ?x . ?x wdt:P27 ?v . BIND("paese2" AS ?k) }}')
        rami.append(f'{{ ?e wdt:{p} ?x . ?x rdfs:label ?v . FILTER(LANG(?v)="it") BIND("autore" AS ?k) }}')
    q_legami = (f'SELECT ?e ?k ?v WHERE {{ hint:Query hint:optimizer "None" . {valori} ' + " UNION ".join(rami) + " }")
    out = {i: defaultdict(list) for i in ids}
    for q in (q_date, q_testi, q_legami):
        for r in sparql(q):
            if "v" in r and r["e"] in out and r["v"] not in out[r["e"]][r["k"]]:
                out[r["e"]][r["k"]].append(r["v"])
    return out


# ---------------------------------------------------------------------- date

def _jdn_da_gregoriano(a, m, g):
    k = (14 - m) // 12
    y, n = a + 4800 - k, m + 12 * k - 3
    return g + (153 * n + 2) // 5 + 365 * y + y // 4 - y // 100 + y // 400 - 32045


def _giuliano_da_jdn(j):
    c = j + 32082
    d = (4 * c + 3) // 1461
    e = c - 1461 * d // 4
    m = (5 * e + 2) // 153
    return d - 4800 + m // 10, m + 3 - 12 * (m // 10), e - (153 * m + 2) // 5 + 1


def leggi_data(v):
    """'iso|precisione|calendario' -> (anno astronomico, mese, giorno, precisione).

    Wikidata esporta le date convertite nel calendario gregoriano: quelle
    giuliane al giorno vanno riportate alla forma usata dai libri di storia.
    """
    iso, p, cal = v.split("|")
    try:
        segno = -1 if iso.startswith("-") else 1
        a, m, g = iso.lstrip("+-").split("T")[0].split("-")
        a, m, g, p = segno * int(a), int(m) or 1, int(g) or 1, int(p)
    except ValueError:
        return None
    if p <= 6 and a > -(10 ** (9 - p)) / 10:
        return None  # es. "anno 1000, precisione: milioni di anni": dato inserito male
    if p < 9 and a < 0:
        a += 1  # sotto la precisione dell'anno Wikidata non converte in anni astronomici
    if p >= 11 and cal.endswith("Q1985786"):
        a, m, g = _giuliano_da_jdn(_jdn_da_gregoriano(a, m, g))
    return a, m, g, min(p, 11)


def posizione(d, qid):
    """Anno decimale a cui disegnare la data."""
    a, m, g, p = d
    if p >= 11:
        return a + (m - 1) / 12 + (g - 1) / 372
    if p == 10:
        return a + (m - 0.5) / 12
    if p == 9:  # giorno ignoto: distribuito nell'anno, sempre nello stesso punto
        return a + 0.03 + (zlib.crc32(qid.encode()) % 1000) / 1000 * 0.94
    if p == 8:
        return a // 10 * 10 + 5
    if p == 7:
        return -(-a // 100) * 100 - 50 if a > 0 else (a - 1) // 100 * 100 + 50
    return float(a)


def testo_data(d):
    a, m, g, _ = d
    return f"{a}/{m}/{g}"


# ------------------------------------------------------------ classificazione

class Classi:
    """Albero delle sottoclassi, scaricato una volta e tenuto nel database."""

    def __init__(self, con):
        self.su = {r["qid"]: r["genitori"].split() for r in con.execute("SELECT * FROM classi")}
        self._memo = {}

    def completa(self, con, tipi, livelli=9):
        fronte = {t for t in tipi if t.startswith("Q")}
        for _ in range(livelli):
            nuovi = sorted(t for t in fronte if t not in self.su)
            if nuovi:
                blocchi = [nuovi[i:i + 400] for i in range(0, len(nuovi), 400)]
                with ThreadPoolExecutor(3) as ex:
                    esiti = list(ex.map(self._genitori, blocchi))
                for blocco, trovati in zip(blocchi, esiti):
                    for t in blocco:
                        self.su[t] = trovati.get(t, [])
                        con.execute("INSERT OR REPLACE INTO classi VALUES(?,?)", (t, " ".join(self.su[t])))
                con.commit()
            fronte = {g for t in fronte for g in self.su.get(t, []) if t not in RADICI_MATERIE or t not in GRUPPI}
            if not fronte:
                break
        self._memo.clear()

    @staticmethod
    def _genitori(blocco):
        d = defaultdict(list)
        for r in sparql("SELECT ?e ?v WHERE { VALUES ?e {" + " ".join("wd:" + t for t in blocco)
                        + "} ?e wdt:P279 ?v }"):
            d[r["e"]].append(r["v"])
        return d

    def _sali(self, tipo, radici, massimo=9):
        """Radici più vicine al tipo: ci si ferma al primo livello che ne contiene."""
        visti, fronte = {tipo}, [tipo]
        for _ in range(massimo):
            trovate = [t for t in fronte if t in radici]
            if trovate:
                return trovate
            fronte = list(dict.fromkeys(g for t in fronte for g in self.su.get(t, []) if g not in visti))
            visti.update(fronte)
        return []

    def materie(self, tipi):
        conta = Counter()
        for t in tipi:
            if ("m", t) not in self._memo:
                ms = [m for r in self._sali(t, RADICI_MATERIE) for m in RADICI_MATERIE[r]]
                self._memo["m", t] = list(dict.fromkeys(ms))
            conta.update(self._memo["m", t])
        return [m for m, _ in conta.most_common(4)]

    def gruppo(self, tipi):
        trovati = set()
        for t in tipi:
            if ("g", t) not in self._memo:
                self._memo["g", t] = {GRUPPI[r] for r in self._sali(t, GRUPPI)}
            trovati |= self._memo["g", t]
        return next((g for g in ORDINE_GRUPPI if g in trovati), None)


def scegli_data(valori):
    date = [d for d in map(leggi_data, valori) if d]
    if date and max(d[0] for d in date) - min(d[0] for d in date) > 50 and min(d[0] for d in date) > -1000:
        return None  # ricorrenze (es. i giubilei) o fonti inconciliabili
    return min(date, key=lambda d: (-min(d[3], 9), d[0], -d[3], d[1], d[2])) if date else None


PESI = {"evento": 1.6, "periodo": 1.6, "scoperta": 1.0, "opera": 0.9, "nascita": 0.6, "morte": 0.6}


def avvenimenti(qid, x, classi):
    """Trasforma un elemento Wikidata in zero o più avvenimenti della linea del tempo."""
    if not (x["it"] or x["en"]) or not x["sl"]:
        return []
    lingue = int(x["sl"][0])
    gruppo = classi.gruppo(x["tipo"])
    if gruppo == "escludi" or re.match(r"[A-Z]\w+:\w", (x["it"] or x["en"])[0]):  # pagine di servizio
        return []
    d = {p: scegli_data(x[p]) for p in PROP_DATE}
    esiti = []  # (tipo, verbo, inizio, fine, moltiplicatore)
    if gruppo == "persona":
        if lingue >= 40:
            if d["P569"]:
                esiti.append(("nascita", "nascita", d["P569"], None, 1))
            if d["P570"]:
                esiti.append(("morte", "morte", d["P570"], None, 1))
    elif gruppo == "opera":
        inizio = d["P577"] or d["P571"] or d["P580"] or d["P585"]
        if inizio:
            esiti.append(("opera", "pubblicazione" if d["P577"] else "creazione", inizio, None, 1))
    elif gruppo == "taxon":
        if d["P580"] and d["P580"][0] < -1000 and lingue >= 10:
            esiti.append(("evento", "comparsa", d["P580"], d["P582"], 0.5))
    else:
        if d["P575"]:
            asteroide = "Q3863" in x["tipo"]
            if not asteroide or lingue >= 60:
                esiti.append(("scoperta", "scoperta", d["P575"], None, 0.4 if asteroide else 1))
            avvenuto = d["P585"] or (d["P580"] if gruppo == "evento" else None)
            if avvenuto and avvenuto[0] < d["P575"][0] - 50:  # es. Big Bang, crateri
                esiti.append(("evento", "evento", avvenuto, None, 1))
        elif d["P619"]:
            esiti.append(("scoperta", "lancio", d["P619"], None, 1.3))
        elif gruppo in ("citta", "stato", "org"):
            inizio = d["P571"] or d["P580"]
            if gruppo != "citta" and d["P580"] and d["P582"]:
                esiti.append(("evento", "inizio", d["P580"], d["P582"], 0.3))
            elif inizio and lingue >= 25:
                esiti.append(("evento", "fondazione", inizio, None, 0.12 if gruppo == "citta" else 0.22))
        elif d["P580"] and gruppo in ("evento", "periodo"):
            esiti.append(("evento", "inizio", d["P580"], d["P582"], 1))
        elif d["P585"]:
            esiti.append(("evento", "evento", d["P585"], None, 1))
        elif d["P580"] and d["P582"] and lingue >= 10:  # popoli, lingue, regioni storiche…
            esiti.append(("evento", "inizio", d["P580"], d["P582"], 0.35))
    return [e for e in esiti if posizione(e[2], qid) < time.gmtime().tm_year + 1]


def _maiuscola(t):
    return t[:1].upper() + t[1:]


def _elenco(voci):
    """',a,b,': le virgole ai bordi permettono di cercare ',a,' senza trovare 'ab'."""
    return "," + ",".join(voci) + "," if voci else ""


def semplifica(t):
    t = unicodedata.normalize("NFD", t.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def salva(con, dati, classi):
    """Classifica e scrive gli elementi. Restituisce quanti avvenimenti sono stati salvati."""
    # invenzioni e concetti sono spesso classi essi stessi: contano anche i loro genitori
    concetti = {q for q, x in dati.items() if x["P575"] or not x["tipo"]}
    classi.completa(con, concetti | {t for x in dati.values() for t in x["tipo"] + x["lavoro"]})
    paesi_noti = _completa_paesi(con, {p for x in dati.values() for p in x["paese"] + x["paese2"]})
    n = 0
    for qid, x in dati.items():
        for tipo, verbo, ini, fine, molt in avvenimenti(qid, x, classi):
            persona = tipo in ("nascita", "morte")
            materie = classi.materie(x["lavoro"] if persona else x["tipo"])
            if qid in concetti and materie in ([], ["societa"]):
                materie = classi.materie([qid])
            if verbo == "comparsa" and (x["it"] or x["en"])[0].startswith(OMINIDI):
                materie = ["antropologia"] + materie
            materie = materie or ["scienze" if tipo == "scoperta" else "societa"]
            if verbo == "scoperta" and "invenzioni" not in materie:
                materie = materie + ["invenzioni"]
            if "sport" in materie:
                molt *= 0.4
            paesi = x["paese"] or x["paese2"]
            paesi = [p for p in dict.fromkeys(paesi) if p in paesi_noti][:40]
            cont = {CONTINENTI[c] for c in x["cont"] if c in CONTINENTI}
            if not cont:
                cont = {c for p in paesi for c in paesi_noti[p]}
            it, en = (x["it"] or [None])[0], (x["en"] or [None])[0]
            titolo = _maiuscola((x["lit"] or [it or en])[0])
            descr = _maiuscola((x["dit"] or x["den"] or [""])[0])
            if re.match(r"(NGC|IC|UGC|PGC|HD|HR|LHS|Gliese|Messier|Kepler-|\d+ )[ -]?\w*\d", titolo) and tipo == "scoperta":
                molt *= 0.25  # voci di catalogo: ci sono, ma non coprono il resto
            autore = ", ".join(x["autore"][:2]) or None
            pos, pos_fine = posizione(ini, qid), posizione(fine, qid) if fine else None
            if pos_fine is not None and pos_fine <= pos:
                pos_fine = fine = None
            if verbo == "inizio" and pos_fine is not None and pos_fine - pos >= 0.99:
                tipo = "periodo"
            con.execute(
                "INSERT OR REPLACE INTO eventi(qid,tipo,verbo,anno,fine,data,prec,data_fine,prec_fine,titolo,descr,"
                "it,en,img,autore,peso,materie,paesi,continenti,cerca) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (qid, tipo, verbo, pos, pos_fine, testo_data(ini), ini[3],
                 testo_data(fine) if fine else None, fine[3] if fine else None,
                 titolo, descr, it, en, (x["img"] or [None])[0], autore,
                 int(x["sl"][0]) * PESI[tipo] * molt,
                 _elenco(materie), _elenco(paesi), _elenco(sorted(cont)),
                 semplifica(" ".join(filter(None, (titolo, it, en, autore))))))
            n += 1
        con.execute("INSERT OR IGNORE INTO visti VALUES(?)", (qid,))
    con.commit()
    return n


def _completa_paesi(con, ids):
    noti = {r["qid"]: [c for c in r["continenti"].split(",") if c] or CONTINENTE_DI.get(r["qid"], "").split()
            for r in con.execute("SELECT * FROM paesi")}
    mancanti = sorted(i for i in ids if i.startswith("Q") and i not in noti)
    for i in range(0, len(mancanti), 300):
        blocco = mancanti[i:i + 300]
        nomi, cont = {}, defaultdict(set)
        for r in sparql("SELECT ?e ?it ?en ?k WHERE { VALUES ?e {" + " ".join("wd:" + b for b in blocco) + """}
            OPTIONAL { ?e rdfs:label ?it FILTER(LANG(?it)="it") } OPTIONAL { ?e rdfs:label ?en FILTER(LANG(?en)="en") }
            OPTIONAL { ?e wdt:P30 ?k } }"""):
            nomi[r["e"]] = _maiuscola(r.get("it") or r.get("en") or r["e"])
            if r.get("k") in CONTINENTI:
                cont[r["e"]].add(CONTINENTI[r["k"]])
        for b in blocco:
            if b in nomi:
                noti[b] = sorted(cont[b] or CONTINENTE_DI.get(b, "").split())
                con.execute("INSERT OR REPLACE INTO paesi VALUES(?,?,?)", (b, nomi[b], ",".join(noti[b])))
    con.commit()
    return noti


# --------------------------------------------------------- aggiornamento live

_lucchetto_live = threading.Lock()


def _scarica_e_salva(con, ids):
    """Aggiunge all'archivio gli elementi mai visti, al massimo 1200 per volta."""
    visti = {r["qid"] for r in con.execute("SELECT qid FROM visti")}
    ids = [i for i in ids if i not in visti][:1200]
    blocchi = [ids[i:i + 200] for i in range(0, len(ids), 200)]
    with ThreadPoolExecutor(4) as ex:
        dati = {q: x for parte in ex.map(dettagli, blocchi) for q, x in parte.items()}
    if not dati:
        return 0
    with gzip.open(GREZZI, "at", encoding="utf-8") as f:
        f.writelines(json.dumps(x, ensure_ascii=False) + "\n" for x in dati.items())
    return salva(con, dati, Classi(con))


def coperto(anno, quando):
    """Un anno già cercato non si ripete; quello in corso e il precedente si possono rifare dopo un giorno."""
    return anno < time.gmtime().tm_year - 1 or time.time() - quando < 86400


def tratti(da, a):
    """Divide un periodo in tratti che Wikidata riesce a cercare in pochi secondi."""
    esiti = []
    while da < a:
        passo = 5 if da >= 1950 else 25 if da >= 1800 else 100 if da >= 1000 else 20_000_000
        fino = min(a, da + passo, next(s for s in (1000, 1800, 1950, 10 ** 10) if s > da))
        esiti.append((da, fino))
        da = fino
    return esiti


MAX_TRATTI = 6
# l'archivio contiene già tutto ciò che ha almeno questo numero di lingue: si cerca sotto
SOGLIE = {"P585": (4, 7, 14), "P580": (6, 6, 14), "P575": (20, 20, 20), "P619": (12, 12, 12)}


def approfondisci_periodo(da, a):
    """Aggiunge gli avvenimenti meno noti di un periodo; ripetendo la ricerca si scende ancora."""
    oggi = time.gmtime().tm_year

    def cerca(voce):
        prop, (da, a) = voce
        soglia = SOGLIE[prop][0 if da < 1800 else 1 if da < 1950 else 2]
        tetto = "" if a >= oggi - 1 or da < -500 else f"FILTER(?sl < {soglia})"
        return cerca_per_data(prop, da, a, 2, 6000, tetto, con_lingue=True)

    with _lucchetto_live:
        con = connetti()
        try:
            pezzi = tratti(da, a)
            voci = [(p, t) for p in ("P585", "P580") for t in pezzi]
            voci += [(p, (da, a)) for p, dal in (("P575", 1500), ("P619", 1957)) if a > dal]
            with ThreadPoolExecutor(4) as ex:
                lingue = {q: n for lista in ex.map(cerca, voci) for q, n in lista}
            return _scarica_e_salva(con, sorted(lingue, key=lingue.get, reverse=True))
        finally:
            con.close()


def approfondisci_anno(anno, limite=1200):
    """Cerca su Wikidata altri avvenimenti di un singolo anno, anche poco noti."""
    with _lucchetto_live:
        con = connetti()
        try:
            r = con.execute("SELECT * FROM copertura WHERE anno=?", (anno,)).fetchone()
            if r and coperto(anno, r["quando"]):
                return 0
            with ThreadPoolExecutor(4) as ex:
                liste = list(ex.map(lambda p: cerca_per_data(p, anno, anno + 1, 2, limite),
                                    ("P585", "P580", "P575", "P619")))
            ids = list(dict.fromkeys(i for lista in liste for i in lista))
            n = 0
            while any(ids):  # a blocchi di 1200
                n += _scarica_e_salva(con, ids[:1200])
                ids = ids[1200:]
            con.execute("INSERT OR REPLACE INTO copertura VALUES(?,?)", (anno, time.time()))
            con.commit()
            return n
        finally:
            con.close()
