# Working with `edinstvo-glass-site` (Glassy Docs)

This repository builds and deploys `https://glass.makark.ru` (EN `/docs/` and RU `/ru/docs/`) from static HTML fragments in `content/` via `build.mjs`.

## Build & Engine Resolution

- `build.mjs` reads the engine version and copies `dist/` into `dist/glass/*` (and `SKILL.md` into `dist/SKILL.md`):
  - Locally, if `../edinstvo-glass/dist/index.js` exists, it uses `../edinstvo-glass`.
  - In GitHub Actions CI, it uses `node_modules/@edinstvo/glass`.
- Always bump `@edinstvo/glass` in `package.json` + `package-lock.json` AND sync `public/SKILL.md` when updating docs for a new release.

## Bilingual Content (`EN` + `RU`)

- English pages live in `content/<slug>.html` (`content/index.html` for `/docs/`).
- `translate(slug, raw)` in `build.mjs` checks **`content/ru/<slug>.html` first**.
- If a standalone RU file does not exist, it falls back to `content/ru.json[slug]`, which strictly matches tag counts (`<p>`, `<h2>`, `<th>`, `<b>`, `<span>`, `<td>`).
- **Rule:** Whenever you edit an English page that only exists in `ru.json`, create a standalone `content/ru/<slug>.html` so RU stays in sync and never breaks `ru.json` alignment.
- New sidebar titles or UI labels must also be added to `content/ru.json` under `"ui"`.

## Version Badges (`data-since`)

- `build.mjs` automatically attaches version chips (`<span class="ver-chip">`) to:
  1. Any `<h2>` with `data-since="X.Y.Z"` (and optional `data-kind="updated"`).
  2. The corresponding sidebar item (using the highest `data-since` found in `content/<slug>.html` or `nav` metadata in `build.mjs`).
- Only versions matching the current `major.minor` render chips.
- Always update `data-since="X.Y.Z"` on every modified section (in both EN and RU) so sidebar and TOC badges reflect the latest release.

## Release Checklist for Docs Updates

When documenting a new `@edinstvo/glass` release, check **every** place below — not just the changelog:

1. `package.json` & `package-lock.json` — bump `@edinstvo/glass`.
2. `content/index.html` & `content/ru/index.html` — update `What’s new` / `Что нового` (`data-since="X.Y.Z"`) and cards.
3. `content/changelog.html` & `content/ru/changelog.html` — add new release section at the top.
4. `content/reference.html` & `content/ru/reference.html` — update entrypoints, attributes, properties/methods, CSS vars, exports, and `data-since`.
5. Relevant topic pages (EN + RU): `material`, `lighting`, `performance`, `frameworks`, `debugger`, `optics`, `geometry`, `motion`, `merge`, `adaptation`, `examples`.
6. `content/ai.html`, `content/ru/ai.html`, and `public/SKILL.md`.
7. `public/demo.js` — add new discrete options (selects) to Playground if needed (numeric `ranges` auto-render).
8. `build.mjs` — update `nav` if adding new pages or updating sidebar badges.

## Verification & Deployment

1. Run `npm test` (`node build.mjs && node --test test/build.test.mjs`) — all 6 tests (EN/RU parity, internal links, `llms.txt`, JS syntax, sidebar, HTML escaping) must pass.
2. Push to `Dev`, open a PR to `main`, merge, and fast-forward `Dev` to `main`.
3. **Always verify the GitHub Pages workflow succeeded:**
   ```bash
   gh run list --limit 3
   ```
   If `Deploy` fails (e.g., transient Pages artifact error), re-run it with `gh run rerun <id>` and confirm it finishes green (`✓`).
