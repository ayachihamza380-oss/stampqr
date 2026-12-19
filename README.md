# StampQR (MVP)
Needs Node 20.6+ and PostgreSQL 13+.

1. `npm install`
2. `cp .env.example .env`, then set SESSION_SECRET (`openssl rand -hex 32`).
3. `createdb stampqr`
4. `DEMO_PASSWORD='choose-one-8+' npm run db` (omit DEMO_PASSWORD for no demo data)
5. `npm run dev`

Demo merchant: demo@stampqr.test. Demo customer: 0500000001 (3/4). Both use your DEMO_PASSWORD.

To test with a phone, set APP_URL to your computer's LAN address. Deploy: any Node host plus managed Postgres, with HTTPS.

## Test the flow
Register merchant, save card, open QR. In a private window open the link, register a customer, get a code, enter it in the dashboard. Repeat to the reward, then get a code and press redeem. Reusing a code must fail.

## Limits
Phone numbers are not verified by SMS. No password reset.

## Wallet (optional)
Buttons appear only when the variables are set. PEM values go on one line with `\n` for line breaks.
Google: Wallet console issuer ID, a service account with a key, and that account added as a Wallet API user. Cards stay in demo mode until Google approves the class.
Apple: needs a paid Apple Developer account, a Pass Type ID certificate (as PEM), its key, and the WWDR certificate.
Google passes update after each stamp. Apple passes are issued once (live updates need a PassKit web service and APNs).
