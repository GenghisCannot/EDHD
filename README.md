# EDHD

Fast, minimal, local-first web app for managing physical Magic: The Gathering Commander decks, physically stocktaking them without misclicks, and swapping shared staples across decks.

**Live app:** https://genghiscannot.github.io/EDHD/

## Features

- **Local-First + Cloud Sync:** Works offline immediately via IndexedDB/Firestore offline persistence, with Google Sign-In (`signInWithPopup`) syncing each deck to `users/{uid}/decks/{deckId}` and debouncing rapid stocktake taps by 1.5s.
- **Anti-Misclick Physical Stocktaking:** Dedicated 44px touch targets separated from card inspection, double-tap bounce guard, instant filter-as-you-type search, Screen Wake Lock toggle, floating Undo toast, and missing-card pull shortcuts.
- **Shared Cards & Game-Night Prep:** Tracks non-basic cards across decks by Scryfall `oracleId`, generates a **Prep Deck** pull-list prioritizing inactive decks first, and moves physical copies atomically between decks.
- **Scryfall Integration:** Rate-limited to max 2 requests/second (`500ms` spacing), 75-card batch imports via `POST /cards/collection`, 24-hour local cache, printing switcher, and DFC/MDFC front/back flip previews.
- **1-Click JSON Backups:** Export all decks to JSON and import with Merge or Replace.

## Development

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```
