# ExamRatio — Project Import & Multi-Account Migration Guide

When importing, remixing, or deploying **ExamRatio** on a different Google account, AI Studio workspace, or custom host, some cloud services remain linked to the original owner's Google Cloud / Firebase project until rebound. Follow the checklist below so the new owner does **not** run into `"Contact Owner"` / permission-denied errors.

---

## 1. Firebase & Firestore Rebinding

By default, `firebase-applet-config.json` points to the original workspace's Firebase project and named Firestore database.

To bind the app to **your own** Firebase project:

1. In [Firebase Console](https://console.firebase.google.com/), create or select your project and register a **Web App**.
2. Enable **Authentication** -> **Sign-in method** -> **Email/Password** and **Google**.
3. Under **Authentication** -> **Settings** -> **Authorized domains**, add your preview/production domain (e.g. `localhost`, `your-app-domain.run.app`).
4. Create a Firestore database and deploy `firestore.rules` (using Firebase CLI `firebase deploy --only firestore:rules` or AI Studio Firebase setup).
5. Either:
   - Update `firebase-applet-config.json` with your new Firebase Web config, **OR**
   - Set environment overrides in `.env` / hosting secrets:
     - `VITE_FIREBASE_API_KEY`
     - `VITE_FIREBASE_AUTH_DOMAIN`
     - `VITE_FIREBASE_PROJECT_ID`
     - `VITE_FIREBASE_STORAGE_BUCKET`
     - `VITE_FIREBASE_MESSAGING_SENDER_ID`
     - `VITE_FIREBASE_APP_ID`
     - `VITE_FIREBASE_DATABASE_ID` *(leave empty if using your default `(default)` Firestore DB)*
     - `FIREBASE_PROJECT_ID` *(server-side Firebase Admin verification)*

---

## 2. Google OAuth ("Sign in with Google")

If Google Sign-In shows an `OAuth consent` or `Contact Owner` error on a new account:

1. Open [Google Cloud Console -> APIs & Services -> OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent) in **your** Google Cloud project.
2. Add your Authorized JavaScript origins & Redirect URIs for your current `APP_URL`.
3. Create or copy your own **OAuth 2.0 Web Client ID** and set `GOOGLE_CLIENT_ID` (and optionally `VITE_GOOGLE_CLIENT_ID`) in environment secrets.
4. Make sure the `APP_URL` environment variable matches your deployed origin.

---

## 3. Transactional Email Delivery (OTP Registration & Forgot Password)

Email OTP verification never exposes codes on the client and requires a live outbound mail provider:

- **Option A — Resend API**: Set `RESEND_API_KEY` and `EMAIL_FROM` in environment variables **or** enter them inside **Admin Portal -> Integrations**.
- **Option B — Gmail / Custom SMTP**: Set `GMAIL_USER` + `GMAIL_APP_PASSWORD` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) in environment variables **or** inside **Admin Portal -> Integrations**.

---

## 4. Payments, AI & Media Storage

- **Gemini AI (`GEMINI_API_KEY`)**: Set a valid server-side Gemini API key in environment secrets for Daily AI Mock Tests and VEDA AI.
- **Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)**: Configure in environment secrets or **Admin Portal -> Integrations**.
- **Local SQLite & Uploads**: ExamRatio stores courses, batches, users, job alerts, and uploaded images under `data/` (`data/uploads/avatars`, `data/uploads/batches`). Back up or mount a persistent volume for `data/` when deploying.

---

## 5. Admin Diagnostics

Sign in to the **Admin Control Center** and open **Integrations -> Portability & Import Diagnostics** to verify live which Firebase project, OAuth Client ID, Database, Email Provider, and authorized origin are active on the current instance.
