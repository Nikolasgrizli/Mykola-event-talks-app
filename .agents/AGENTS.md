# Agent Rules

## Implementation Planning Rule

When the user requests a **new project**, a **new feature**, or any
significant implementation task:

1. **Always** create an Artifact (e.g. `implementation_plan.md`) outlining
   the plan — architecture, files, steps, decisions.
2. Set `RequestFeedback: true` in the ArtifactMetadata so the user sees
   a "Proceed" button.
3. **Stop immediately after creating the artifact.** Do NOT start writing
   code, creating files, or running commands in the same turn.
4. Only begin implementation **after** the user explicitly approves
   (clicks "Proceed" or sends a confirmation message).

This rule applies whenever a request involves building something new
from scratch or making large structural changes to an existing project.
