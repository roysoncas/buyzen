# BUYZEN AI Project Memory

This folder is the persistent project memory for AI coding agents.

## Start every session
1. Read `CURRENT_STATE.md` first.
2. Read `PROJECT_CONTEXT.md` and `DEVELOPMENT_RULES.md`.
3. Read `TASKS.md` and `PROGRESS.md`.
4. Read the architecture/schema/decision/issue/testing/deployment documents relevant to the task.
5. Inspect the real repository and reconcile documentation against reality.

## Update protocol
After every meaningful change, update all affected documents. In particular, `CURRENT_STATE.md` must always state:
- What is complete
- What is in progress
- What remains
- Unfinished work and blockers
- Tests actually run and results
- Exact next action

Never invent a completed task, test result, deployment or decision. Mark each requirement Confirmed, Recommended or Open. Preserve history rather than deleting previous decisions.

## Initial status
This package is planning documentation only. It does not contain an implemented BUYZEN application. The coding agent must inspect the real repository before changing the status.
