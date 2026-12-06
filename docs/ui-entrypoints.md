# Current UI entry points

`src/App.jsx` defines the routes below. Access is enforced by `ProtectedRoute`, `RequireRoute`, and the route permissions in `src/data/accessModel.js`.

## Pages

| Route | Page |
|---|---|
| `/login` | Sign-in and account activation |
| `/` | First available destination for the signed-in user |
| `/insights` | Dashboard and reports |
| `/planning` | Plan selection |
| `/planning/:planId` | Plan details, creation and editing |
| `/smart-reports` | Conversational reports |
| `/decisions` | Decision room |
| `/invoices` | Collected invoices |
| `/collection` | Uncollected invoices |
| `/invoices/:id` | Invoice details |
| `/contracts` | Investment contracts |
| `/contracts/:no` | Contract details and payments |
| `/exclusions` | Exclusion management |
| `/products` | Data sources |
| `/products/:key` | Source details; `foras` uses the Foras product page |
| `/enforcement` | Enforcement management |
| `/enforcement/violations/:key` | Efaa violation details |
| `/enforcement-orders/:enforceNum` | Enforcement-order details |
| `/analysis/:taskId` | Analysis results |
| `/settings` | Available settings destination |
| `/settings/metrics` | Metric dictionary |
| `/settings/metrics/:id` | Metric details |
| `/settings/users` | User management |
| `/settings/roles` | Roles and permissions |
| `/not-authorised` | Access-denied page |

Unrecognised authenticated routes display `NotFound`. Unauthenticated users are redirected to sign-in.

## Compatibility redirects

| Old route | Destination |
|---|---|
| `/executive`, `/dashboard` | `/insights?view=dashboard` |
| `/reports`, `/risk` | `/insights` |
| `/assistant` | `/smart-reports` |
| `/strategic`, `/decision-room`, `/what-if` | `/planning` |
| `/noncollection` | `/collection` |
| `/settings/data-sources`, `/settings/data-quality`, `/data-sources`, `/metrics` | `/settings/metrics` |
| `/enforcement-orders`, `/sanad-orders` | `/enforcement?view=orders` |
| `/sanad-orders/:enforceNum` | `/enforcement-orders/:enforceNum` |
| `/investment-invoices` | `/invoices` |
| `/investment-invoices/:id` | `/invoices/:id` |

Redirects use the access checks of their destination. They are compatibility addresses, not additional product screens.
