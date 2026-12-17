# REWIND

Your repository remembers the fix. REWIND remembers the bug.

First investigation • Can a calendar call next Thursday “Today”? The old dateformat code compared weekdays within a month. We are checking whether a new test is warranted.

## Inspect history

Use Node 22.18+ and Git. From this checkout run

```sh
npm ci --ignore-scripts
git clone https://github.com/felixge/node-dateformat.git ../dateformat
npm run inspect -- ../dateformat
npm run lint
npm run typecheck
npm test
npm run build
```

Omega checks the parent relationship, reads the patch and routes the pinned current revision to a test search. Inspect the checkpoint under the printed directory. The search is preliminary. No historical code runs here. Test generation, proof, quality checks, recovery and the overnight run are pending.

See [Morning Edition](docs/morning.md) and [project state](PROJECT_STATE.md). MIT.
