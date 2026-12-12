# Family Kitchen (v2.1: personal apps)

Live: https://hofsnake.github.io/kitchen/family/

Each family member opens the plain link and does their own first-run setup on their own phone; their hearts, grocery list and answers are saved on that phone. Each family member sets up their own kitchen app on their phone: their name ("Jen's Kitchen"), a color theme, an icon with their initial, favorite foods, foods they skip, allergies, weather location and music.

- Plain HTML/CSS/JS, no build step. Everything personal is saved in the phone's localStorage.
- Recipes come from `../recipes/manifest.json` (same list as the iPad app). Ingredients come from `ingredients.json`.
- `ingredients.json` is built from the recipe PDFs with `tools/extract_ingredients.py` (needs poppler-utils).

## Adding a new recipe (keep ingredients working)

1. Add the PDF to `recipes/` and its entry to `recipes/manifest.json`, as usual for the iPad app.
2. From the repo root, run: `python3 family/tools/extract_ingredients.py`. This rebuilds `family/ingredients.json`. The last line lists any recipe still missing ingredients.
3. Open the new recipe in the family app. If it says "No ingredient list", the card is probably a scan with no text: add its ingredients to `family/ingredients.json` by hand (see `bacon-jam-roasted-potatoes-original-2015` for an example).

Until then the recipe still shows, but it has no grocery ingredients and allergy checks can't read it.

- Cards: clock and greeting, weather (Open-Meteo, with the National Weather Service as a backup), kitchen timers, music (stations for their picks; setup and Settings have a "music app" picker: Apple Music, Spotify, Pandora, iHeartRadio, YouTube Music, Amazon Music, or none, which uses a web search), On TV tonight (`../tv.json`), Mavs and Cowboys games, countdowns and headlines (`../dashboard/*.json`). Each card can be hidden in Settings.
- Answers are shared insert-only to the Supabase table `family_kitchen_answers` through `config.js`, which holds a public key. Row-level security only allows inserts.
- Does not touch the root iPad app, /dashboard/ or recipes/.
