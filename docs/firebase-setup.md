# Firebase connection guide

The original setup recorded that Venility Web was registered, Email/Password was enabled, and Firestore existed. Confirm those settings in the selected project before using the live app.

Release the updated client and rules together: the completion action now writes a private event update and its campus-safe history summary atomically. After both are live, an administrator can use **Events → Publish past event history** if the button appears for older completed records. No index deployment is needed for this change.

## 1. Add your web app configuration

In Firebase Console open **Settings → Project settings → General → Your apps → Venility Web**. Find the web SDK configuration.

Copy `.env.example` to `.env.local` in the repository root and fill these values:

```dotenv
VITE_FIREBASE_API_KEY=your-apiKey-value
VITE_FIREBASE_AUTH_DOMAIN=venility-3124b.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=venility-3124b
VITE_FIREBASE_APP_ID=your-appId-value
VITE_USE_FIREBASE_EMULATORS=false
```

Use the exact values from your console, without the JavaScript object syntax. Restart `npm.cmd run dev` after changing this file. `storageBucket`, `messagingSenderId`, `measurementId`, and Google Analytics are unnecessary for the features used here.

These Vite variables identify the web app and are included in the browser bundle. They do not replace Security Rules. Never put service-account JSON, private keys, or Admin SDK credentials in them.

## 2. Publish Firestore Rules

In **Databases & Storage → Firestore Database → Rules**, compare the deployed rules with the repository's complete `firestore.rules`. Publish the checked-in rules only when authorized, after emulator verification. No remote rules were read or published during local development.

Do not replace them with a public allow-all rule. The checked-in rules validate student profiles, role boundaries, organization links, event transitions, bookings, registrations, and attendance. They have local emulator tests.

Alternatively, after separately authenticating the Firebase CLI, deploy only rules/indexes with an explicitly selected project. This agent has not run that operation. The repository does not set a default live Firebase project.

## 3. Create the first administrator

1. Start the app and register your own account using the Login page's **Create an account** form. It creates an Authentication user and a student profile.
2. Open **Authentication → Users**, find that account, and copy its UID.
3. Open **Firestore Database → Data → users → that exact UID**.
4. Change `role` from `student` to `admin`. Leave `organizationId` as the actual `null` value, not the string `"null"`.
5. The open app subscribes to its profile and should redirect to the Admin Dashboard. Sign out/in if necessary.

If manually creating the Authentication account instead, also create the matching `users/{UID}` document:

| Field | Firestore type | Value |
| --- | --- | --- |
| fullName | string | Your full name |
| email | string | Exact Authentication email |
| role | string | admin |
| organizationId | null | null |
| createdAt | timestamp | Current date/time |

Do not store an `id` field inside the document. Its ID is already the UID.

## 4. Prepare the roles

Register separate student and officer accounts through the app. As admin, open **Users & permissions**, change the officer account's role to **Organization officer**, and leave the organization unassigned. The officer can now create one organization. Its document creation and account linking happen together.

Additional officers can be assigned to that organization through the admin section. The client prevents reassignment while the officer owns unfinished events; administrators should settle those workflows first.

## 5. Try the workflow

As admin create an available room. As officer create an organization and an event, then submit it. As admin approve from **Events** or **Reservations**; either action publishes the event and confirms the room in one transaction. As student register; as officer record attendance. See the [database design](./database.md) for compatibility with pre-existing reservations and rejection notes.

Collections appear automatically when records are first written. No need to manually create empty collections.

## Password reset

In **Authentication → Sign-in method**, confirm **Email/Password** is enabled. The login page's **Forgot password?** flow uses Firebase's hosted reset handler and does not require a custom redirect domain or mail service. Review the **Password reset** email under **Authentication → Templates**. If the project offers email enumeration protection, keep it enabled. Verify actual delivery with an approved test account; the emulator checks the reset request without sending an email. Firebase's session persistence keeps sign-in across refreshes within the tab's browser session, not across independent sessions.

## Local emulators

For development that must not touch the live project, set these overrides in the PowerShell window that will start Vite. They take precedence over `.env.local` without editing it:

```powershell
$env:VITE_FIREBASE_API_KEY='demo-key'
$env:VITE_FIREBASE_AUTH_DOMAIN='demo-venility.firebaseapp.com'
$env:VITE_FIREBASE_PROJECT_ID='demo-venility'
$env:VITE_FIREBASE_APP_ID='demo-app'
$env:VITE_USE_FIREBASE_EMULATORS='true'
npm.cmd run dev -- --port 5174 --strictPort
```

Requires Java 21+ for Firestore. Start emulators in one terminal:

```powershell
npm.cmd exec -- firebase emulators:start --project demo-venility --only auth,firestore
```

Firebase CLI prints the Emulator UI URL; the app uses Authentication on 9099 and Firestore on 8080.

To exercise the full UI, with both emulators and Vite running:

```powershell
$env:VENILITY_PREVIEW_URL='http://127.0.0.1:5173'
node scripts/browser-check.mjs
```

Use the URL actually printed by Vite. The script requires installed Microsoft Edge, resets the demo Firestore data, and creates demo users/records in `demo-venility` only. Screenshots go in `.screenshots/`. Local emulator records are separate from the live Firebase Console.

## Troubleshooting

- **Connection instructions instead of login:** an environment variable is missing. Check `.env.local`, then restart Vite.
- **Permission denied:** publish the exact checked-in rules and confirm your user profile's role and UID.
- **Profile unavailable after signup:** fix the rules/connection, then use **Recover student profile**. Recovery never grants an elevated role.
- **Room approval fails:** check capacity, room status, organization status, time conflicts, and whether the event was submitted rather than left as draft.
- **Email/password provider error:** confirm Email/Password remains enabled in Authentication.
- **Recent login required:** sign out and back in before changing password/email.
- **Unauthorized domain on a verification link:** check Authentication settings and authorized domains for your localhost or deployed domain.
- **Emulator port already in use:** stop the owned emulator instance before starting another. Do not terminate unrelated Java processes.

Official references: [Firebase web setup](https://firebase.google.com/docs/web/setup), [Firestore quickstart](https://firebase.google.com/docs/firestore/quickstart), [transactions](https://firebase.google.com/docs/firestore/manage-data/transactions).
