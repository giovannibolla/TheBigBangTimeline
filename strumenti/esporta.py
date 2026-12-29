"""Trasforma l'archivio (strumenti/dati/eventi.db) nei file che il sito scarica nel browser (dati/*.json).

    python strumenti/esporta.py
"""
import json
import time
from pathlib import Path

from classi import (CONTINENTE_DI, CONTINENTI, FAMIGLIE, GRUPPI, MATERIE, OMINIDI, ORDINE_GRUPPI,
                    PAESI_STORICI, RADICI_MATERIE, TIPI)
from wikidata import connetti

USCITA = Path(__file__).parent.parent / "dati"
PRIMA_PARTE, ALTRE_PARTI = 10_000, 18_000  # i più noti arrivano subito, gli altri mentre già si usa il sito
VERBI = ["evento", "inizio", "comparsa", "fondazione", "scoperta", "lancio", "pubblicazione", "creazione", "nascita", "morte"]
COMMONS = "http://commons.wikimedia.org/wiki/Special:FilePath/"


def scrivi(nome, dati):
    testo = json.dumps(dati, ensure_ascii=False, separators=(",", ":"))
    (USCITA / nome).write_text(testo, encoding="utf-8", newline="\n")
    print(f"  {nome:20} {len(testo.encode()) / 1e6:6.2f} MB")


def corto(x):
    """1969.0 -> 1969: meno caratteri da scaricare."""
    return None if x is None else int(x) if x == int(x) else round(x, 5)


def main():
    USCITA.mkdir(exist_ok=True)
    for vecchio in USCITA.glob("*.json"):
        vecchio.unlink()
    con = connetti()
    righe = con.execute("SELECT * FROM eventi ORDER BY peso DESC, id").fetchall()
    valori = {g: sorted({r[g].strip(",") for r in righe}) for g in ("materie", "paesi", "continenti")}
    posto = {g: {v: i for i, v in enumerate(vs)} for g, vs in valori.items()}
    tipi = list(TIPI)

    def parte(rs):
        return {
            "qid": [int(r["qid"][1:]) for r in rs], "tipo": [tipi.index(r["tipo"]) for r in rs],
            "verbo": [VERBI.index(r["verbo"]) for r in rs],
            "anno": [corto(r["anno"]) for r in rs], "fine": [corto(r["fine"]) for r in rs],
            "data": [r["data"] for r in rs], "prec": [r["prec"] for r in rs],
            "dataFine": [r["data_fine"] for r in rs], "precFine": [r["prec_fine"] for r in rs],
            "titolo": [r["titolo"] for r in rs], "descr": [r["descr"] or "" for r in rs],
            # 0 = uguale al titolo
            "it": [0 if r["it"] == r["titolo"] else r["it"] for r in rs],
            "en": [0 if r["en"] == r["titolo"] else r["en"] for r in rs],
            # "valore sconosciuto" su Wikidata non è un'immagine
            "img": [r["img"][len(COMMONS):] if (r["img"] or "").startswith(COMMONS) else None for r in rs],
            "autore": [r["autore"] for r in rs], "peso": [corto(round(r["peso"], 3)) for r in rs],
            **{g: [posto[g][r[g].strip(",")] for r in rs] for g in valori},
        }

    tagli = [0, PRIMA_PARTE, *range(PRIMA_PARTE + ALTRE_PARTI, len(righe), ALTRE_PARTI), len(righe)]
    parti = []
    for n, (da, a) in enumerate(zip(tagli, tagli[1:])):
        parti.append(f"eventi-{n}.json")
        scrivi(parti[-1], parte(righe[da:a]))

    # nazioni del filtro: le omonime (es. i due "Regno d'Italia") sono una voce sola
    conta = {}
    for r in righe:
        for p in filter(None, r["paesi"].split(",")):
            conta[p] = conta.get(p, 0) + 1
    paesi_noti = {r["qid"]: r for r in con.execute("SELECT * FROM paesi")}
    omonimi = {}
    for p in conta:
        if p in paesi_noti:
            omonimi.setdefault(paesi_noti[p]["nome"], []).append(p)
    paesi = sorted(({"id": ",".join(ids), "nome": nome, "n": sum(conta[i] for i in ids)} for nome, ids in omonimi.items()),
                   key=lambda p: -p["n"])
    paesi.append({"id": "-", "nome": "Senza nazione indicata", "n": sum(not r["paesi"] for r in righe)})

    scrivi("indice.json", {
        "versione": int(time.time()), "parti": parti, "totale": len(righe),
        "materie": [{"id": k, "nome": n, "famiglia": f} for k, (n, f) in MATERIE.items()],
        "famiglie": FAMIGLIE, "tipi": TIPI, "verbi": VERBI, "continenti": sorted(set(CONTINENTI.values())),
        "paesi": paesi, "storici": PAESI_STORICI, "valori": valori,
        "copertura": [[r["anno"], int(r["quando"])] for r in con.execute("SELECT * FROM copertura ORDER BY anno")],
    })

    # serve solo a chi preme "Approfondisci": elementi già scartati e regole per classificare quelli nuovi
    presenti = {r["qid"] for r in righe}
    scartati = sorted(int(r["qid"][1:]) for r in con.execute("SELECT qid FROM visti") if r["qid"] not in presenti)
    scrivi("approfondisci.json", {
        "scartati": [b - a for a, b in zip([0, *scartati], scartati)],  # differenze: numeri più corti
        "classi": {r["qid"][1:]: r["genitori"].replace("Q", "") for r in con.execute("SELECT * FROM classi")},
        "paesi": {q: [r["nome"], [c for c in r["continenti"].split(",") if c] or CONTINENTE_DI.get(q, "").split()]
                  for q, r in paesi_noti.items()},
        "radiciMaterie": RADICI_MATERIE, "gruppi": GRUPPI, "ordineGruppi": ORDINE_GRUPPI,
        "ominidi": OMINIDI, "continenti": CONTINENTI, "continenteDi": CONTINENTE_DI,
    })
    con.close()


if __name__ == "__main__":
    main()
