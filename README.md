# Prompy MVP

Mobile-first local prompt compiler. Core flow: type → detect → chips → rewrite → action.

## Run
- `npm install`
- `npm run dev`
- `npm run test`

## Architecture
- `src/state/reducer.ts`: single editor reducer (`useReducer`) and transitions.
- `src/engine/detection.ts`: deterministic weighted local intent/mode detection.
- `src/engine/rewrite.ts`: IR-style mode-specific renderers (`short`, `detailed`, `image`, `study`, `code`).
- `src/persistence/storage.ts`: localStorage preferences.
- `src/ai/fallbackClient.ts`: future network fallback interface, disabled by default.
- UI components under `src/components/*` for shell/editor/chips/preview/actions/history/presets/settings/announcements.

## Privacy
- Local-first; no network dependency for detection/rewrite.
- Future fallback should use placeholder-redaction before sending.

## Next steps (stubbed)
- IndexedDB retention and cleanup for full history/preset cache.
- Workerized detection pipeline for heavy inputs.
- Native share sheet / keyboard extension adapters.
