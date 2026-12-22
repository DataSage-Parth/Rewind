# Measuring the history filter

## Fixed sample

The pilot is purposive. Choose three non-merge, functional fixes from the same MIT-licensed project that affect the same dependency-free source module. This keeps the execution environment comparable. It cannot estimate effectiveness on arbitrary projects. Source history at e6800aa contains 296 reachable commits, including merges. That is a repository size, not a count of investigated fixes.

| Shortlisted fix | Question | Existing check to examine |
|---|---|---|
| [c5ab50f](https://github.com/felixge/node-dateformat/commit/c5ab50f) | Does a weekday seven days away get a relative label? | test_threedays.js and test_utc-threedays.js |
| [488a0d6](https://github.com/felixge/node-dateformat/commit/488a0d6) | Does 436 ms round up to 44 hundredths? | test_mask-l_.js asserts 43 despite its stale title |
| [3a238d9](https://github.com/felixge/node-dateformat/commit/3a238d9) | Does timestamp zero get replaced by now? | test_isoutcdatetime.js asserts the Unix epoch |

The history baseline keeps all three. Count a redundant suggestion only when the existing assertion detects the parent and passes on fixed and current. Keep unbuildable or ambiguous outcomes in the denominator as unknowns. Count verified tests separately from accepted or merged patches. Compare current-only acceptance and the full matrix on identical generated candidates. Report the generated denominator separately. Never fold controlled fault drills into the pilot.

## Limits

A current test can cover an old defect even when the original commit had no tests. Grep by itself does not establish protection. No time savings, accuracy, or production impact are inferred.
