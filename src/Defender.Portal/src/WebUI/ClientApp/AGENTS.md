# ClientApp Agent Guide

## Layout and styling

- Use Material UI `Grid` for every authored horizontal, vertical, or responsive layout. Do not import `Stack`, add `display: "flex"` or `display: "grid"`, or use any `flex*` layout prop in feature source.
- Use `Box` only for semantic or visual wrappers and absolute overlays. Do not give `Box` display or flex props, including through its `sx` prop; it must not become a second layout system.
- Reuse an existing component when one fits. Extract a shared component when the same presentation pattern appears three or more times.
- Use typed MUI theme tokens for colors, spacing, borders, radii, typography, and shadows. Feature source must not introduce literal colors.
- CSS custom-property declarations are allowed only when their values come from the typed MUI theme.

## Shared components

Use these from `src/components` instead of a local copy. ESLint rejects raw MUI `Dialog`, `CardHeader`, `TablePagination` and `Tooltip` imports outside `src/components`.

| Need | Use |
| --- | --- |
| Page title, back button, page actions | `PageHeader` |
| Page loading or error with retry | `PageState` |
| Card or table title with actions | `TableCardHeader` |
| Table footer | `TablePaginationFooter` |
| Refresh button | `Buttons/RefreshButton` |
| Row info, edit, delete icon | `RowActionButton` |
| Form in a dialog | `FormDialog` |
| Yes/no confirmation | `ConfirmDialog` |
| Full-screen or custom dialog | `Dialog` with `dialogBodySx` from `Dialog/layout.ts` |
| Label and value rows, divider | `DetailRow`, `SectionDivider` |
| Status text badge | `Label/StatusLabel` |
| Control that sends a request | `LockedComponents/*` (new ones through `withLoadingLock`) |
| Toast | `Toast/*` |
| Page padding, button sizes | `layouts/pageLayouts.ts`, `Buttons/buttonLayouts.ts` |
| Money conversion | `src/helpers/money.ts` |

- Theme overrides for both modes come from one `createComponents` in `NebulaFighterTheme.ts`. Add light-only values in `NebulaFighterLightTheme.ts` only when they differ.
- Do not use `palette.common.white` or `palette.common.black` in features: they hold navy and light grey. Use `contrastText`, `text.primary` or `colors.alpha.trueWhite`.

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
