# Shared navigation correction — 9 December 2026

Finance's original 1399px breakpoint hid primary navigation in normal desktop windows. Opening it created a large vertical list. The same rule had been copied into IIM.

Both projects now use identical `navigation-layout.css` rules: from 701–1399px, the existing section links remain visible in one horizontal row below the identity/account row. At 1400px and above, the original single-row desktop header remains. At 700px and below, the existing phone menu remains. Crossing into desktop width clears the open-menu state, and choosing the current destination closes the phone menu too.

The new CSS is imported by the existing `dga-theme.css` and bundled into its inline design layer. This preserves Finance's existing public-asset loading policy without changing authentication rules. Routes, permission filtering, page contents and account actions are unchanged.

Verification evidence is in `.test-build/navigation-20261209/`: the final targeted reviews passed 19 navigation checks in IIM and 19 in Finance, including both languages, phone-to-desktop resizing and same-page selection. Finance was checked with a temporary test account and separate authentication store. Its original five navigation destinations remained present. The existing Finance shell permission test passed. Production builds of both frontends passed into isolated review directories.

The broader IIM page scan was also retained: after concurrent work moved the overview route to `/insights-2`, it reported separate content overflow at a 700px viewport (document 802px, shared header 700px). That page-content issue is outside this navigation correction; the final focused results are in `iim-header-checks.json`, not the broader `interaction-checks.json`.

Financial source changes are confined to `src/navigation-layout.css`, its import in `src/dga-theme.css`, and menu presentation state in `src/components/SystemHeader.jsx`. Other existing changes in both workspaces were retained.
