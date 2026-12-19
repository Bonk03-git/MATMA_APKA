# Matura rozszerzona z matematyki: teoria, zadania, haki

Statyczna strona bez logowania i backendu. Treść jest w `data/*.json`, a `js/app.js` ją wyświetla.

## Podgląd lokalny

Otwarcie `index.html` z dysku nie zadziała (przeglądarka blokuje wczytywanie JSON). Uruchom serwer w tym folderze:

```
python -m http.server 8000
```

i wejdź na http://localhost:8000

Zakładka Tablica pokazuje `pdf/wybrane-wzory-matematyczne-cke.pdf` (źródło: cke.gov.pl, formuła 2023). Nową wersję wystarczy podmienić pod tą samą nazwą.

## Dane

- `chapters.json`: 13 działów podstawy programowej, Dz.U. 2024 poz. 1019 (`id`, `number`, `title`, `sections[]`, `requirements.P[]`, `requirements.R[]` = wymagania w skrócie, numeracja jak w ustawie)
- `concepts.json`: zagadnienia (`id`, `chapter`, `section`, `title`, `formula_latex`, `explanation_latex`, `figure`, `level`, `basis` = punkt ustawy, np. `VIII P 5`, albo `dowody P 8` dla listy twierdzeń z dowodami)
- `tasks.json`: zadania (`id`, `source`, `origin` = `cke`/`own`, `points`, `kind`, `concepts[]`, `text`, `solution_steps[]`, `answer`, `figure`, `figure_solution`, `note`)
- `hooks.json`: haki (`id`, `chapter`, `title`, `latex`, `proof`, `concepts[]`, `tasks[]`, `figure`, `level`, `tables_note` = czego z tego haka nie ma w tablicach CKE; niewyświetlane, wymagane)

Poziom (`level`): `P` = zakres podstawowy, `R` = rozszerzony, `+` = dodatek spoza podstawy. Teoria i haki układają się same według działów z `chapters.json`.

Wzory w tekstach zapisujemy w `$…$` (KaTeX). Znaki `<` i `>` we wzorach to `\lt` i `\gt`.
Rysunek: `{w, h, alt, svg, labels: [{x, y, size, color, text}]}`, gdzie `svg` to wnętrze znacznika `<svg>` bez `<text>`, a etykiety mają środek w punkcie `(x, y)`.

Praktyka, wyzwania i działy zadania liczą się same z listy `concepts`. Zadanie z jednym zagadnieniem to praktyka.

Po każdej zmianie danych:

```
node tools/check.mjs
```
