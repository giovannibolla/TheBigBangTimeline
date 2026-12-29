# TheBigBangTimeline

<p>
  <a href="README.it.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/italiano-scuro.svg"><img align="right" src="docs/italiano-chiaro.svg" height="38" alt="Italiano"></picture></a>
  <a href="https://giovannibolla.github.io/TheBigBangTimeline/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/open-scuro.svg"><img src="docs/open-chiaro.svg" height="38" alt="Open TheBigBangTimeline"></picture></a>
</p>

A horizontal timeline of almost 100,000 events, from the Big Bang to today.
Dates, places and subjects come from [Wikidata](https://www.wikidata.org), texts and images from Wikipedia. The interface is in Italian.

![The timeline from 4127 BC to 2026, with an event card open](docs/linea.png)

| | |
|---|---|
| ![Event card and personal list](docs/scheda.png)<br>Event card and personal list | ![Big Bang](docs/big-bang.png)<br>Back to the Big Bang |
| ![Filters by country](docs/filtri-nazione.png)<br>Filters: only events in Italy | ![Quiz](docs/quiz.png)<br>Quiz: put five events in order |

## Features

- **Zoom** from 1 year to 20 million years, by mouse, touch or keyboard.
- **Search** by year, period or name, for example `1927`, `300-44 a.C.` or an event.
- **Filters** by subject, type of event, country and continent. You choose what goes above and below the line.
- **Event cards** with the Wikipedia introduction and links to the sources.
- **Look deeper**: ask Wikidata for more events in a period and keep them in your browser.
- **Personal list**, quiz, light and dark theme.

## Run it

The site is made of static files only. To run it on your computer, serve the folder, for example with Python:

```
python -m http.server 5000
```

Then open http://localhost:5000. The data is included.

## How it works

The page is written in plain JavaScript. It downloads the 10,000 best-known events first and the rest in the background, then filters and searches them in the browser. "Look deeper" queries Wikidata directly from the browser.

The Python tools in `strumenti/` are only needed to update the data: they collect the events with SPARQL queries to Wikidata, classify them by subject, store them in SQLite and export the files the site reads.

The [Italian README](README.it.md) covers all the controls and how to update the data.

## Licence

Code: MIT, see [LICENSE](LICENSE). Wikidata is in the public domain (CC0). Texts and images from Wikipedia and Wikimedia Commons keep their own licences.
