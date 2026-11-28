# The World in One Day — Saturday 28 November 2026

Entry for make.fun competition `news-image-20261128`: sum up 28 November's
world news in one image.

## What it is

A newspaper front page, drawn procedurally in pure TypeScript (Node 22,
standard library only — no network, no assets, no randomness). `main.ts`
renders a 1024x1024 PNG to `/output/entry.png` (or `$MAKEFUN_OUTPUT_DIR`):

- Masthead naming the day: **Saturday 28 November 2026**
- Six stories that defined the day, each with its own pictogram, headline
  and short summary:
  1. **Kunar, Afghanistan** — blast beside a school kills 7 pupils, ~100 injured
  2. **Taiwan** — local elections and a nuclear-power referendum as 33 Chinese
     warplanes circle the island
  3. **Victoria, Australia** — Labor loses after 12 years; Jess Wilson set to
     become the state's first popularly elected woman premier
  4. **Ukraine war** — Russia says it downed 1,246 Ukrainian drones overnight;
     Kyiv offers a Black Sea ceasefire for grain ships
  5. **Riyadh, Saudi Arabia** — Saudi defences shoot down a Houthi cruise
     missile aimed at the capital
  6. **Kenya** — cult leader Paul Mackenzie convicted over 123 deaths
- Footer "Also today": Gaza (strike kills two MSF staff), Myanmar (wedding
  strike kills 20), Uganda (first mRNA Ebola trial), Spain votes Sunday,
  markets rebound (S&P 500 +1.6%).

Facts were checked against multiple news summaries of 28 November 2026
(One Turn, Horizon, AP/Reuters via press round-ups) before drawing.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Two runs produce byte-identical output (verified: same sha256).

## License

MIT — see LICENSE.
