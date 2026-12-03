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

## Code structure and design

- **Preserve behaviour, not implementation.** Treat existing code as reference material, not a constraint. Distinguish genuine compatibility requirements from unnecessary legacy baggage. Prefer the simplest coherent architecture over the smallest possible diff.
- **Design for the target platform.** Use the language, framework and platform's strengths. Prefer established capabilities over custom mechanisms that serve the same purpose.
- **Make the main path easy to follow.** Start from the entry point and arrange code so a reader can trace an input through the decisions and operations that determine the result. Keep the main flow visible rather than distributing it across layers of indirection.
- **Use meaningful names.** Name functions, variables and types according to their roles in the application. Use consistent terminology for related concepts. Prefer names that communicate purpose over names that describe incidental implementation details.
- **Keep responsibilities clear.** Each function, class and module should have a coherent purpose. Separate calculating a result from acting on it where that distinction matters. Keep application policy separate from the mechanisms used to implement it.
- **Make state and ownership clear.** Establish where information is held, who can modify it and when changes take effect. Distinguish calculated results, local state, configuration and persisted data. Avoid maintaining multiple representations of the same state without a clear need.
- **Keep related code together.** Arrange code according to its conceptual relationships and the paths readers follow through it. Keep operations near their callers when that helps understanding. Avoid rigid ordering conventions that separate closely related code. Put shared concepts in an appropriate common location.
- **Separate functions visually.** Leave a blank line between function or method definitions, including their documentation. Use blank lines within longer functions to separate meaningful stages.
- **Keep helpers where they clarify the flow.** A helper earns its place by doing one clear job. Combine small helpers when a reader has to jump between them to understand a single operation. Extract substantial operations when doing so makes the calling code easier to understand. Keep separate jobs separate.
- **Keep helper interfaces coherent.** Pass the information a helper needs to perform its responsibility. Avoid passing multiple representations of the same information where one can be derived directly from another.
- **Make decisions and failure paths visible.** Keep important conditions, validation and error handling easy to locate. Use straightforward control flow and avoid unnecessary nesting. Handle realistic failures at the appropriate layer.
- **Keep complexity proportionate.** Introduce abstractions, dependencies, configuration options and additional state when they serve an identifiable purpose. Avoid designing for hypothetical requirements at the expense of current readability.
- **Prefer meaningful improvements.** Evaluate changes by whether they make the implementation easier to understand, use or maintain. Do not rearrange code, introduce helpers or rename concepts solely to satisfy a structural convention.
- **Improve the code where documentation exposes complexity.** If an operation is difficult to explain, consider whether its structure or responsibilities need improvement. Do not compensate for unnecessarily complicated code with more comments.

## Documentation and comments

- **Introduce the module.** Briefly explain its purpose and main responsibilities within the application. Introduce any central concepts a reader needs to understand the code. Leave details to the relevant functions and types.
- **Give each non-trivial named function a short docstring.** Say what the function is for and what callers can rely on. Include return conditions, mutation, side effects, failure behaviour and assumptions where they matter. Prefer an accurate, useful contract over a shorter but incomplete description. Trivial accessors and self-explanatory callbacks do not need redundant documentation.
- **Be precise about who does the work.** A classifier returns a decision. The caller acts on it. Describe each function's own responsibility, what it operates on and what it changes. Use terminology consistently across related operations.
- **Document important data representations.** Explain conventions, constraints and relationships that are not apparent from the types alone. Keep these explanations alongside the relevant types or declarations.
- **Add chapter markers in longer functions.** Put short comments before meaningful stages so readers can scan the flow. Use whitespace to separate stages where it improves readability. Avoid narrating individual operations.
- **Explain the reasoning where it matters.** Put a brief comment next to a surprising decision, an ordering requirement, an invariant or an assumption the code relies on. Use a small example if it explains the rule faster. Give complex ideas enough explanation to be understood.
- **Keep the wording plain and brief.** State what happens directly. Use technical terms when they add precision. Focus on current behaviour and leave setup instructions, migration details and operational guidance in the project docs.
- **Review documentation alongside the code.** Check that comments accurately describe the implementation and communicate useful context and guarantees. When revising documentation, preserve useful information that remains accurate. Remove comments that merely repeat clear names or expressions.

## Review criteria

Review the finished implementation as though another developer had submitted it.

- **Correctness:** Does it reliably deliver the intended behaviour?
- **Coherence:** Is there one clear implementation of each responsibility?
- **Simplicity:** Could we achieve the same result with fewer concepts, states or mechanisms?
- **Platform fit:** Are we taking advantage of platform capabilities?
- **Durability:** Does it handle realistic failures and upstream changes gracefully?
- **Maintainability:** Would an unfamiliar developer understand it readily?
- **Proportionality:** Is the complexity justified by the problem being solved?
- **Documentation:** Can an unfamiliar developer understand the code's purpose, follow its main path and use its interfaces correctly?

A particularly useful question: If this application didn't already exist, would I build it this way?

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
