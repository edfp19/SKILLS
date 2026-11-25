---
name: council
description: Use when the user asks for a "council" (or "council of sonnets"), or asks to judge and improve a lesson, doc or explainer with independent judges. Three fresh Sonnet judges score one draft on correctness, adherence and explanation. The orchestrator revises until the pass rule holds or the round cap is reached.
---

# Council

Three fresh Sonnet judges score one draft. Each judge owns one dimension.
The orchestrator writes and revises. Judges never edit.

## Before round 1

1. Ask the user who the target reader is: their role, what they already know,
   and what they do not know. Do not guess the reader. Write the answer into
   the rubric, for example "a trader who knows decimal prices but no
   statistics". Do not change the rubric after you see a draft. If the draft
   cannot meet it, change the draft or ask the user.
2. Write the draft to a file in the scratchpad. Judges read the file, never a summary.
3. List the sources of truth for correctness: code paths, data, measured numbers.

## Judges

| Judge | Weight | Scores |
|---|---|---|
| Correctness | 50 % | Every number, formula and claim matches the sources. The judge recomputes the numbers (Python). A claim the sources do not prove is a defect. |
| Adherence | 30 % | House rules: ASD-STE100, avoid-ai-writing, the project format for this doc type, the page contract. |
| Explanation | 20 % | The named reader can follow each step and say why it happens. Every term is defined before its first use. |

Start the three judges in one message: Agent, model sonnet,
run_in_background false, new agents every round. Each brief holds the draft
path, the reader, its own dimension and criteria only, and (correctness only)
the sources. No summary of the changes, no hint of an expected score.

Each judge returns a score from 1 to 10 and at most 5 located defects
(section, quoted text, reason, fix), most severe first.

## Pass rule

Pass when two judges score 9 and the third scores at least 8.
Correctness must be one of the 9s.

## Rounds

- Revise from the defects. Check each defect before you fix it. When advice
  reverses an earlier round, do not follow it, and say so in the report.
- Stop after 3 rounds. Report the real scores and the open defects.
- Do not game the judges: no leading summaries, no rubric changes, no rerun
  of a judge only to get a better score.

## Report

A table of scores per round, the main changes, the open defects, and the link
or path to the result.
