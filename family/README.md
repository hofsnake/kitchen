# Family Kitchen (v1)

Live: https://hofsnake.github.io/kitchen/family/

Plain HTML/CSS/JS PWA. Reads `../recipes/manifest.json` (same one the iPad kitchen app uses), so new Foodie recipes appear automatically.
Answers are saved in the phone's localStorage and shared (insert-only) to Supabase table `family_kitchen_answers` via `config.js` (public key, RLS: anon can INSERT only).
Does not touch the root iPad app or /dashboard/.
