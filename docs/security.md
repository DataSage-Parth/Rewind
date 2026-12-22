# Threat model

A malicious historical commit can contain shell syntax, prompt injection, misleading assertions or markup. Keep commands, filenames, controls and destination roots independent of such content.

* Only the reviewed public dateformat source and focused tests are eligible for execution. Do not install historical dependencies or trust package scripts. Restrict code to a fresh QuickJS WASM instance with no host bindings, bounded memory and an interrupt deadline. A Git worktree protects checkout integrity only. Quarantine changes to this scope until reviewed.
* Day.js review reads Git objects. Source excerpts are untrusted data. Keep local agents tool-free. No model output can certify a test. Do not use model prose as shell commands, paths, URLs or HTML.
* Use a separate, empty Tirion task workspace and a local, offline model. Only a validated test may cross into the proof. An uncertain interrupted request needs reconciliation. Do not issue a second one on the assumption the first failed.
* Restrict automation to loopback. A local server is for a trusted single-user device. Other local processes may reach it. Never bind it to a LAN address. No API keys are required for the local model.
* Keep raw sessions, model files, worktrees and journals under ignored .rewind. Inspect the exact staged paths and the sanitized bundle before pushing. Never publish machine names, credentials, home directories or raw private prompts.
* The report is evidence. Opening it must never run Git, historical code or network requests. Use textContent, fixed link origins and encoded payloads. Keep audio opt-in.
* Only the owner may authorize a main update and external submission. No unrelated repository receives patches or analyses.
