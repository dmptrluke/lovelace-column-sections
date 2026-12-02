# Development

## Getting started

Requires Node.js 22.13 or later in the 22.x series, or Node.js 24 or newer.

```bash
npm ci
npm run build
```

The compiled JavaScript module is written to `dist/column-sections.js`. Register it as a dashboard resource in your Home Assistant installation.

## Testing

The project uses Vitest and jsdom for automated testing.

```bash
npm test
```

To run the tests in watch mode:

```bash
npm run test:watch
```

Run the complete project checks before submitting changes:

```bash
npm run check
```

This runs formatting checks, ESLint, TypeScript checks, the test suite and the build.

To format the source:

```bash
npm run format
```

## Source

| Module                 | Responsibility                                                     |
| ---------------------- | ------------------------------------------------------------------ |
| `column-sections.ts`   | View lifecycle, responsive rendering and section placement.        |
| `layout.ts`            | Layout resolution and configuration operations.                    |
| `layout-editor.ts`     | Column layout dialog.                                              |
| `connected-sort.ts`    | Drag-and-drop transactions.                                        |
| `ha-adapter.ts`        | Home Assistant frontend integration and configuration persistence. |
| `native-components.ts` | Native component loading and compatibility checks.                 |
| `styles.ts`            | View and editor styles.                                            |

## Home Assistant integration

Column Sections uses Home Assistant's frontend components for section and card rendering, editing, drag-and-drop and native dialogs.

The adapter and sortable controller contain the integration contracts for these components. Some of these interfaces are private to the Home Assistant frontend and may change between releases.

When updating compatibility, consult the corresponding version of the [Home Assistant frontend source](https://github.com/home-assistant/frontend).

## Integration testing

Verify the following against a running Home Assistant installation:

- View rendering and responsive column arrangements.
- Entering edit mode after a fresh page load.
- Native section, card and badge editing.
- Manual and automatic section creation.
- Dragging sections on desktop and mobile.
- Editing and saving each responsive profile.
- Cancelling layout changes and interrupted drags.
- Reordering dashboard views, including moving a Column Sections view across multiple tabs, then editing and saving its layout at the new position.
- Undoing and redoing dashboard view reordering.
- Configuration persistence across page reloads.

## Releases

Update the package version and lockfile for the intended release:

```bash
npm version patch --no-git-tag-version
```

Commit any version changes and create a matching Git tag.

```bash
version="v$(node -p "require('./package.json').version")"
git tag "$version"
git push origin "$version"
```

The release workflow runs the project checks, builds the JavaScript module and creates a draft GitHub release containing `column-sections.js`.

Review the release notes and publish the draft to make the version available through the Marketplace.

## Supply chain

GitHub Actions are pinned to upstream commit SHAs. Dependabot proposes grouped npm and Actions updates; routine npm updates have a seven-day cooldown. Review dependency changes, including the lockfile, before merging.

HACS validation uses an upstream Docker action that still references a mutable container image. It runs in a separate read-only workflow and does not supply release artifacts.

The release workflow builds with read-only repository permissions and attests the generated JavaScript in the publication job. To verify the build provenance of a release asset produced by this workflow, download the asset and run:

```bash
gh attestation verify column-sections.js --repo dmptrluke/lovelace-column-sections
```

Keep immutable releases enabled in GitHub so published release assets and tags cannot be modified. Enable Dependabot alerts, security updates and private vulnerability reporting in the repository settings.
