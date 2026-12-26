# StockUp

Ask the shops on your street what's in stock — before you walk over.

A shopper posts a list of what they need. Nearby shops get it, reply with what
they actually have, and the shopper reserves at whichever shop suits them. The
handover is confirmed with a 6-digit code.

## Repository layout

```
backend/          Spring Boot 3.5 API (Java 23 target, PostgreSQL, Redis, RabbitMQ, Flyway)
mobile/           React Native (Expo) app — both shopper and shopkeeper
infrastructure/   docker compose for Postgres, Redis, RabbitMQ
docs/             changelog and notes
admin/            Browser console for merchants, stores and reservations
```

## Running it locally

Start the infrastructure:

```bash
cd infrastructure/compose && docker compose up -d
```

Start the API (defaults to printing login codes to the log, so no email
provider is needed):

```bash
cd backend && ./mvnw spring-boot:run
```

Start the app:

```bash
cd mobile && npm ci && npm start
```

Press `w` for the browser, or scan the QR code with Expo Go. See
[`mobile/README.md`](mobile/README.md) for testing on a physical phone.

## Configuration

All secrets come from the environment — see [`.env.example`](.env.example).
Nothing is required for local development.

| Variable | Purpose |
|---|---|
| `EMAIL_PROVIDER` | `console` (default) logs login codes; `brevo` sends real email |
| `BREVO_API_KEY` | Brevo key, only needed when `EMAIL_PROVIDER=brevo` |
| `EMAIL_SENDER` | From-address for outgoing mail |
| `JWT_SECRET` | Token signing key — **set this in any deployed environment** |
| `ADMIN_EMAIL` | Grants `ADMIN` to this account on boot (the user must already exist) |
| `ADMIN_TOTP_SECRET` | Private Base32 authenticator key for the account named by `ADMIN_EMAIL` |
| `STOCKUP_DB_POOL_SIZE` | Maximum PostgreSQL connections per API instance (default 12) |

## Backend hosting on Render

Deploy the backend as a Render Docker web service. Use the repository root
as the build context and `backend/Dockerfile` as the Dockerfile path.
The image builds with Maven 3.9.16 and Java 25 and runs on a Java 25 JRE.

1. Configure `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_URL`,
   `RABBITMQ_URL` and `JWT_SECRET` in the service environment.
2. Set `STOCKUP_EMAIL_PROVIDER=brevo`, `BREVO_API_KEY` and a verified
   `EMAIL_SENDER`. Set `CORS_ALLOWED_ORIGINS` to the deployed web app origin.
3. Set the Render health check path to `/api/health`. It returns `UP`
   without authentication and checks process liveness.
4. Set `EXPO_PUBLIC_API_URL` to the Render HTTPS URL before exporting the
   web build or building the native app. The admin console is available
   at `/admin/index.html` on the API origin.

The admin console and its API use the same HTTPS origin. After the session
security upgrade, existing sessions expire and users must sign in again. Ship
an updated native build to move stored credentials into the OS keychain or
keystore. Redis now holds active sessions, so authentication fails closed
while Redis is unavailable. The public `/api/health` is a liveness endpoint.

### Admin authenticator setup

V1 enrolls the account named by `ADMIN_EMAIL`. Generate a different random key
for each environment in a private terminal:

```sh
python3 -c 'import base64, secrets; print(base64.b32encode(secrets.token_bytes(20)).decode())'
```

Add the key as a secret named `ADMIN_TOTP_SECRET` in the hosting environment.
In your authenticator app, add a manual time-based account using the same key,
six digits, a 30-second period and SHA-1. Store a recovery copy in your password
manager. If the authenticator is lost, replace the environment key and enroll
the replacement on a trusted device. Keep the key out of Git and chat.

The console asks for the email code first, then the authenticator code. Only
the configured account can complete this flow. Existing admin sessions require
a new sign-in after upgrading.

## How the domain fits together

1. **Basket** — a shopper's list. Broadcasts to nearby shops shortly after
   creation, then expires 15 minutes later.
2. **Broadcast** — the fan-out to shops within the search radius. Each shop is
   a *recipient* and moves `PENDING → VIEWED → RESPONDED`.
3. **Merchant offer** — a shop's reply, per item: available, partial, or none.
4. **Reservation** — the shopper commits to one offer.
   `PENDING_NOTIFICATION → ACTIVE` (an OTP is issued) `→ COMPLETED`, or a
   cancellation/expiry.
5. **Notifications** — shoppers and merchants receive in-app updates and
   eligible devices can receive push alerts.

### Bharosa Score

Merchant trust scores reflect pickup outcomes, responsiveness and customer
ratings. Shop discovery and profiles show the score and relevant trust signals.

## Tests

The session and admin MFA changes went through a separate staging deployment
and smoke checks before they were merged into `main`. End-to-end email code
delivery and admin sign-in still need verification before release.

Start the PostgreSQL, Redis and RabbitMQ Compose services before running the
backend suite. The RabbitMQ integration test publishes a disposable alert and
verifies that the consumer acknowledges it after the referenced request is gone.

```bash
cd backend && ./mvnw test
```

Merchant request alerts and pickup notifications are written to the PostgreSQL
outbox in the same transaction as their in-app notification. The publisher
waits for RabbitMQ confirmation, and the worker retries failed push submissions
before routing them to `stockup.push.failed`. Use a dedicated RabbitMQ virtual
host per environment because queue messages reference that environment's
database. Inspect the outbox and failed queue when alerts are delayed.

## Known gaps

- Remote push notifications require an installed build for validation.
- Account reinstatement and full reservation investigations need dedicated workflows.
- End-to-end cellular testing and capacity measurements are pending.
