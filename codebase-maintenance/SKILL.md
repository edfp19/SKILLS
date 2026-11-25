---
name: codebase-maintenance
description: Review a codebase for nine architectural and maintainability problems (implicit coupling, layer-first folders, duplication, representable illegal states, god files, shotgun surgery, layering violations, pass-through wrappers, validation not at the boundary), with concrete evidence and minimal refactoring recommendations. Use when the user asks for a maintainability, architecture or design-health audit of a repo or area. Read-only.
---

# Codebase Maintenance

Review the codebase for the checks below. Prioritize concrete bugs and maintenance costs over stylistic preferences. Do not modify code.

## Workflow

1. Read repository instructions, architecture notes, and the directory tree.
2. Identify entry boundaries, domain modules, and intended dependency direction.
3. Search for candidates, then read implementations, callers, types, and relevant tests.
4. Trace representative features end to end. Disclose sampling and access limitations.
5. Report supported findings; distinguish observations from inferences.

## Checks

| Check | Identify | Avoid false positives |
|---|---|---|
| Implicit coupling | Hidden state, call-order dependencies, undocumented contracts, synchronized constants. | Explicit, intentional dependencies. |
| Layer-first folders | Features scattered across technical directories, causing demonstrated change friction. | Folder names alone. |
| Duplication | The same business rule maintained independently in multiple places. | Similar code representing different concepts. |
| Representable illegal states | Types or constructors allowing contradictory states, missing required data, or invalid transitions. | States prevented by enforced constructors or constraints. |
| God files | Unrelated responsibilities and multiple independent reasons to change. | File length alone. |
| Shotgun surgery | One logical change requiring coordinated edits across unrelated modules. | Necessary implementation and test changes. |
| Layering violations | Dependencies contradicting documented or clearly established architectural boundaries. | Architecture preferences imposed by the reviewer. |
| Pass-through wrappers | Forwarding layers without meaningful behavior or a useful contract. | Adapters, stable APIs, instrumentation, or intentional dependency boundaries. |
| Errors / validation not at the boundary | Untrusted input reaching internal logic unchecked, or external failures leaking without appropriate handling. | Domain invariants enforced within domain code, or centralized error handling. |

## Evidence rules

- Open relevant code before making claims.
- Check callers and existing safeguards before confirming a problem.
- Cite every relevant location for cross-file findings.
- For shotgun surgery, name a realistic change and the sites it affects; distinguish observed history from predicted impact.
- Merge findings sharing the same root cause.
- Recommend the smallest useful improvement and explain its tradeoff.
- Never invent findings, file locations, test results, or architectural requirements.

<examples>
<example>
Report: a payment type permits status="paid" without payment data, and fulfillment assumes that data exists; cite both locations.
</example>
<example>
Dismiss: a short forwarding wrapper preserves a documented public API around a replaceable vendor.
</example>
<example>
Insufficient evidence: controllers/, services/, and repositories/ exist, but no concrete maintenance cost has been demonstrated.
</example>
</examples>

## Output

Start with one sentence describing scope and coverage.

Return up to five highest-impact findings unless a full report is requested, ordered by severity:
- High: concrete risk to correctness, security, or data integrity.
- Medium: demonstrated reliability or maintenance cost.
- Low: localized friction.

Use this format for each finding:

### [Severity] Category — short title
Location: `path:line` | Confidence: high/medium

- **Problem:** One sentence connecting evidence to consequence.
- **Evidence:** A short code snippet, normally 3–8 lines, and related locations.
- **Fix:** One sentence describing the smallest improvement and its tradeoff.

Finish with a compact table covering all nine checks:
**Found**, **No supported finding**, or **Not assessed**.

Mark supported findings omitted by the output limit. State material limitations. If no findings survive review, say so plainly.
