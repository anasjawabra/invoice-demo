# IIM interface refresh — 6 December 2026

Historical first pass. The user subsequently requested an actual copy of the Finance design and removal of the sidebar. The current implementation and checks are documented in [Finance design integration](finance-design-integration-20261207.md); the sidebar description and original ownership below no longer describe the active shell.

## Scope and reference

Presentation-only refresh requested against the Financial Imagination implementation discussed in [the reference chat](codex://threads/01a1867c-eb7b-7073-af2c-420d58f3a83e). The owning FBC reference was `C:/Project/financial-imagination/docs/DESIGN_SYSTEM.md`: the 19 November component correction supersedes the earlier decorative treatment; the 1 December cockpit note informed neutral light/slate dark surfaces. No FBC business screens or metrics were transplanted.

The official reference remains [Platforms Code](https://design.dga.gov.sa/guidelines). The live color/button pages were unavailable during this task, so this is an adaptation of the inspected FBC implementation and its recorded source checks, not a fresh full Figma comparison or certification.

## Presentation ownership

- `src/styles/interface-refresh.css`, imported last by `src/main.jsx`, owns the refreshed shell, semantic surfaces, typography, controls, panels, tables, dialogs, login and responsive spacing. Existing page styles still own specialist chart geometry and content layout.
- `AppHeader` receives the existing page title as display-only context. Sidebar destinations, collapsing, mobile navigation, language/theme controls and account behavior are unchanged.
- `Layout` presents the existing footer disclosure alongside the existing identity. The disclosure wording and availability state remain intact.
- Primary actions and selected navigation use `#1B8354`; hover uses `#166A45`. Page surfaces are neutral, text uses the existing IBM Plex families, buttons/fields have 4px corners, cards 16px corners, and ordinary controls have 44px targets.
- Dark mode is a local slate-surface adaptation. Semantic status labels and chart scales retain their meaning. Category color is not used to reinterpret financial performance.
- Long plan-editor tables scroll inside the existing panel. Intrinsic grid rows preserve the tab strip instead of squeezing it underneath the table.

## Preservation checks

At the preservation checkpoint, the pre-work snapshot contained 576 existing source, server and test files. Only `src/main.jsx`, `src/components/Layout.jsx` and `src/components/header/AppHeader.jsx` had changed; 573 were byte-identical. Hooks, event handlers and action/control attributes in those three files were compared to the matching pre-work Git source. This interface task did not edit route definitions, page components, calculations, data services, permissions or persistence.

Later in the same session, concurrent work added administration design files and modified `src/App.jsx`, `src/pages/admin/UserManagement.jsx` and `src/pages/admin/RolesPermissions.jsx`. Those changes were not made or reverted by this task. The strict snapshot guard intentionally reports that subsequent drift; the successful checkpoint remains recorded in `invariants.json`. Newly regenerated `dist` output observed after restoring this task's first build was also left alone.

The browser comparison covers 20 route/state entries (some share a screen, such as the dashboard compatibility query): headings, visible actions, action destinations, disabled states and content length. Session-specific export credentials are redacted, and the source refresh time is normalized for action-text comparison. These checks do not claim every possible data state or permission combination was exercised.

## Reproducing visual verification

Set `UI_PLAYWRIGHT_MODULE` to the available Playwright `index.mjs`, run the local development app on port 3000, then use:

```powershell
node scripts/ui-refresh-audit.mjs before
# Apply the presentation change before taking the after snapshot.
node scripts/ui-refresh-audit.mjs after
node scripts/ui-refresh-invariants.mjs
node scripts/ui-refresh-interactions.mjs
```

`before` replaces the comparison baseline; keep the captured baseline when reviewing this change. The invariants script also verifies that the selected Git source matches that baseline before comparing behavior signatures. Browser automation uses the existing demo login in an isolated browser context, and does not save plans, submit user changes, upload records or download exports.

Evidence is under `.test-build/ui-refresh-20261206/` (ignored by Git): route snapshots, source hashes, invariant results, interaction/accessibility observations and screenshots. Main route checks use 1440px Arabic/light, 390px Arabic/light and 1440px English/dark. Additional interaction checks cover invoice detail, source dialog, all five plan editor tabs, the user dialog, export dialog, history drawer, sidebar dismissal/collapse, and 320/768/1024/1920px layouts.

The initial interaction run recorded 39 successful checks and no browser exceptions. Contrast findings on danger actions, collected-value text and dark-theme detail links were corrected in the shared presentation layer. The follow-up `--a11y-only` run recorded no axe violations across six pages in each theme (12 page/theme cases). This is automated coverage of those visible states, not a manual screen-reader or complete accessibility certification.

The final desktop pass revisited 20 route/state entries with no browser exceptions or page overflow, including the concurrently changing administration screens. The production frontend build passed in `.test-build/ui-refresh-production`; Vite still reports its existing large-bundle and export-dependency warnings.

The full regression command passed the platform, report, invoice, chart, identity and server-authorization stages, then stopped in `test:accessclient`: the concurrently added `settings/access` route had no `ROUTE_PERMISSIONS` entry. This task did not change that route or its authorization model. The full regression suite is therefore not reported as passing. See `full-tests.log`; focused presentation checks are separately recorded in `ui-tests.log`.

Focused checks passed: header (9), header cleanup (14 groups), icon-system coverage, invoice-list UI (28), and planning UI (47 groups). `test:selects` reported a source-coverage assertion against the concurrently added `src/components/admin/AccessDesignForms.jsx`. That file was not edited here. Both concurrent-work failures remain explicit follow-up items rather than being suppressed or treated as UI-refresh passes.

The supplied identity remains NHCI. No government trust banner, new integration claim, policy URL or compliance endorsement was added. Generated build outputs are not part of the source change.
