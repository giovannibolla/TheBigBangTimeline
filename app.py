"""Server della linea del tempo.  Avvio: python app.py  ->  http://127.0.0.1:5000"""
import functools
import math
import os
import random
import re
import time
from urllib.parse import quote

import requests
from flask import Flask, Response, jsonify, render_template, request

from classi import FAMIGLIE, MATERIE, PAESI_STORICI, TIPI
from wikidata import (MAX_TRATTI, USER_AGENT, ErroreWikidata, approfondisci_anno, approfondisci_periodo,
                      connetti, coperto, prepara_db, semplifica, tratti)

app = Flask(__name__)
app.json.ensure_ascii = False
app.json.sort_keys = False
app.config["TEMPLATES_AUTO_RELOAD"] = True
prepara_db()

ANNO_MIN, FINESTRA_MIN, FINESTRA_MAX = -14_000_000_000, 1, 20_000_000
CONTINENTI = ["Africa", "America meridionale", "America settentrionale", "Antartide", "Asia", "Europa", "Oceania"]


def url_wiki(lingua, titolo):
    return f"https://{lingua}.wikipedia.org/wiki/{quote(titolo.replace(' ', '_'), safe='/:(),')}" if titolo else None


def come_json(r):
    img = r["img"]
    if img:
        img = img.replace("http://", "https://", 1) + "?width=640"
    return {
        "id": r["id"], "qid": r["qid"], "tipo": r["tipo"], "verbo": r["verbo"], "anno": r["anno"], "fine": r["fine"],
        "data": r["data"], "prec": r["prec"], "dataFine": r["data_fine"], "precFine": r["prec_fine"],
        "titolo": r["titolo"], "descr": r["descr"], "autore": r["autore"], "img": img, "peso": round(r["peso"], 1),
        "materie": [m for m in r["materie"].split(",") if m],
        "paesi": [p for p in r["paesi"].split(",") if p],
        "continenti": [c for c in r["continenti"].split(",") if c],
        "it": url_wiki("it", r["it"]), "en": url_wiki("en", r["en"]),
        "wikidata": "https://www.wikidata.org/wiki/" + r["qid"],
    }


def numero(nome, base=None):
    try:
        v = float(request.args.get(nome, base))
    except (TypeError, ValueError):
        v = math.nan
    if not math.isfinite(v):
        raise ValueError(f"Parametro non valido: {nome}")
    return v


@app.errorhandler(ValueError)
def errore_parametri(e):
    return jsonify(errore=str(e)), 400


def filtri(con):
    """Condizioni SQL dai filtri: basta una voce scelta per gruppo, e i gruppi valgono insieme.

    Un gruppo assente non filtra; "!a,b" vuol dire tutto tranne a e b; "-" sta per "nessuna voce indicata".
    """
    cond, par, scelti = [], [], {}
    if "tipi" in request.args:
        tipi = [t for t in request.args["tipi"].split(",") if t in TIPI]
        cond.append(f"tipo IN ({','.join('?' * len(tipi))})")
        par += tipi
    for gruppo in ("materie", "paesi", "continenti"):
        if gruppo not in request.args:
            continue
        testo = request.args[gruppo]
        voci = {v for v in testo.removeprefix("!").split(",") if v}
        if testo.startswith("!"):
            tutte = {"materie": MATERIE, "continenti": CONTINENTI}.get(gruppo) \
                or [r["qid"] for r in con.execute("SELECT qid FROM paesi")]
            voci = ({*tutte, "-"}) - voci
        if gruppo == "paesi":
            voci |= {s for p in voci for s in PAESI_STORICI.get(p, ())}
        scelti[gruppo] = voci
        cond.append(f"scelto('{gruppo}', {gruppo})")

    @functools.lru_cache(maxsize=None)
    def scelto(gruppo, valori):
        return any(v in scelti[gruppo] for v in valori.strip(",").split(",")) if valori else "-" in scelti[gruppo]

    con.create_function("scelto", 2, scelto, deterministic=True)
    return "".join(" AND " + c for c in cond), par


@app.get("/")
def pagina():
    return render_template("index.html")


@app.get("/api/config")
def config():
    con = connetti()
    conta = {}
    for r in con.execute("SELECT paesi, COUNT(*) n FROM eventi WHERE paesi<>'' GROUP BY paesi"):
        for p in r["paesi"].split(","):
            if p:
                conta[p] = conta.get(p, 0) + r["n"]
    nomi = {r["qid"]: r["nome"] for r in con.execute("SELECT qid, nome FROM paesi")}
    totale = con.execute("SELECT COUNT(*) FROM eventi").fetchone()[0]
    senza_paese = con.execute("SELECT COUNT(*) FROM eventi WHERE paesi=''").fetchone()[0]
    con.close()
    omonimi = {}  # es. i due "Regno d'Italia": una voce sola nel filtro
    for p in conta:
        if p in nomi:
            omonimi.setdefault(nomi[p], []).append(p)
    paesi = [{"id": ",".join(ids), "nome": nome, "n": sum(conta[i] for i in ids)} for nome, ids in omonimi.items()]
    paesi.sort(key=lambda p: -p["n"])
    paesi.append({"id": "-", "nome": "Senza nazione indicata", "n": senza_paese})
    return jsonify(
        materie=[{"id": k, "nome": n, "famiglia": f} for k, (n, f) in MATERIE.items()],
        famiglie=FAMIGLIE, tipi=TIPI, continenti=CONTINENTI, totale=totale,
        paesi=paesi,
        annoMin=ANNO_MIN, annoMax=time.gmtime().tm_year + 1, finestraMin=FINESTRA_MIN, finestraMax=FINESTRA_MAX)


def confini(da, a):
    """Anni interi da cercare online per la finestra [da, a]."""
    da, a = math.floor(da), min(math.ceil(a), time.gmtime().tm_year + 1)
    return da, max(a, da + 1)


@app.get("/api/eventi")
def eventi():
    """Avvenimenti della finestra [da, a], i più noti di ogni tratto, più quelli già in corso.

    Si legge anche mezza finestra per lato, così lo scorrimento trova subito qualcosa.
    """
    da, a = numero("da"), numero("a")
    ampiezza = a - da
    if not 0 < ampiezza <= FINESTRA_MAX * 1.01:
        raise ValueError("La finestra deve essere tra 1 e 20 milioni di anni")
    con = connetti()
    cond, par = filtri(con)
    tratto = ampiezza / 24
    totale = con.execute(f"SELECT COUNT(*) FROM eventi WHERE anno>=? AND anno<?{cond}", (da, a, *par)).fetchone()[0]
    righe = con.execute(f"""SELECT * FROM eventi WHERE id IN (SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY CAST(anno/? + 1e12 AS INTEGER) ORDER BY peso DESC) k
        FROM eventi WHERE anno>=? AND anno<?{cond}) WHERE k<=16)""",
                        (tratto, da - ampiezza / 2, a + ampiezza / 2, *par)).fetchall()
    in_corso = con.execute(f"""SELECT * FROM eventi WHERE fine>? AND anno<? AND verbo<>'comparsa'{cond} ORDER BY peso DESC LIMIT 8""",
                           (da, da, *par)).fetchall()
    anni = [r["anno"] for r in con.execute("SELECT * FROM copertura WHERE anno>=? AND anno<=?", (math.floor(da), a))
            if coperto(r["anno"], r["quando"])]
    con.close()
    return jsonify(totale=totale, eventi=[come_json(r) for r in righe],
                   inCorso=[come_json(r) for r in in_corso], approfonditi=anni,
                   cercabile=len(tratti(*confini(da, a))) <= MAX_TRATTI)


@app.get("/api/elenco")
def elenco():
    da, a, pagina_n = numero("da"), numero("a"), max(0, int(numero("pagina", 0)))
    con = connetti()
    cond, par = filtri(con)
    righe = con.execute(f"SELECT * FROM eventi WHERE anno>=? AND anno<?{cond} ORDER BY anno, peso DESC LIMIT 101 OFFSET ?",
                        (da, a, *par, pagina_n * 100)).fetchall()
    con.close()
    return jsonify(eventi=[come_json(r) for r in righe[:100]], altri=len(righe) > 100)


@app.get("/api/vicino")
def vicino():
    """Primo avvenimento prima (verso=-1) o dopo (verso=1) un certo anno, con i filtri attivi."""
    anno, avanti = numero("anno"), numero("verso") > 0
    con = connetti()
    cond, par = filtri(con)
    r = con.execute(f"SELECT * FROM eventi WHERE anno{'>' if avanti else '<'}?{cond} "
                    f"ORDER BY anno {'ASC' if avanti else 'DESC'} LIMIT 1", (anno, *par)).fetchone()
    con.close()
    return jsonify(evento=come_json(r) if r else None)


@app.get("/api/cerca")
def cerca():
    parole = semplifica(request.args.get("q", "")).split()[:6]
    if not parole or len("".join(parole)) < 2:
        return jsonify(eventi=[])
    con = connetti()
    righe = con.execute("SELECT * FROM eventi WHERE " + " AND ".join("instr(cerca, ?)" for _ in parole)
                        + " ORDER BY peso DESC LIMIT 8", parole).fetchall()
    con.close()
    return jsonify(eventi=[come_json(r) for r in righe])


def incertezza(r):
    """Intervallo di anni in cui può cadere la data, secondo la sua precisione."""
    mezzo = {11: 0.003, 10: 0.05, 9: 0.5, 8: 5, 7: 50, 6: 1000}.get(r["prec"]) or 10 ** (9 - r["prec"]) / 2
    centro = math.floor(r["anno"]) + 0.5 if r["prec"] == 9 else r["anno"]
    return centro - mezzo, centro + mezzo


@app.get("/api/quiz")
def quiz():
    """Cinque avvenimenti noti del periodo, a caso, con date che non lasciano dubbi sull'ordine."""
    da, a = numero("da"), numero("a")
    if da >= a:
        raise ValueError("Periodo non valido")
    con = connetti()
    cond, par = filtri(con)
    righe = con.execute(f"SELECT * FROM eventi WHERE anno>=? AND anno<?{cond} ORDER BY peso DESC LIMIT 400",
                        (da, a, *par)).fetchall()
    con.close()
    # un titolo come "Terremoto di Haiti del 2010" darebbe la risposta
    indizio = re.compile(r"\d{2}|secolo|millennio|century", re.I)
    adatti = [r for r in righe if not indizio.search(r["titolo"])]
    distacco = (a - da) / 100
    # prima i più noti e di materie diverse (gli elementi chimici sarebbero ovunque); se non bastano, tutti
    for quanti, per_materia in ((150, 1), (150, 2), (400, 5)):
        scelti = []
        for r in random.sample(adatti[:quanti], len(adatti[:quanti])):
            i, f = incertezza(r)
            materia = r["materie"].split(",")[1]
            if sum(s["materie"].split(",")[1] == materia for s, _, _ in scelti) >= per_materia:
                continue
            if all(r["qid"] != s["qid"] and (i >= sf + distacco or f <= si - distacco)
                   for s, si, sf in scelti):
                scelti.append((r, i, f))
            if len(scelti) == 5:
                eventi = [come_json(s[0]) for s in sorted(scelti, key=lambda s: s[1])]
                for e in eventi:
                    if indizio.search(e["descr"] or ""):
                        e["descr"] = ""
                return jsonify(eventi=eventi)
    return jsonify(eventi=[])


@app.get("/anteprima/<int:id_>/<any(it, en):lingua>")
def anteprima(id_, lingua):
    """La pagina Wikipedia di un avvenimento, senza script, da mostrare in un riquadro.

    Passa dal server perché caricata direttamente in un riquadro Wikipedia può restare vuota.
    """
    con = connetti()
    r = con.execute("SELECT it, en FROM eventi WHERE id=?", (id_,)).fetchone()
    con.close()
    if not r or not r[lingua]:
        return "Pagina non trovata", 404
    sito = f"https://{lingua}.wikipedia.org"
    try:
        ris = requests.get(f"{sito}/wiki/{quote(r[lingua].replace(' ', '_'), safe='')}", params={"useskin": "minerva"},
                           headers={"User-Agent": USER_AGENT}, timeout=12)
        ris.raise_for_status()
    except requests.RequestException:
        return Response("<p style='font:16px sans-serif;padding:20px'>Wikipedia non risponde. Riprova tra poco.</p>", 502)
    h = re.sub(r"<script\b.*?</script>", "", ris.content.decode("utf-8", "replace"), flags=re.S | re.I)
    h = re.sub(r'((?:href|src|srcset|poster|action)=")//', r"\1https://", h)
    h = re.sub(r'((?:href|src|srcset|poster|action)=")/(?!/)', rf"\1{sito}/", h)
    h = re.sub(r'<a\b(?=[^>]*\shref="(?!#))', '<a target="_blank" rel="noopener noreferrer"', h)
    if request.args.get("tema") == "scuro":  # il tema scuro è quello di Wikipedia
        h = h.replace("skin-theme-clientpref-day", "skin-theme-clientpref-night", 1)
    # via intestazione, menu e avvisi: resta la voce
    h = h.replace("</head>", "<style>.header-container,.minerva-header,.page-actions-menu,.minerva__tab-container,"
                  ".minerva-footer,.mw-footer,#siteNotice,.banner-container,.mw-editsection,.last-modified-bar"
                  "{display:none!important}</style></head>", 1)
    return Response(h, headers={"Content-Security-Policy": "script-src 'none'; form-action 'none'",
                                "Referrer-Policy": "no-referrer"})


@app.post("/api/approfondisci/<anno>")
def approfondisci(anno):
    """Chiede a Wikidata altri avvenimenti di un anno e li aggiunge all'archivio."""
    anno = int(anno)
    if not -5000 <= anno <= time.gmtime().tm_year:
        raise ValueError("Anno fuori intervallo")
    try:
        return jsonify(nuovi=approfondisci_anno(anno))
    except ErroreWikidata as e:
        return jsonify(errore=f"Wikidata non risponde ({e})"), 502



@app.post("/api/approfondisci-periodo")
def approfondisci_p():
    """Come sopra, ma per una finestra di più anni: trova via via gli avvenimenti meno noti."""
    da, a = confini(numero("da"), numero("a"))
    if len(tratti(da, a)) > MAX_TRATTI:
        raise ValueError("Periodo troppo ampio")
    try:
        return jsonify(nuovi=approfondisci_periodo(da, a))
    except ErroreWikidata as e:
        return jsonify(errore=f"Wikidata non risponde ({e})"), 502


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), threaded=True)
