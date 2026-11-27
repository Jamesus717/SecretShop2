# Salvage 2026-11-27
- `cutter-brand/0001-per-league-branding.patch`: commit 1079b13 from local-only branch `james/cutter-brand` ("Highlight cutter: per-league branding from the data folder"). Touches `tools/highlight-cutter/*`, which only exists on `james/overnight-pipeline`. Apply there with `git am`.
- Social cards generator (patch 7.42 PNG cards) is cherry-picked onto this branch from local-only `james/social-cards`.
- `james/match-finder` (playoffs wheel fix) NOT salvaged: `js/playoffs.js` no longer exists after the React redesign.
