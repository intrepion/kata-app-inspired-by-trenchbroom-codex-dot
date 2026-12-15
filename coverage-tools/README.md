# Brushkeep authored coverage

Run from the checkout with Node 24.20.0:

```sh
npm ci --prefix coverage-tools --ignore-scripts --no-audit --no-fund
npm run --prefix coverage-tools coverage
```

This report-only check instruments the four authored TypeScript runtime
modules before transpilation, plus the authored development HTTP server.
It includes all executable lines and authored branch outcomes, including
zero hits, and prints the checkout SHA and per-file counts. Generated
JavaScript, tests, and build tooling are not runtime scope.

The tests enter the real editor and its event handlers using deterministic
DOM, Canvas, WebGL, and storage doubles. The HTTP handler uses real test
fixture bytes but does not bind a socket. The reporter also runs the 39
existing model/geometry checks extracted from the unmodified browser test
source. It does not rerun the browser-specific assertions, compare pixels,
or validate a physical GPU. The original browser suite remains unchanged
and can still be run separately as described by the project.

The expanded suite measures 194/194 lines and 436/441 branches (98.87%).
It verifies scene selection and movement, gesture cancellation, undo/redo
limits, object count and world bounds, renderer defaults and depth ordering,
and development-preview defaults and responses. An optional raw map is
available by passing an output filename to the reporter.

Five defensive alternatives remain in the denominator: an unused empty
commit message; an unused default color multiplier; degenerate projected
triangles; and preview checks for outside-root paths and non-regular files.
