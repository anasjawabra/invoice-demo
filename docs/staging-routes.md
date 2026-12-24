# IIM staging route checks

The current deployment serves the UI at the origin root `/` and the API at `/api/` on that same origin. No staging hostname is compiled into the app. Hosting under a prefix such as `/iim/` requires coordinated router, build, public asset and API configuration.

## Build and test

Use the project’s Node 20 environment. Run `npm ci` in a clean checkout, then `npm run test:deployment`. This builds both runtime directories in a new folder under `.test-build` and starts a temporary Node process on loopback with isolated in-memory stores. It checks SPA fallbacks, assets, signed-out API responses, fixture login and authenticated requests.

For browser coverage, set `UI_PLAYWRIGHT_MODULE` to the absolute path of a local Playwright ESM entry and rerun the same command. The default browser channel is `msedge`. Set `UI_BROWSER_CHANNEL` to another installed Chromium channel if needed. Without the module path, only the HTTP checks run. The browser checks exercise fresh page loads, report sign-in and refresh, the workspace links, detail URLs from fixture data, aliases and error handling.

## Release checks

- Include new source files and rebuild from the same revision. The Dockerfile builds both `dist` and `dist-server`. For a separate Node deployment, run `npm run build` in the build environment and transfer both directories together. Avoid mixing an older HTML entry point with new hashed assets.
- Forward API requests with their original paths to the Node service. A signed-out `GET /api/meta` should return HTTP 401 with a JSON body. A successful signed-in `POST /api/snapshot` returns JSON.
- Serve existing files under `/assets/`, `/branding/`, `/icons/`, `/samples/` and `/templates/` directly. Other UI paths should return the SPA entry on direct visits and refresh. Keep query strings on redirects.
- Verify `/reports?r=trends`, `/review?view=pending`, `/decisions`, `/workspaces?analysis=quality`, `/planning` and an authorized record URL through the actual staging ingress. Confirm session persistence and access using a staging test account.
- The local fixture checks do not validate staging DNS, TLS, reverse proxy rules, identity storage or external data connections. Keep staging service settings separate from the in-memory test process.
