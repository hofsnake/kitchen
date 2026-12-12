# Family Kitchen (v2: personal apps)

Live: https://hofsnake.github.io/kitchen/family/

Each family member sets up their own kitchen app on their phone: their name ("Jen's Kitchen"), a color theme, an icon with their initial, favorite foods, foods they skip, allergies, weather location and music.

- Plain HTML/CSS/JS, no build step. Everything personal is saved in the phone's localStorage.
- Recipes come from `../recipes/manifest.json` (same list as the iPad app). Ingredients come from `ingredients.json`.
- `ingredients.json` is built from the recipe PDFs with `tools/extract_ingredients.py` (needs poppler-utils). Run it again from the repo root after adding recipes: `python3 family/tools/extract_ingredients.py`.
- Cards: clock and greeting, weather (Open-Meteo, with the National Weather Service as a backup), kitchen timers, music (Rick's Pandora stations plus Pandora and Apple Music links for their picks), On TV tonight (`../tv.json`), Mavs and Cowboys games, countdowns and headlines (`../dashboard/*.json`). Each card can be hidden in Settings.
- Answers are shared insert-only to the Supabase table `family_kitchen_answers` through `config.js`, which holds a public key. Row-level security only allows inserts.
- Does not touch the root iPad app, /dashboard/ or recipes/.
