# ClientApp Agent Guide

## Layout and styling

- Use Material UI `Grid` for every authored horizontal, vertical, or responsive layout. Do not import `Stack`, add `display: "flex"` or `display: "grid"`, or use any `flex*` layout prop in feature source.
- Use `Box` only for semantic or visual wrappers and absolute overlays. Do not give `Box` display or flex props, including through its `sx` prop; it must not become a second layout system.
- Reuse an existing component when one fits. Extract a shared component when the same presentation pattern appears three or more times.
- Use typed MUI theme tokens for colors, spacing, borders, radii, typography, and shadows. Feature source must not introduce literal colors.
- CSS custom-property declarations are allowed only when their values come from the typed MUI theme.

## Boundaries

- Pages orchestrate routes and feature composition.
- Hooks own state, derived values, and API coordination.
- API modules own HTTP contracts.
- Presentation components accept typed props and do not call APIs or own cross-feature state.

## Quality gate

- Make behavior changes test-first: add a failing focused test, run it, implement the smallest change, then rerun it green.
- Run `npm run review:ui` before every release and at least once per quarter. Retain command output, commit SHA, review date, reviewer, violation count, and remediation decision in release or review notes.
- Run `npm run test:review:ui` when changing UI governance. Run `npm run lint -- --max-warnings=0` after TypeScript or ESLint changes.
- The UI audit baseline stores exact path, rule, source-line fingerprint, and occurrence count. New findings fail the gate; remove baseline entries as existing findings are fixed.
