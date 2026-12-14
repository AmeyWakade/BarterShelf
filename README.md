# BarterShelf

BarterShelf is an Expo Router mobile app for local buy, sell, swap, and rental listings, backed by an Express API and MongoDB. The app targets iOS and Android; it is not a web app.

## Start the backend

Requirements: Node.js 20+ and a MongoDB database (Atlas or local). Configure Cloudinary for hosted listing photos; in development, photos are stored locally under `backend/uploads` if Cloudinary is not configured.

1. In `backend`, copy `.env.example` to `.env`.
2. Set `MONGODB_URI` and a private `JWT_SECRET` of at least 32 characters. Set `CLOUDINARY_URL` to use Cloudinary for photo uploads. Configure Brevo transactional email (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, and `SUPPORT_EMAIL`) for OTP and operational emails. Development logs codes to the backend console when email is not configured; production requires the Brevo API key and sender address.
3. To enable provider login, set `GOOGLE_OAUTH_CLIENT_IDS` to the comma-separated Google OAuth client IDs and set `APPLE_CLIENT_ID` to your Apple bundle/service ID. Provider IDs are public identifiers; do not place provider client secrets in the mobile app.
4. Install and start the API:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

For a development marketplace feed with sample Pune listings, run `npm run seed` once from `backend` after configuring the database.

The API listens on port 4000 and exposes `/health` for a connection check. Vendor accounts are not marked verified by signup; an administrator must verify them in the database using a separate trusted admin process.

## Start the mobile app in Expo Go

1. From the project root, install dependencies with `npm install`.
2. Create a root `.env` file with your computer's LAN IPv4 address, for example:

   ```dotenv
   EXPO_PUBLIC_API_URL=http://192.168.1.25:4000/api
   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-ios-client-id
   EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your-android-client-id
   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-web-client-id
   ```

   Find the address with `ipconfig` on Windows. Your phone and computer must be on the same Wi-Fi network, and Windows Firewall must allow Node.js on private networks. `localhost` only works in a simulator running on the same computer.
3. Start Expo with `npx.cmd expo start --lan` in PowerShell (or `npm.cmd run start -- --lan` if PowerShell blocks `npx.ps1`). Scan the QR code in Expo Go.

For iOS, allow BarterShelf to access the local network when prompted. For the iOS Simulator, set a simulated location from **Features > Location** before browsing or publishing. Choose a preset or enter coordinates for the neighborhood you want to test; a simulator may not have a current location fix by default. Development photo uploads are stored on the backend machine; configure `CLOUDINARY_URL` for hosted photos.

Push notifications need an EAS project ID. Run `npx.cmd eas init` from the project root (after signing in to Expo) and keep the generated `extra.eas.projectId` in the Expo app config. Push tokens are registered after sign-in; Expo Go support varies by SDK/platform, so use an EAS development build to validate device notifications before release.

## Run on Windows with Android

Requirements: Node.js 20+, Android Studio with an Android emulator (or an Android phone with Expo Go), and a reachable MongoDB database.

1. In PowerShell, open the project root and install app dependencies: `npm.cmd install`.
2. Configure and start the backend in a second terminal. Copy `backend/.env.example` to `backend/.env`, set `MONGODB_URI` and a private `JWT_SECRET` of at least 32 characters, then run `cd backend`, `npm.cmd install`, and `npm.cmd start`.
3. Set `EXPO_PUBLIC_API_URL` in the root `.env` to `http://<computer-LAN-IP>:4000/api` for a physical phone, or `http://10.0.2.2:4000/api` for the standard Android emulator. Allow Node.js through Windows Firewall on private networks.
4. For Expo Go, run `npm.cmd start -- --lan` from the project root and scan the QR code. For an Android emulator with the Android SDK installed, run `npm.cmd run android`.

The phone/emulator and computer must be able to reach the API host. A deployed HTTPS API URL can be used instead of the local address.

## Implemented flows

- Email/password signup and sign-in with buyer, individual seller, or vendor roles.
- Email verification and password recovery with expiring, hashed six-digit OTPs; access tokens expire after 15 minutes and rotating refresh tokens are stored in Expo SecureStore. Google ID tokens and Apple identity tokens are verified by the API.
- GPS permission and neighborhood storage, adjustable 1–10 km discovery radius, text/category search, condition and transaction filters.
- Multi-item draft batching, review, up to four camera/gallery photos per item, Cloudinary or local-development photo upload, and bulk publish.
- Nearby seller bundle matching, listing detail, sale/rental pickup transactions, sales summary, and text/cash/trade chat offers.
- Expo push alerts for messages, offers, pickup requests, transaction completion, and rental-deposit status changes. Tapping alerts opens the related chat or transaction; sign-out removes the current device token.
- Admin-only report moderation, account suspension with active-listing/photo removal, and seller ratings aggregated from completed buyer transactions.
- Rate limits on sign-in and listing APIs, Helmet security headers, and Mongo operator sanitization.
- Recent search history stored locally per signed-in account (last five queries, clearable from the focused search field).
- `bartershelf://listing/<id>` deep links and native association configuration for `https://bartershelf.app/listing/<id>` listing shares.
- Saved search alerts with category, phrase, location, and 1–10 km radius matching; notification taps open the matching listing.
- Seller analytics for daily unique listing views, active neighbor-initiated chats, completed transactions, earnings, and 30-day charts.
- Transaction-linked dispute tickets with up to four uploaded evidence photos and an administrator resolution queue.
- English, Marathi, and Hindi language selection persisted on the device; navigation, discovery, profile, saved-search, and analytics screens react immediately to language changes.
- Nearby feed pagination (20 items per page) and mutually applied user block filters for discovery, bundle matching, search, and messaging.
- Duplicate chat prevention per listing and user pair; accepted cash/trade offers reserve the listing and create a transaction.
- Sale/swap completion marks listings sold and cleans up their photos; completed rentals are marked rented. Rental deposit state is recorded for tracking only—the app does not hold, transfer, or escrow money.
- In-app account deletion, public privacy policy and account-deletion request pages, listing/message reporting, and user blocking.
- Full-screen Neighborhood Radar with camera overlay, compass-calibrated magnetometer azimuth, and swipe-to-sweep fallback; radar results follow the feed's active radius, search, and transaction filter.

## API overview

- `POST /api/auth/register`, `POST /api/auth/verify-otp`, `POST /api/auth/resend-verification`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `POST /api/auth/oauth/:provider`, `GET/PATCH /api/auth/me`
- `POST /api/listings` accepts one listing or an array; `GET /api/listings/nearby`; `GET /api/listings/mine`
- `POST /api/bundle-match`
- `POST /api/uploads/images` (Cloudinary or local development storage)
- `POST /api/transactions`, `GET /api/transactions/sales`, `PATCH /api/transactions/:id/complete`
- `GET/POST /api/chats`, `GET/POST /api/chats/:id/messages`
- `DELETE /api/users/account` (authenticated account/data deletion); `POST /api/users/block`; `DELETE /api/users/block/:userId`
- `POST /api/reports` (listing or chat-message report)
- Public pages: `https://<your-api-domain>/privacy-policy` and `https://<your-api-domain>/delete-account`
- Public deletion requests are queued in MongoDB for identity verification. Configure an operator workflow and support contact before launch; the form intentionally does not delete accounts based on email alone.

## Production deployment notes

To grant moderation access, first create a trusted account normally, then set that account’s `role` field to `admin` in the protected MongoDB `users` collection using an operator-controlled database session. Never expose an admin promotion endpoint to ordinary users. Banned accounts are rejected by authenticated APIs and sign-in.

Universal links require ownership/configuration of `bartershelf.app`: host Apple’s `apple-app-site-association` file and Android’s `/.well-known/assetlinks.json` with your real Apple Team ID, production bundle ID, and Android signing-certificate SHA-256 fingerprint. The Expo scheme works independently. Build a new native app binary after changing associated-domain or intent-filter settings.

The source includes input validation, hashed passwords, signed bearer sessions, request rate limiting, security headers, bounded upload sizes, geospatial indexes, and error responses. A real launch still needs production hosting and secrets, verified MongoDB/Cloudinary configuration, backup/monitoring, privacy and retention policies, and device testing. Configure `TRUST_PROXY_HOPS` to match the number of trusted reverse proxies in front of the API so IP-based rate limits use the actual client address. Use [OPERATIONS.md](OPERATIONS.md) for deletion-request handling, backup recovery drills, and Render/RevenueCat monitoring. The Render health check should use `/ready`, which requires a connected database.

### Production release configuration

- Set `EXPO_PUBLIC_API_URL` to the public HTTPS API endpoint in the EAS `production` environment. Production builds fail if it is missing or not HTTPS.
- Run `npx eas init`, then set its project ID as `EXPO_PUBLIC_EAS_PROJECT_ID` in EAS. Production builds require it for push-token registration.
- Set `EXPO_PUBLIC_SUPPORT_EMAIL` in EAS and `SUPPORT_EMAIL` on the backend to the public support address. The current configured address is `bartershelfworks@gmail.com`.
- Configure backend email on Render with Brevo: set `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` (the verified sender, for example `no-reply@your-domain`), and `BREVO_SENDER_NAME=BarterShelf`. Keep `SUPPORT_EMAIL` as the reply-to and support inbox. Email uses Brevo's HTTPS API so it works on Render Free without SMTP ports.
- Set backend `CORS_ORIGINS` to a comma-separated list of trusted website origins. Production startup rejects missing or wildcard CORS configuration.
- The Android package and iOS bundle ID are `com.ameywakade.bartershelf`. The first release is Android-only; configure Android signing in EAS and do not submit an iOS build for this release.
- Build the Play App Bundle with `eas build --platform android --profile production`. Submit it to Play's internal track with `eas submit --platform android --profile internal`; the `production` submit profile targets public production and must only be used after Play testing and production-access approval.
- Keep the public privacy policy and account-deletion pages reachable on the deployed API domain. Configure operator review for web deletion requests.
- In Google Play Console, create the auto-renewing annual product `vendor_annual` at ₹150 per year for India. In RevenueCat, attach it to the `vendor_access` entitlement and the current offering's annual package. Set `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` in EAS and configure a RevenueCat webhook to `POST /api/billing/revenuecat/webhook`; its Authorization header must match `REVENUECAT_WEBHOOK_AUTH_TOKEN` on the backend. Keep `REVENUECAT_VENDOR_PRODUCT_ID=vendor_annual`.
- Set `EXPO_PUBLIC_ADMOB_ANDROID_APP_ID` and `EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID` in the EAS production environment. AdMob is configured for consent-gated, non-personalized banner ads only: one labeled, compact banner appears below the nearby listing row after at least eight listings. There are no full-screen ads. Mark the Android Play listing as containing ads.
- The vendor purchase screen appears after a vendor finishes email verification and on later sign-ins until the backend confirms an active subscription. The server only accepts RevenueCat webhook confirmations; vendor listing publishing is blocked without an active paid period. Expired vendor listings are deactivated and can be republished after renewal.
- Configure the first Play rollout for India only, set the vendor subscription's India price to ₹150/year, and complete Play's data-safety and ads declarations before submitting.
