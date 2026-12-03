# Agent instructions

Follow the project-specific build, testing, integration and release requirements in [DEVELOPMENT.md](DEVELOPMENT.md).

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

The optional [engineering workflow](#engineering-workflow-optional) below provides a more structured process for applying these expectations. The principles above apply whether or not that workflow is used.

## Engineering workflow (optional)

The engineering workflow is optional and may be adopted in whole or in part according to the scope and risk of the task. The engineering standard applies regardless of whether the workflow is used. Choosing not to follow the workflow does not remove the expectations for correctness, verification and critical review.

Scale the work to the scope and risk of the task. A small, well-understood change may need only a brief assessment and relevant checks. A structural change or a change to important guarantees warrants deeper investigation and review. Leaving satisfactory code unchanged is a valid outcome.

### 1. Establish the task and baseline

Identify the objective, scope, intended behaviour and relevant constraints. For work on an existing codebase, establish which revision is being changed and which changes are authorised. Distinguish a requested behavioural change from a refactor intended to preserve behaviour.

Respect unrelated work and use the project's normal change-management process. Keep experimental changes isolated from accepted code.

### 2. Understand the implementation

Trace the relevant entry points, callers, dependencies, state, interfaces and side effects. Establish the guarantees the implementation provides and the conditions under which they hold. Identify supported entry points, including indirect framework invocations, and distinguish contractual behaviour from incidental behaviour. Inspect tests as well as code; identify important behaviour that the tests do not cover.

For consequential operations, establish when a result becomes authoritative. Consider relevant incomplete or exceptional states, re-entrancy, interruptions and retries, including whether side effects may already have occurred. Distinguish deliberate failure policy from accidental acceptance caused by incomplete execution.

Before simplifying compatibility mechanisms, asynchronous ordering or defensive behaviour, establish the circumstances they handle. Consult relevant callers, upstream contracts or source, and regression tests. Distinguish intended guarantees, existing defects and incidental implementation details. If the purpose of a safeguard cannot be established, retain it unless there is sufficient evidence and authorisation to change it.

### 3. Assess and choose an approach

Assess the existing implementation for correctness, security and privacy, coherent responsibilities, simplicity, platform fit, durability, maintainability and useful documentation, applying any relevant development standard. Identify satisfactory aspects and specific shortcomings. Consider plausible alternatives, including retaining the implementation or adopting a different architecture.

Select an approach based on reasonably evidenced benefits, risks and costs. Consider effects on responsibilities, ownership, interfaces, callers, compatibility, failure handling, transition cost and verification effort. A clean-sheet design is a useful comparison; assess whether its advantages justify changing the existing implementation.

Match the verification plan to the proposed changes. Identify the guarantees at risk and the checks or tests needed to establish them. Resolve material uncertainty about requirements before making changes that depend on it; otherwise keep the scope narrow and record assumptions. Give reasons for deferring material adjacent issues and identify any residual risks. Do not introduce changes to security or other application policy without establishing the intended policy and authority to change it.

### 4. Implement

Make a coherent change within the agreed scope. Preserve intended behaviour unless a change to it is part of the task. Update callers, tests and documentation where necessary. Keep unrelated cleanup separate.

Add or strengthen focused regression coverage when an important changed or newly clarified guarantee is not adequately covered. For a defect fix, demonstrate the failure on the baseline and the correction on the candidate where practical, using the same test and comparable environment. Distinguish tests that demonstrate a fix from tests that protect an existing guarantee. Do not alter tests merely to accommodate a regression.

### 5. Verify the result

Inspect the resulting diff and follow the affected paths through the implementation and its callers. Check that the original guarantees still hold, that documentation matches the implementation and that the change delivers its intended benefit.

Run relevant project checks. Compare baseline and candidate behaviour where that provides meaningful evidence. Exercise relevant failure cases and integration boundaries in proportion to the risk. Existing tests passing is necessary evidence when applicable, not proof of complete behavioural equivalence.

Report what was actually verified, against which revision, and how. Record relevant dependency or tool versions and tested checkout identity where needed for reproducibility. Distinguish checks executed locally, CI results inspected, simulated integration behaviour and live integration testing. Record unavailable checks, unverified assumptions and remaining risks. Do not claim verification that has not occurred.

### 6. Review and refine

Review the finished change as though another developer submitted it. Assess correctness, security and privacy, coherence, simplicity, platform fit, durability, maintainability, proportionality and documentation, using any applicable development standard. Judge the resulting implementation rather than its compliance with individual instructions. Examine substantive changes, unnecessary churn, lost guarantees, inaccurate documentation and overlooked risks.

For substantial or high-risk changes, use an independent reviewer or fresh-context review where practical. Provide the objective, constraints, exact baseline and candidate, applicable standards and access to relevant evidence. Allow the reviewer to form an independent assessment before considering the implementer's conclusions. When evaluating the engineering process itself, first assess the implementation without the implementer's report or previous reviews, then examine the documented decisions and verification evidence. Distinguish observed outcomes and evidenced actions from process steps that cannot be independently established. State any material limitations on the independence of the review.

Classify findings by significance and resolve them with targeted changes where warranted. Reverify affected guarantees. Stop when further changes offer insufficient benefit; another general refactoring pass is not a substitute for addressing specific review findings.

### 7. Report and hand off

Record the outcome in proportion to the task:

- What was changed and why, including any intentional behavioural differences.
- Significant alternatives rejected and the reasons, including material issues deliberately deferred.
- Verification results, revisions checked and limitations.
- Remaining risks, unresolved findings and any decisions requiring approval.

Do not merge, release or deploy changes outside the authority granted for the task.
