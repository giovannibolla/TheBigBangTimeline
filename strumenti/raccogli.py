"""Riempie l'archivio locale con gli avvenimenti più rilevanti di Wikidata/Wikipedia.

    python strumenti/raccogli.py            riprende da dove si era fermato
    python strumenti/raccogli.py --da-capo  riscarica tutto da Wikidata
    python strumenti/raccogli.py --riclassifica  riapplica classi.py ai dati già scaricati
"""
import gzip
import json
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed

from wikidata import (DB, GREZZI, Classi, ErroreWikidata, cerca_per_data, cerca_per_notorieta,
                      connetti, dettagli, prepara_db, salva)

OGGI = time.gmtime().tm_year + 1
ELENCO = DB.parent / "elenco.json"


def piani():
    """(funzione, argomenti, da, a): intervalli divisibili a metà se la query è troppo lenta."""
    def date(prop, minimo, *anni):
        for da, a in zip(anni, anni[1:]):
            yield cerca_per_data, (prop, minimo), da, a
    # (proprietà, numero minimo di lingue di Wikipedia, tagli temporali)
    yield from date("P585", 1, -15_000_000_000, -500)
    yield from date("P585", 4, -500, 1000, 1500, 1700, 1800)
    yield from date("P585", 7, 1800, 1850, 1900, 1925, 1950)
    yield from date("P585", 14, *range(1950, OGGI, 6), OGGI)
    yield from date("P580", 3, -15_000_000_000, -500)
    yield from date("P580", 6, -500, 1000, 1500, 1700, 1800, 1850, 1900, 1925, 1950)
    yield from date("P580", 14, *range(1950, OGGI, 8), OGGI)
    yield from date("P575", 20, -15_000_000_000, 1700, 1800, 1850, 1900, 1950, 2000, OGGI)
    yield from date("P619", 12, 1940, 1980, OGGI)
    yield from date("P571", 25, -15_000_000_000, 0, 1000, 1400, 1700)
    yield from date("P571", 35, 1700, 1800, 1850, 1900)
    yield from date("P571", 60, *range(1900, OGGI, 8), OGGI)
    for da, a in ((75, 90), (90, 110), (110, 150), (150, 600)):
        yield cerca_per_notorieta, ("?e wdt:P31 wd:Q5 .",), da, a
    for da, a in ((30, 33), (33, 37), (37, 42), (42, 50), (50, 65), (65, 100), (100, 500)):
        yield cerca_per_notorieta, ("?e wdt:P577 [] .",), da, a


def chiama(f, arg, da, a):
    if f is not cerca_per_data:
        return f(arg[0], da, a)
    return f(arg[0], da, a, arg[1])


def elenca():
    ids, falliti = {}, []
    with ThreadPoolExecutor(4) as ex:
        attivi = {ex.submit(chiama, *p): p for p in piani()}
        while attivi:
            fut = next(as_completed(attivi))
            f, arg, da, a = attivi.pop(fut)
            try:
                trovati = fut.result()
                ids.update(dict.fromkeys(trovati))
                print(f"  {arg[0][:18]:18} {da:>12}..{a:<6} {len(trovati):6}  totale {len(ids)}", flush=True)
            except ErroreWikidata as e:
                if a - da > 1:
                    m = (da + a) // 2
                    for p in ((f, arg, da, m), (f, arg, m, a)):
                        attivi[ex.submit(chiama, *p)] = p
                else:
                    falliti.append((arg[0], da, a, str(e)))
    if falliti:
        print("Intervalli non scaricati:", falliti)
    return list(ids)


def dettagli_prudenti(ids):
    """Se un blocco va in timeout lo divide in due."""
    try:
        return dettagli(ids)
    except ErroreWikidata:
        if len(ids) < 10:
            print("  saltati:", ids)
            return {}
        m = len(ids) // 2
        return {**dettagli_prudenti(ids[:m]), **dettagli_prudenti(ids[m:])}


def riclassifica(con):
    classi = Classi(con)
    con.execute("DELETE FROM eventi")
    blocco = {}
    with gzip.open(GREZZI, "rt", encoding="utf-8") as f:
        for riga in f:
            qid, x = json.loads(riga)
            blocco[qid] = defaultdict(list, x)
            if len(blocco) == 5000:
                salva(con, blocco, classi)
                blocco = {}
    salva(con, blocco, classi)
    print("Avvenimenti in archivio:", con.execute("SELECT COUNT(*) FROM eventi").fetchone()[0])


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    prepara_db()
    con = connetti()
    if "--riclassifica" in sys.argv:
        return riclassifica(con)
    if "--da-capo" in sys.argv:
        con.execute("DELETE FROM visti")
        con.execute("DELETE FROM copertura")
        con.commit()
        ELENCO.unlink(missing_ok=True)
        GREZZI.unlink(missing_ok=True)
    if ELENCO.exists():
        ids = json.loads(ELENCO.read_text())
    else:
        print("1/2 Cerco gli avvenimenti…", flush=True)
        ids = elenca()
        ELENCO.write_text(json.dumps(ids))
    presi = set()
    if GREZZI.exists():
        with gzip.open(GREZZI, "rt", encoding="utf-8") as f:
            presi = {riga[2:riga.index('"', 2)] for riga in f}
    ids = [i for i in ids if i not in presi]
    blocchi = [ids[i:i + 250] for i in range(0, len(ids), 250)]
    print(f"2/2 Scarico i dettagli di {len(ids)} elementi…", flush=True)
    # Classificare richiede altre query: conviene farlo a blocchi grandi.
    classi, da_salvare, fatti, salvati, t = Classi(con), {}, 0, 0, time.time()
    with gzip.open(GREZZI, "at", encoding="utf-8") as f, ThreadPoolExecutor(4) as ex:
        for n, fut in enumerate(as_completed([ex.submit(dettagli_prudenti, b) for b in blocchi]), 1):
            dati = fut.result()
            f.writelines(json.dumps(x, ensure_ascii=False) + "\n" for x in dati.items())
            f.flush()
            da_salvare.update(dati)
            fatti += len(dati)
            if len(da_salvare) >= 15000 or n == len(blocchi):
                salvati += salva(con, da_salvare, classi)
                da_salvare = {}
            print(f"  {fatti}/{len(ids)} elementi, {salvati} avvenimenti, {time.time() - t:.0f}s", flush=True)
    ELENCO.unlink(missing_ok=True)
    print("Fatto. Avvenimenti in archivio:", con.execute("SELECT COUNT(*) FROM eventi").fetchone()[0])


if __name__ == "__main__":
    main()
