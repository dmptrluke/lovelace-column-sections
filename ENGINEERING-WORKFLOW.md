# Engineering workflow

This workflow describes how to make and verify engineering decisions. It can be used on its own or alongside a project's development standard, such as the design and documentation principles in [DEVELOPMENT.md](DEVELOPMENT.md). Follow applicable project requirements.

Scale the work to the scope and risk of the task. A small, well-understood change may need only a brief assessment and relevant checks. A structural change or a change to important guarantees warrants deeper investigation and review. Leaving satisfactory code unchanged is a valid outcome.

## 1. Establish the task and baseline

Identify the objective, scope, intended behaviour and relevant constraints. For work on an existing codebase, establish which revision is being changed and which changes are authorised. Distinguish a requested behavioural change from a refactor intended to preserve behaviour.

Respect unrelated work and use the project's normal change-management process. Keep experimental changes isolated from accepted code.

## 2. Understand the implementation

Trace the relevant entry points, callers, dependencies, state, interfaces and side effects. Establish the guarantees the implementation provides and the conditions under which they hold. Identify supported entry points, including indirect framework invocations, and distinguish contractual behaviour from incidental behaviour. Inspect tests as well as code; identify important behaviour that the tests do not cover.

For consequential operations, establish when a result becomes authoritative. Consider relevant incomplete or exceptional states, re-entrancy, interruptions and retries, including whether side effects may already have occurred. Distinguish deliberate failure policy from accidental acceptance caused by incomplete execution.

Before simplifying compatibility mechanisms, asynchronous ordering or defensive behaviour, establish the circumstances they handle. Consult relevant callers, upstream contracts or source, and regression tests. Distinguish intended guarantees, existing defects and incidental implementation details. If the purpose of a safeguard cannot be established, retain it unless there is sufficient evidence and authorisation to change it.

## 3. Assess and choose an approach

Assess the existing implementation for correctness, coherent responsibilities, simplicity, platform fit, durability, maintainability and useful documentation, applying any relevant development standard. Identify what is already satisfactory as well as specific shortcomings. Consider plausible alternatives, including making no change.

Choose changes for their demonstrated or reasonably evidenced benefits. Consider the effect on interfaces, ownership, compatibility, failure handling, callers, transition cost and verification effort. A clean-sheet design is a useful comparison, not sufficient justification for replacing working code.

Match the verification plan to the proposed changes. Identify the guarantees at risk and the checks or tests needed to establish them. Resolve material uncertainty about requirements before making changes that depend on it; otherwise keep the scope narrow and record assumptions. Give reasons for deferring material adjacent issues and identify any residual risks. Do not introduce changes to security or other application policy without establishing the intended policy and authority to change it.

## 4. Implement

Make a coherent change within the agreed scope. Preserve intended behaviour unless a change to it is part of the task. Update callers, tests and documentation where necessary. Keep unrelated cleanup separate.

Add or strengthen focused regression coverage when an important changed or newly clarified guarantee is not adequately covered. For a defect fix, demonstrate the failure on the baseline and the correction on the candidate where practical, using the same test and comparable environment. Distinguish tests that demonstrate a fix from tests that protect an existing guarantee. Do not alter tests merely to accommodate a regression.

## 5. Verify the result

Inspect the resulting diff and follow the affected paths through the implementation and its callers. Check that the original guarantees still hold, that documentation matches the implementation and that the change delivers its intended benefit.

Run relevant project checks. Compare baseline and candidate behaviour where that provides meaningful evidence. Exercise relevant failure cases and integration boundaries in proportion to the risk. Existing tests passing is necessary evidence when applicable, not proof of complete behavioural equivalence.

Report what was actually verified, against which revision, and how. Record relevant dependency or tool versions and tested checkout identity where needed for reproducibility. Distinguish checks executed locally, CI results inspected, simulated integration behaviour and live integration testing. Record unavailable checks, unverified assumptions and remaining risks. Do not claim verification that has not occurred.

## 6. Review and refine

Review the finished change as though another developer submitted it. Assess correctness, coherence, simplicity, platform fit, durability, maintainability, proportionality and documentation, using any applicable development standard. Judge the resulting implementation rather than its compliance with individual instructions. Examine substantive changes, unnecessary churn, lost guarantees, inaccurate documentation and overlooked risks.

For substantial or high-risk changes, use an independent reviewer or fresh context where practical. Provide the objective, constraints, exact baseline and candidate, applicable standard and access to relevant evidence. Let the reviewer form an assessment before relying on the implementer's conclusions. When evaluating the engineering process independently, first assess the implementation without the implementer's report or previous reviews, then examine the documented decisions and verification evidence. Distinguish observable outcomes from process steps that cannot be established independently.

Classify findings by significance and resolve them with targeted changes where warranted. Reverify affected guarantees. Stop when further changes offer insufficient benefit; another general refactoring pass is not a substitute for addressing specific review findings.

## 7. Report and hand off

Record the outcome in proportion to the task:

- What was changed and why, including any intentional behavioural differences.
- Significant alternatives rejected and the reasons, including material issues deliberately deferred.
- Verification results, revisions checked and limitations.
- Remaining risks, unresolved findings and any decisions requiring approval.

For trials of the standard or workflow, record the exact versions of the instructions and implementation. Distinguish defects in the code, defects in the process and defects in the standard. Keep the instructions fixed during comparable trials, evaluate amendments separately, and retain the experimental baselines.

Do not merge, release or deploy changes outside the authority granted for the task.
