# StockUp — mobile app

React Native (Expo) app for both sides of StockUp: shoppers asking nearby shops
what's in stock, and shopkeepers replying and handing orders over.

## Running it

The app talks to the Spring Boot backend, so start that first:

```bash
cd ../infrastructure/compose && docker compose up -d
```

```bash
cd ../backend && ./mvnw spring-boot:run
```

Then start the app:

```bash
npm ci
npm start
```

Press `w` for the browser, `i` for the iOS Simulator (needs Xcode), or scan the
QR code with Expo Go on your phone.

### Testing on a physical phone

`localhost` on your phone is the phone itself, so point the app at your Mac's
LAN IP by creating `mobile/.env`:

```
EXPO_PUBLIC_API_URL=http://192.168.1.42:8080
```

Find the IP with `ipconfig getifaddr en0`. Both devices must be on the same
Wi-Fi network.

### Reading the OTP without real email

Run the backend with the console email provider and the login code is printed
to the server log instead of being emailed:

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="--stockup.email.provider=console"
```

## How it's put together

```
src/
├── theme/       tokens.ts (the design system) + statusMap.ts (enum → color meaning)
├── components/  shared UI primitives
├── api/         typed client + endpoints, matching the backend contracts
├── state/       AuthContext — session, role, merchant profile
├── screens/     grouped by audience: customer / merchant / shared / auth
└── navigation/  tab + stack structure, switches on merchant vs shopper mode
```

### Design and production builds

The app uses StockUp’s Fresh Market palette and shares typography, spacing and
motion tokens across shopper and merchant screens. See the root [design guide](../DESIGN.md).
Status colors are mapped in `src/theme/statusMap.ts`.

Set `EXPO_PUBLIC_API_URL` to the deployed HTTPS backend. Run
`npx tsc --noEmit` for type checking and `npx expo export --platform web`
to build the PWA. Serve the exported `dist/` directory over HTTPS.
