# Preview kit

Builds a clickable preview of the app that runs entirely in the browser on sample data
(no Supabase). It copies the current `src/`, swaps the Supabase client for an in-memory
fake (`fake-client.ts`, which mirrors the database rules and triggers) and Next routing
for an in-memory router, then exports a static page.

Not part of the production app. `./build.sh` → `/home/claude/pub`.
