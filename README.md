# Gargoyle Quotes

Quoting and project app for Gargoyle home automation. It covers the whole job from the client's floor plan to the proposal, ordering, installation and handover. It runs as a single-page Claude artifact.

## Layout

- `index.html`: the built app, exactly as published.
- `src/`: the source that `build.py` joins into `index.html`.
  - `template.html`: the page shell.
  - `style.css`: all styles.
  - The `.js` modules are joined in this order: `engine`, `app`, `zone`, `zoho`, `notion`, `workflow`, `outputs`, `ui`, `features`, `more`, `pdf`, `last`.
  - A later module may re-assign a function from an earlier one to change its behaviour.

## Build

```
python3 build.py
```

## Main modules

| File | What it does |
|---|---|
| engine.js | Price list, packages and the quote engine (devices per room, hubs, curtains, VRF, circuit boxes) |
| app.js | Core state, floor-plan reading, zones and quote views |
| zone.js | Room drawings, device placement, legend |
| zoho.js / notion.js | Zoho Books (prices, estimates, sales and purchase orders) and Notion project sync |
| workflow.js | Steps, undo/redo, stages, payments |
| outputs.js / pdf.js | Client page, job sheet, proposal PDF |
| ui.js | Home and project screens |
| features.js / more.js / last.js | Samples, curtains, quick quote, follow-ups, photo checklist, client view, fitting checklist, handover pack |

**Keep this repository private.** It contains supplier costs and margins.
