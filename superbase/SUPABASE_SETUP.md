# ChitFlow cloud setup

1. Create a Supabase project. Run supabase.sql once in SQL Editor.
2. In Authentication > Users create your admin email/password user. Disable public signup if this is private.
3. Copy .env.example to .env.local. Set the project URL and public anon/publishable key (never service role).
4. Run npm install (updates the existing lockfile), npm test, npm run dev. For deployment configure the same public environment variables.
5. Sign in, create a named chit or copy existing browser history (only available on the original browser and origin). Open a chit and use the existing pages. Excel export is inside History. Export before migrating.
   Cloud data is stored as one JSONB snapshot per chit, protected by owner RLS. Writes are serialized with revision checks; conflicts stop writes and allow recovery JSON download. There is no live cross-device merge. Wait for Cloud saved before closing. Recovery JSON is for manual recovery, not Excel import.
   Known limitations: legacy Excel importer still requires two groups and does not restore all snapshot/winner metadata; handwritten records with missing bids cannot be imported as complete records. Member roster/manual bid/undo and component refactor not implemented. Financial and storage unit tests passed locally; Excel tests, production build and live Supabase integration not run because dependencies are unavailable here. Verify before real use.
