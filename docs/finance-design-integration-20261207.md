# Finance design integrated into IIM

The shared UI now uses code copied from `C:/Project/financial-imagination/src`, as requested. The sidebar and its collapse/drawer state were removed from `Layout`. The top header, navigation selection treatment, footer, working-screen density, controls and design tokens come from Finance.

## Source and adapters

- `src/finance/dga-theme.css`, `workspace-density.css`, `internal-components.css`, `BudgetNavigation.css`, `components/SystemIcon.jsx` and the 34 SVG glyphs are copied unchanged. The source asset `provenance.json` is included. Of the 43 copied source files, 40 remain byte-identical; the other three are the token extract and the two adapted shell components.
- `tokens.css` is the light/dark token section extracted from Finance's `index.css`.
- `SystemHeader` and `SystemFooter` retain Finance's markup and classes. Their adapters use IIM's identity, language/theme state, existing account menu and source disclosure. IIM's account scope, read-only indication and logout remain in the original `UserMenu`.
- `WorkspaceNavigation` reuses the Finance `BudgetNavigation` heading/task-view structure with IIM destinations. Existing navigation groups become top-level sections. Their permission-filtered pages appear as task tabs, with all permitted destinations also available in the footer. The originating list remains selected when opening an invoice detail.
- `src/styles/finance-adapters.css` maps IIM's existing page class names and color variables to Finance's component values. It fixes the existing planning-assumption text contrast in dark mode.
- The stylesheet ordering in `main.jsx` follows Finance's body-mounted final design layer, so lazy page styles cannot replace it.
- `src/finance/source-manifest.json` records source paths and SHA-256 checksums. The Finance project was read only and was not modified.

## Preserved behavior

The baseline covered 583 existing source, server and test files. This integration changed only four of them: `Layout.jsx`, `header/AppHeader.jsx`, `main.jsx` and the prior `interface-refresh.css`. The other 579 files were byte-identical at the preservation checkpoint. Added files contain presentation components, design assets, styles and review tooling. Business pages, routes, permission rules, calculations, APIs and persistence were not edited by this integration.

Existing concurrent administration work and generated distribution files were left as found. The old sidebar-specific review script is historical; use the new navigation review for this shell.

## Verification

- Production frontend build passed, using `.test-build/finance-shell-20261207/production` to avoid overwriting existing distribution output.
- 60 route/state/render combinations passed: 20 entries at 1440px Arabic/light, 390px Arabic/light and 1440px English/dark, with no page overflow or browser exceptions.
- 18 shell interaction checks passed: removal of sidebar, retained navigation destinations, collection task tabs, account/scope disclosure, demo disclosure, language, theme, logout, and 320/390/768/1024/1440/1920px behavior.
- Header tests passed (9); client access-model tests passed (30 groups).
- Search, invoice detail, source dialog, all five plan-editor tabs, export dialog and conversation history were exercised without saving business changes.
- Automated accessibility checks covered six pages in both themes. The one planning dark-mode contrast finding was corrected and rechecked. This coverage is not a full manual accessibility certification.

Evidence, screenshots and source-preservation hashes are in `.test-build/finance-shell-20261207/` (Git ignored). To repeat the shell interactions, run the app on port 3000, set `UI_PLAYWRIGHT_MODULE` to the installed Playwright `index.mjs`, and run `node scripts/finance-shell-review.mjs`. Browser tests use the existing demo account in isolated sessions.
