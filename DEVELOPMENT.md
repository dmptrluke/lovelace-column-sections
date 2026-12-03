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

Use these principles to improve engineering outcomes, not as a checklist of changes to make. Apply them in proportion to the task and the code's responsibilities.

- **Preserve behaviour, not implementation.** Preserve intended behaviour and established guarantees unless a change is authorised. Understand existing safeguards before changing them. Treat policy changes as explicit decisions within the task's authority. Prefer the simplest coherent architecture, making changes where the benefit justifies the cost and risk.
- **Design for the target platform.** Use the language, framework and platform's strengths. Prefer established capabilities over custom mechanisms that serve the same purpose. Respect the platform's execution model, lifecycle, hook ordering and integration contracts.
- **Make the main path easy to follow.** Arrange code so a reader can trace an input from an entry point through the decisions and operations that determine the result. Keep the main flow visible rather than distributing it across layers of indirection.
- **Use meaningful names.** Name functions, variables and types according to their roles in the application. Use consistent terminology for related concepts. Prefer names that communicate purpose over names that describe incidental implementation details.
- **Keep responsibilities clear.** Each function, class and module should have a coherent purpose. Separate calculating a result from acting on it where that distinction matters. Keep application policy separate from the mechanisms used to implement it. Group operations around the concepts they share rather than splitting code solely by its callers.
- **Make state and ownership clear.** Establish where information is held, who can modify it and when changes take effect. Distinguish authoritative state from derived values, and make the roles of local state, configuration and persisted data clear. Avoid unnecessary duplication. When an operation depends on historical information, capture the relevant values or identities when they are established rather than inferring them later from mutable state. Distinguish started work from completed work, establish when a result becomes authoritative and make the representation of incomplete or interrupted operations clear.
- **Keep related code together.** Arrange code according to its conceptual relationships and the paths readers follow through it. Keep operations near their callers when that helps understanding. Avoid rigid ordering conventions that separate closely related code. Put shared concepts in an appropriate common location.
- **Make structure visible.** Use whitespace and the language's formatting conventions to distinguish definitions and meaningful stages within functions.
- **Keep helpers where they clarify the flow.** Extract operations with coherent responsibilities when doing so improves understanding, reuse or testing. Avoid helpers that merely fragment an otherwise straightforward operation.
- **Keep helper interfaces coherent.** Pass the information a helper needs, without redundant arguments or unnecessarily broad context. Ensure its implementation establishes the guarantees implied by its name and interface. Consolidate related invariants where doing so prevents inconsistent validation.
- **Make decisions and failure paths visible.** Keep important conditions, validation and error handling easy to locate. Use straightforward control flow and avoid unnecessary nesting. Validate untrusted inputs and revalidate assumptions when they may no longer hold. Rely on established internal invariants rather than duplicating checks without a reason. Handle realistic failures at the appropriate layer, accounting for exceptions, interruptions, retries and side effects that may already have occurred. Do not infer success from an operation that has not established a successful result.
- **Keep complexity proportionate.** Justify abstractions, dependencies, configuration options and additional state by the requirements they serve. Avoid complicating current code for hypothetical future requirements. Account for foreseeable needs where there is sufficient evidence to justify the cost. Prefer consistent contracts for similar responsibilities, not uniform implementations for different ones.
- **Prefer meaningful improvements.** Judge changes by their effect on correctness, usability and maintainability, not their size or conformity to a convention. Retain satisfactory code, but make substantial changes when the underlying design warrants them.
- **Improve the code where documentation exposes complexity.** If an operation is difficult to explain, consider whether its structure or responsibilities need improvement. Do not compensate for unnecessarily complicated code with more comments.

## Documentation and comments

- **Establish the module's purpose.** Briefly introduce its responsibilities and central concepts where these are not already apparent.
- **Document significant function contracts.** Explain the purpose and meaningful guarantees of public entry points and important internal operations using the language's documentation conventions. Describe return conditions, mutation scope, side effects, failure behaviour, lifecycle requirements and assumptions where callers rely on them. Make supported entry points and extension contracts clear. Omit redundant documentation where names, signatures or shared contracts already communicate what callers need to know. Keep documentation concise without omitting meaningful guarantees.
- **Be precise about who does the work.** A classifier returns a decision. The caller acts on it. Describe each function's own responsibility, what it operates on and what it changes. Distinguish the parts of a data structure it modifies from those it preserves. Use terminology consistently across related operations.
- **Document important data representations.** Explain conventions, constraints and relationships that are not apparent from the types alone. Keep these explanations alongside the relevant types or declarations.
- **Mark meaningful stages.** Use short comments before meaningful stages in a function where they improve navigation. Prefer clear names and whitespace where those already make the structure apparent. Avoid narrating individual operations.
- **Explain the reasoning where it matters.** Put a brief comment next to a surprising decision, an ordering requirement, an invariant or an assumption the code relies on. Use a small example if it explains the rule faster. Give complex ideas enough explanation to be understood.
- **Keep the wording plain and brief.** Describe purpose, behaviour and constraints directly. Use technical terms where they add precision. Include rationale and historical context where they explain constraints or compatibility requirements that still matter. Avoid commentary that merely narrates or evaluates the implementation. Keep setup instructions, migration details and operational guidance in the project documentation.
- **Review documentation alongside the code.** Check that comments accurately describe the implementation and communicate useful context and guarantees. When revising documentation, preserve useful information that remains accurate, especially compatibility knowledge. Remove comments that merely repeat clear names or expressions.

## Review criteria

Understand the requirements, relevant callers, platform contracts and existing guarantees before changing code. Choose improvements on their merits, including the option to leave satisfactory code unchanged. Verify the resulting implementation in proportion to its risk: run relevant project checks, strengthen inadequate test coverage of important affected guarantees and demonstrate defect fixes against the baseline where practical.

Review the finished implementation as though another developer had submitted it, using independent review where warranted by risk or significance. Assess the result, not merely compliance with these principles. Address meaningful findings and reverify affected behaviour. Report verification evidence, distinguishing verified behaviour from assumptions, and record material limitations and unresolved risks.

- **Correctness:** Does it reliably deliver the intended behaviour and established guarantees?
- **Security and privacy:** Does the implementation preserve relevant trust boundaries, access controls and protections for sensitive data, without introducing unnecessary exposure?
- **Coherence:** Are responsibilities and their ownership clear, with related operations organised around consistent concepts and contracts?
- **Simplicity:** Could we achieve the same result with fewer concepts, states or mechanisms?
- **Platform fit:** Are we taking advantage of platform capabilities while respecting their lifecycle and integration contracts?
- **Durability:** Does it handle realistic failures, incomplete operations and relevant compatibility risks appropriately?
- **Maintainability:** Would an unfamiliar developer understand it readily?
- **Proportionality:** Is the complexity justified by the problem being solved?
- **Documentation:** Can an unfamiliar developer understand the code's purpose, follow its main path and use its interfaces correctly?

Given what we now know about the requirements and platform constraints, would we choose this design today? If not, is the improvement sufficient to justify changing the existing implementation?

The [engineering workflow](ENGINEERING-WORKFLOW.md) provides a more structured process for applying these expectations. The principles above apply whether or not that workflow is used.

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
