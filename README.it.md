# TheBigBangTimeline

<p>
  <a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/english-scuro.svg"><img align="right" src="docs/english-chiaro.svg" height="38" alt="English"></picture></a>
  <a href="https://giovannibolla.github.io/TheBigBangTimeline/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/apri-scuro.svg"><img src="docs/apri-chiaro.svg" height="38" alt="Apri TheBigBangTimeline"></picture></a>
</p>

Linea del tempo orizzontale con gli avvenimenti documentati su Wikipedia, dal Big Bang a oggi.
Date, luoghi e materie vengono da [Wikidata](https://www.wikidata.org); testi e immagini delle schede da Wikipedia.

![La linea del tempo dal 4127 a.C. al 2026, con la scheda di YouTube aperta](docs/linea.png)

## Schermate

**Scheda di un avvenimento e lista personale**: immagine e introduzione di Wikipedia, con i link alle fonti.

![Scheda della battaglia di Trafalgar, con la lista personale aperta in basso a destra](docs/scheda.png)

**Tema chiaro**: la preistoria, dal 9025 al 2810 a.C.

![Mesolitico e Neolitico con il tema chiaro e la scheda della patata aperta](docs/preistoria.png)

**Big Bang**: si può risalire fino all'inizio dell'universo. Prima, la linea dice "Ignoto".

![La scheda del Big Bang, circa 13,787 miliardi di anni fa, con il tratto "Ignoto" a sinistra](docs/big-bang.png)

**Filtri per materia e tipo**: le frecce decidono che cosa sta sopra e che cosa sta sotto la linea.

![Il menu Materia, con le categorie, i tipi di avvenimento e le frecce sopra e sotto](docs/filtri-materia.png)

**Filtri per nazione e continente**: qui solo gli avvenimenti italiani.

![Il menu Nazione con la sola Italia selezionata](docs/filtri-nazione.png)

**Quiz**: cinque avvenimenti da rimettere in ordine, dal più antico al più recente.

![Quiz con cinque avvenimenti da riordinare e le date nascoste](docs/quiz.png)

<sub>Foto della patata: [4028mdk09](https://commons.wikimedia.org/wiki/File:Solanum_tuberosum_Mannheim.jpg),
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.it). Le altre immagini nelle schede sono indicate su
Wikimedia Commons come di pubblico dominio.</sub>

## Avvio

Il sito è fatto solo di file statici: HTML, CSS e JavaScript. Non serve un server, basta GitHub Pages o un altro spazio web.

Sul proprio computer i file vanno serviti in locale (aprendo `index.html` con un doppio clic il browser blocca
l'archivio), per esempio con Python:

    python -m http.server 5000

Poi apri <http://localhost:5000>.

All'apertura arrivano i 10.000 avvenimenti più noti (circa 0,7 MB compressi); gli altri 90.000 (circa 5 MB) si caricano
subito dopo, mentre già si usa la linea.

### Aggiornare l'archivio

Serve Python, solo per questo:

    pip install -r strumenti/requirements.txt
    python strumenti/raccogli.py --da-capo       # riscarica da Wikidata (circa mezz'ora)
    python strumenti/raccogli.py --riclassifica  # riapplica classi.py ai dati già scaricati, senza riscaricarli
    python strumenti/esporta.py                  # riscrive i file in dati/ che il sito legge

Se si interrompe, `python strumenti/raccogli.py` riprende da dove era arrivato.

## Uso

- **Zoom** (da 1 a 20 milioni di anni): rotella, pizzico, cursore, `+` e `−`, oppure scrivi il numero di anni.
- **Ricerca**: scrivi un anno (`1927`, `44 a.C.`) o un periodo (`1927-2007`, `300-44 a.C.`) e premi Invio: la linea mostra
  solo quello. Oppure scrivi il nome di un avvenimento.
- **Scorrimento**: trascina, `Maiusc` + rotella, frecce. `‹` e `›` saltano al primo avvenimento fuori dalla finestra.
- **Scheda**: passa sopra un avvenimento; un clic la tiene aperta. `+` lo aggiunge a "La mia lista",
  **Mostra** apre la pagina Wikipedia nella barra laterale.
- **La mia lista**: parte chiusa, si apre dalla barra in basso. "Mostra solo lista" lascia sulla linea solo i suoi avvenimenti, senza tener conto dei filtri; "Copia"
  la copia come testo con i link. Toccare un filtro fa tornare tutto.
- **Elenco (n)**: tutti gli avvenimenti del periodo, anche quelli che non trovano posto sulla linea.
- **Approfondisci questo periodo**: chiede a Wikidata altri avvenimenti e li conserva nel tuo browser: gli altri
  visitatori non li vedono. Fino a 3 anni cerca tutto, anno per
  anno; sui periodi più lunghi ne aggiunge al massimo 1.200 per volta, dai più noti: ripeti la ricerca per averne altri.
- **Filtri**: si vede ciò che è spuntato. Per tenere una voce sola togli la spunta a "Seleziona tutte…" (o alla
  categoria) e rimetti quella che vuoi.
- **Sopra o sotto la linea**: nel menu Materia, `↑` e `↓` accanto a ogni voce. Un secondo clic annulla la scelta.
  Tutto ciò che non hai scelto va dal lato opposto all'ultima scelta (frecce in grigio).
  Se un avvenimento ha una scelta sia per materia sia per tipo, vale quella per materia.
- **Periodi**: gli avvenimenti che durano almeno un anno hanno una barra lunga quanto la durata. Si nascondono dal menu Materia,
  sotto "Tipo di avvenimento".
- **Tema**: il pulsante in alto a destra passa da chiaro a scuro. Finché non lo usi, segue il sistema.
- **Barra in basso**: riduce e riapre le finestre "Periodo e zoom", "Quiz" e "La mia lista".
- **Quiz**: scegli un periodo e rimetti in ordine cinque avvenimenti trascinandoli (o con le frecce della tastiera).
  "Dettagli" mostra immagine e introduzione di Wikipedia, con le date nascoste fino alla fine. Usa i filtri attivi; non
  salva nulla.

Il bordo tratteggiato indica una data incerta (decennio, secolo o millennio). Gli avvenimenti di cui si conosce
solo l'anno sono distribuiti lungo l'anno: la posizione esatta non indica il giorno.

## File

| File | Contenuto |
|---|---|
| `index.html`, `static/style.css` | pagina e stile |
| `static/app.js` | interfaccia |
| `static/archivio.js` | archivio nel browser: filtri, ricerca, elenco, quiz |
| `static/wikidata.js` | "Approfondisci": ricerca su Wikidata e classificazione |
| `dati/` | archivio letto dal sito, generato da `strumenti/esporta.py` |
| `strumenti/` | programmi Python e database per aggiornare l'archivio; il sito non li usa |

I testi di Wikipedia sono CC BY-SA; le immagini hanno licenze proprie.

## Licenza

Il codice è distribuito con [licenza MIT](LICENSE): puoi usarlo, modificarlo e ridistribuirlo liberamente, anche a scopo
commerciale, purché tu mantenga la nota di copyright e la licenza. Per citare il progetto:

> TheBigBangTimeline di giovannibolla — <https://github.com/giovannibolla/TheBigBangTimeline>

I dati di Wikidata sono in pubblico dominio (CC0). I testi e le immagini mostrati nel sito vengono da Wikipedia e
Wikimedia Commons e restano soggetti alle loro licenze (per i testi, CC BY-SA).
