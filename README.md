# Column Sections

Responsive, independently arranged columns for Home Assistant dashboards.

## Development

The root `column-sections.js` is the deployed v0.7.0 baseline, intentionally unchanged during validation. The new bundle is generated at `dist/column-sections.js`.

```sh
npm install
npm run check
```

- `src/index.ts`: custom element registration
- `src/column-sections.ts`: view lifecycle and content placement
- `src/layout.ts`, `src/types.ts`: responsive profiles, layout operations and config types
- `src/layout-editor.ts`: layout dialog
- `src/native-components.ts`: native element loading and contract probes
- `src/ha-adapter.ts`: Lovelace persistence, section editor and native create-section dialog
- `src/connected-sort.ts`: drag/drop transaction and validation
- `src/styles.ts`: view template and styles

The layout, component checks and sortable transaction have strict TypeScript types. The view, dialog and private adapter still use transitional `@ts-nocheck` pending DOM and Home Assistant contract typing. The 46 embedded baseline assertions have been extracted (including two historical row-math checks). New mocked sortable and adapter tests cover lifecycle paths. The additional lifecycle checks reported in the previous development session were not present in the imported file.

Do not deploy until the build and real HA browser smoke tests pass: normal rendering before native editor registration, responsive sizing, edit mode entry/exit, native and fallback controls, stale drag cancellation, section creation and view navigation.
