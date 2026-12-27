# Catalogue search

The server renders 24 cards. The browser adds another batch near the end of the grid. The Show more button also works without IntersectionObserver. Browser Find and crawlers see only rendered cards. In-app search checks all species and forms, including cards outside the rendered batch.

The index caches names, types, Dex numbers, generation and defensive matchups per game. A form must pass all selected filters. The generation filter uses the form's introduction when one exists. The legendary list covers the supported National Dex through 905 and excludes Mythical species and Ultra Beasts.

A missing type is one absent from the other slots. Defensive coverage counts an attack type when no other member resists it or has an immunity. The game type chart determines both.

In Progress Planner, Before next gym uses availability at the selected gym checkpoint. No trading requires a route without an in-game trade. Player trades are already excluded by the solver. Details show all routes.

## Checkpoint access

The catalogue reads compiled summaries, so it needs no solver. Team checks, the timeline and the details need every route. The worker starts the live solver when the Progress Planner opens, before the player picks a Pokémon.

The solver grows each context from a smaller one that it already solved. `attempts.ts` records which rules already ran on which proofs, so a larger context runs only the new combinations. A changed access rule or a higher level limit runs the rule again.

## Production data

Run `npm run build` to validate the maintained data, compile the catalogue and checkpoint files, type-check the project and prerender the page. The compiler shares repeated rows within each game. It checks both level policies and validates cached files against the current data and compiler fingerprint. Generated files live under `public/catalogues` and `public/availability`. The development server can use the live solver if summaries are absent.

Shared links open in preview. Edits stay in the preview until you choose Save as my team. Local copies use the browser's storage and the last team selected for each game opens on return.
