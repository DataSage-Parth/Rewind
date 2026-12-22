# Trust boundaries and runtime design

## Evidence flows

1. A developer pins the repository and a functional fix. The historian verifies the parent edge and source change. Coverage analysis records matched files, current assertion behavior and limitations.
2. When a gap remains, isolate the test engineer from the historical checkout. Give Tirion a behavioral contract with only the public API, clock and relevant mask. Validate its proposed assertion independently of the model. Keep the candidate constant as the revision changes.
3. The verifier owns the pass/fail decision. Use a fresh QuickJS runtime for each execution. Compare the result with the exact expected failure signature. No model can upgrade a missing result to proof.
4. The quality engineer checks scope, branch, revision and analysis. It must keep a historical patch pending when only REWIND is scanned. Human reviewers own every merge.
5. The reporter should read durable records. The browser needs no repository permissions. For a fresh replay, use a separate checkout and a new run identity.

## Why two tracks

The dateformat pilot is small enough to execute safely. [Day.js](https://github.com/iamkun/dayjs/tree/eafca5bdac745f320844a546011db445d2458af8) offers an independent, larger MIT-licensed history for read-only triage. At that pin there are 351 non-merge commits whose subjects start with fix under src, 204 under src/index.js or src/plugin. These are discovery counts. Neither count establishes a defect, a test gap or a run duration.

Keep triage advice separate from verified cases. Use model agents with no tools for untrusted diffs. Record a proposed scenario and the independent coverage verdict for review. Never run or upload Day.js. Exclude merges, repeated patches and non-functional edits. Preserve all decisions including unknowns.

## Sources checked 22 December

* [Omega cookbook](https://github.com/future-agi/omega/tree/main/examples/cookbook) recipes 09, 18, 39, 41, 45, 52 and 54. 39 provides AgentWorkflowRunner checkpoint and resume. 52 supplies CLI supervision. LocalSandbox filters the environment but retains Windows paths. It is unsuitable as the only boundary for executing historical code.
* [Tirion headless](https://www.tirioncode.com/docs/automation/) and [local models](https://www.tirioncode.com/docs/local-models/). Offline mode restricts providers to loopback. Fail on unresolved permission requests. A result must include a session and a validated artifact.
* [Sonar plans](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) and [onboarding](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github). Free branch analysis covers main. A PR targeting main may qualify separately. No PR is authorized. Public project analyses and gate by analysis ID worked. The task activity endpoint required authorization (HTTP 401).
