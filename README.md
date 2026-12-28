# TheBigBangTimeline

[Italiano](README.it.md)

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
- **Look deeper**: ask Wikidata for more events in a period and keep them.
- **Personal list**, quiz, light and dark theme.

## Run it

```
pip install -r requirements.txt
python app.py
```

Then open http://127.0.0.1:5000. The database is included.

## How it works

`raccogli.py` collects the events with SPARQL queries to Wikidata, classifies them by subject and stores them in SQLite, with indexes made for the timeline. A Flask server answers the page, written in plain JavaScript.

The [Italian README](README.it.md) covers all the controls and how to update the data.

## Licence

Code: MIT, see [LICENSE](LICENSE). Wikidata is in the public domain (CC0). Texts and images from Wikipedia and Wikimedia Commons keep their own licences.
