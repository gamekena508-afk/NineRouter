# Nine Router agent instructions

## Deployment verification (user instruction, 2026-12-18)
When the user requests a Nine Router change, update the active checkout and launcher, build, restart only Nine Router for the user to see it, verify the listening PID, build and health on port 20127, then visually inspect the affected screen. Do not call a source-only change deployed. Preserve all existing databases and unrelated services. The user explicitly requests the restart as part of updates. If an actual tool permission blocks restarting, report the specific blocker and obtain its required authorization. Public commits must contain only the requested changes and sanitized evidence.
