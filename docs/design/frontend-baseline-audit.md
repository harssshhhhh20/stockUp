# StockUp frontend baseline audit

Reviewed the Expo application and the standalone admin web console at checkpoint `e19e61b`. The scope included 20 app screens, 30 shared component files, navigation, state and data contracts. Observations are source-based except the previously rendered web sign-in. Scores are an Impeccable baseline for prioritization. Native assistive technology and device performance require separate verification.

| Area | Score | Main finding |
| --- | ---: | --- |
| Accessibility | 2/4 | Email and code controls need explicit accessible names. Small single-line navigation labels need large-text verification. |
| Performance | 2/4 | Several long histories and queues use unvirtualized scroll views. The home mounts a map before it knows whether the user needs it. |
| Theming | 2/4 | Shared tokens exist, alongside competing card, pill and emphasis treatments and hard-coded values. |
| Platform conformance | 2/4 | Native stacks and insets are in place. Floating navigation and custom fields need greater consistency with platform behaviours. |
| Adaptivity | 2/4 | Existing centered columns help on wide screens. They leave substantial room unused and some filters depend on sideways scrolling. |
| **Total** | **10/20** | **Significant work needed** |

| Priority | Surface | Finding and proposed remedy |
| --- | --- | --- |
| High | Auth and onboarding | A rendered email field lacked an accessible name, and the OTP uses an unlabeled invisible input plus separate display inputs. Use one labeled OTP field, link validation to fields, preserve paste, email and role changes, and keep the form reachable with the keyboard open. |
| High | Customer Home and area | The home substitutes a live pickup or reply for the create-list action. Greeting, range and always-visible map push nearby shops down. Keep basket creation in place, display active work separately, and make area, range, list and map deliberate choices. Keep saved places, real pins, GPS and the blue search circle. |
| High | Customer Lists and merchant home | Failed requests can be displayed as empty results. Surface failure and retry separately, including menu management. Preserve usable cached rows when a refresh fails. |
| High | Shop selection and reply comparison | Repeated cards make similar replies hard to scan. Align quote, covered items and missing quantities. Keep quotes tied to the quantity offered and reflect optional quotes honestly. |
| High | Merchant Requests and response | The current bulk action and the send action sit at opposite ends of the item list. Keep the timer, completion and send action visible. Preserve per-item overrides, partial quantities, optional quotes and final server validation. |
| Medium | Drafts, menus and profiles | Preserve saved drafts, notes, units, menu photos and zoom, account editing, About, sharing and logout. Use inline form feedback and a single hierarchy per task. |
| Medium | Pickup, history, rating and updates | Active pickups and terminal statuses need distinct treatments. Expired should be reachable without horizontally hunting. Keep directions, pickup codes, cancellation and eligible rebooking. Preserve notification targets and the relationship between a request, offer and reservation. |
| Medium | Merchant metrics and menu management | Move performance out of the primary live work queue while keeping it reachable. Display only existing business metrics, using text or numbers with explicit periods and retry. |
| Medium | Admin | Replace browser score prompts with one labeled review form. Use readable status labels, appropriate wide and narrow layouts and pagination where the existing API supports it. Preserve admin-only access. |

Post-approval, verify the complete customer and merchant tasks with real authenticated data, use VoiceOver and TalkBack on the native screens, compare browser captures at phone, tablet and desktop sizes, then repeat the Impeccable audit and critique.

## Rollout verification

The Expo app exported for iOS, Android and web. Browser smoke checks used isolated data and ran at 320, 390, 430, 768 and 1440 CSS pixels. They covered grocery basket creation and the submitted grocery payload, legacy food history, opening multiple offer breakdowns, Expired order filters, account edit layout, the merchant queue and partial-availability payload without a quote, merchant performance, and the pickup code screen.

The rendered review tightened the merchant section headings at 320 pixels, kept order filters accessible without horizontal scrolling, and moved transient confirmations clear of screen headers. Touch behaviour, keyboard insets, VoiceOver and TalkBack still need a pass on physical devices. The backend and admin console are outside this Expo rollout.
