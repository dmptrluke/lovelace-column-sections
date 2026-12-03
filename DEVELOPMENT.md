# Development

## Getting started

Requires Node.js 22.13 or later in the 22.x series, or Node.js 24 or newer.

```bash
npm ci
npm run build
```

The production bundle must not include third-party dependencies.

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

## Code documentation and comments

- **Make the flow easy to follow.** Start from the entry point and make the main path visible through clear names and well-ordered code. A new reader should be able to trace an input through the decisions that determine the result.
- **Introduce the module.** Briefly explain its purpose and main responsibilities within the application. Introduce any central concepts a reader needs to understand the code. Leave details to the relevant functions and types.
- **Give each non-trivial named function a short docstring.** Say what the function is for and what callers can rely on. Prefer an accurate, useful contract over a shorter but incomplete description. Include return conditions, mutation, side effects, failure behaviour and assumptions where callers rely on them. Trivial accessors and self-explanatory callbacks do not need redundant documentation.
- **Be precise about who does the work.** A classifier returns a decision. The caller acts on it. Make clear what a function operates on and what it changes. Distinguish calculating a result, modifying local state, updating configuration and persisting changes. Use consistent terminology across related operations.
- **Add chapter markers in longer functions.** Put short comments before meaningful stages so readers can scan the flow. Use whitespace to separate stages where it improves readability. Avoid narrating individual operations.
- **Explain the reasoning where it matters.** Put a brief comment next to a surprising decision, an ordering requirement, an invariant or an assumption the code relies on. Use a small example if it explains the rule faster. Give complex ideas enough explanation to be understood.
- **Keep the wording plain and brief.** State what happens directly. Use technical terms when they add precision. Focus on current behaviour and leave setup instructions, migration details and operational guidance in the project docs.
- **Keep helpers where they clarify the flow.** A helper earns its place by doing one clear job. Combine small helpers when a reader has to jump between them to understand a single operation. Keep separate jobs separate. If documentation exposes unnecessary complexity, consider improving the code rather than adding more comments.
- **Review documentation alongside the code.** Check that comments accurately describe the implementation, communicate useful guarantees and remain consistent with the surrounding code. When revising documentation, preserve useful context and guarantees that remain accurate. Remove comments that merely repeat clear names or expressions.

Review question: Can an unfamiliar developer understand the code's purpose, follow its main path and use its interfaces correctly?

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

The release workflow runs the project checks, builds and attests `column-sections.js`, and creates a draft GitHub release.

Review the release notes and publish the draft to make the version available through the Marketplace.

Verify the provenance of a downloaded release asset:

```bash
gh attestation verify column-sections.js --repo dmptrluke/lovelace-column-sections
```
