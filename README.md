<div align="center">

<img src="assets/icon.png" width="96" alt="CashBook app icon" />

# CashBook

**An offline personal finance app for Android.**
Track income and spending, set budgets, remember bills, save toward goals, and keep track of money you lend or borrow. No account needed.

![Version](https://img.shields.io/badge/version-1.0.1-18181B)
![Platform](https://img.shields.io/badge/platform-Android%207%2B-3DDC84?logo=android&logoColor=white)
![Expo SDK](https://img.shields.io/badge/Expo%20SDK-54-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

[Screenshots](#screenshots) · [Features](#features) · [Getting started](#getting-started) · [Build an APK](#build-an-android-apk) · [How it works](#how-it-works)

</div>

---

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.png" width="200" alt="Home screen with total balance, shortcuts and the cash flow chart" /><br /><b>Home</b></td>
    <td align="center"><img src="docs/screenshots/home-dark.png" width="200" alt="Home screen in dark mode" /><br /><b>Dark mode</b></td>
    <td align="center"><img src="docs/screenshots/chart-monthly.png" width="200" alt="Monthly chart of money in and out, compared with last month" /><br /><b>Monthly chart</b></td>
    <td align="center"><img src="docs/screenshots/add-transaction.png" width="200" alt="Form for adding an expense" /><br /><b>Add a transaction</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/activity.png" width="200" alt="Transactions grouped by day" /><br /><b>Activity</b></td>
    <td align="center"><img src="docs/screenshots/budgets.png" width="200" alt="Monthly budgets by category" /><br /><b>Budgets</b></td>
    <td align="center"><img src="docs/screenshots/bills.png" width="200" alt="Upcoming and recurring bills" /><br /><b>Bills</b></td>
    <td align="center"><img src="docs/screenshots/lend-borrow.png" width="200" alt="Money lent and borrowed, with repayments" /><br /><b>Lend &amp; Borrow</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/goals.png" width="200" alt="Saving goals with progress bars" /><br /><b>Goals</b></td>
    <td align="center"><img src="docs/screenshots/profile.png" width="200" alt="Profile with balance, backup and statement shortcuts" /><br /><b>Profile</b></td>
    <td align="center"><img src="docs/screenshots/statement.png" width="200" alt="Choosing a period for a PDF statement" /><br /><b>PDF statement</b></td>
    <td align="center"><img src="docs/screenshots/appearance.png" width="200" alt="Light and dark mode and theme colors" /><br /><b>Appearance</b></td>
  </tr>
</table>

<sub>Screenshots use made-up demo data.</sub>

## Features

### Money
- **Income and expenses** with a title, category, date and note. Past dates are supported.
- **Cash flow chart** with weekly, daily and monthly views. The daily and monthly views compare spending with the period before.
- **Balance chart**: drag across it to see the balance on any day.
- **PDF statements** for this month, last month, the last 3 months, this year or all time.

### Planning
- **Budgets**: a monthly limit for each category, with a warning from 80%.
- **Bills**: one-time, weekly, monthly or yearly. Marking a bill as paid records the expense and moves it to its next due date.
- **Lend & Borrow**: who owes whom, partial repayments, and an option to record the money in your cash book.
- **Saving goals** with a target, progress, emoji and color. Adding funds to a goal does not change your total balance.
- **One daily reminder** at a time you choose, which also covers bills due and budgets running low.

### Make it yours
- **Light, dark or system** mode, with solid, gradient or custom theme colors.
- **12 fonts**, including serif styles that match Georgia and Times New Roman.
- **14 currencies**: ৳ $ € £ ₹ Rs SAR AED RM ¥ CN¥ C$ A$ ₽. This changes the sign only; amounts are not converted.
- **Profile picture**, or your initials if you don't add one.

### Your data
- **Works offline.** Everything is stored on the phone in SQLite. CashBook has no server, ads or analytics.
- **App lock** with fingerprint or face, with the phone's PIN as a fallback.
- **Backup and restore** using a JSON file that you save wherever you like.
- **Clear All Data** erases your records and keeps your profile and settings.
- **Delete Account** erases everything on the phone (records, profile, picture, settings and reminders) and returns to the welcome screen.

> [!IMPORTANT]
> - Backup files are **not encrypted**. Keep them somewhere private.
> - Backups don't include the currency, the light/dark setting or the profile picture. Set these again after restoring on a new phone.
> - If Android's own backup is turned on, the phone may also copy app data to your Google account.

## Getting started

### You need
- [Node.js](https://nodejs.org/) 20.19.4 or newer
- An Android phone, or an emulator

### 1. Install

```bash
git clone https://github.com/farhanshahriyar/CashBook-App.git
cd CashBook-App
npm ci
```

`npm ci` installs the exact versions in `package-lock.json`. To add an Expo or React Native library, use `npx expo install <package>` so that its version matches the SDK.

### 2. Run

**With Expo Go** (quickest):

```bash
npx expo start
```

Scan the QR code with Expo Go. The phone and computer must be on the same Wi-Fi; if they can't connect, add `--tunnel`.

> [!NOTE]
> This project uses **Expo SDK 54**, and Expo Go only opens projects made for its own SDK. If you see *"Project is incompatible with this version of Expo Go"*, install the SDK 54 version from [expo.dev/go](https://expo.dev/go) or use the [direct APK](https://github.com/expo/expo-go-releases/releases/download/Expo-Go-54.0.8/Expo-Go-54.0.8.apk).

**As a real app** (needs the [Android SDK and JDK 17](https://docs.expo.dev/get-started/set-up-your-environment/)):

```bash
npx expo run:android
```

## Build an Android APK

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease        # Windows: .\gradlew.bat assembleRelease
```

The APK is saved to `android/app/build/outputs/apk/release/app-release.apk`.

- The `android/` folder is generated and is not in Git. Change `app.json` or `plugins/` instead of editing it.
- `expo prebuild` may rewrite the `android` and `ios` scripts in `package.json`. Undo that change before committing.
- For each release, raise `version` and `android.versionCode` in `app.json`, and `version` in `package.json`.

### Signing

Release builds look for a properties file at `../keys/cashbook-release.properties`, next to the project folder. To keep it elsewhere, set its path in the `CASHBOOK_SIGNING_PROPERTIES` environment variable.

```properties
storeFile=/full/path/to/your-key.jks
storePassword=...
keyAlias=...
keyPassword=...
```

Without this file, the build uses Android's debug key. That is fine for testing, but not for sharing: Android only installs an update that is signed with the same key as the installed app. **Never commit the key or its passwords, and keep a backup of both.**

## Tests

```bash
npm run typecheck                  # TypeScript
npm test                           # Unit tests
python tests/db_sql_check.py .     # Database checks (needs Python 3)
npx expo-doctor                    # Expo dependency check
```

The unit tests cover money, charts, bills, budgets, reminders, statements, backup validation, themes and currency. Screens are checked by hand.

## How it works

### Built with

| Area | Technology |
|---|---|
| App | React Native 0.81, Expo SDK 54, React 19 |
| Language | TypeScript (strict) |
| Navigation | Expo Router (file-based) |
| Storage | `expo-sqlite` for records, AsyncStorage for settings |
| State | React Context |
| Styling | React Native `StyleSheet` and `twrnc` |
| Device features | `expo-local-authentication`, `expo-notifications`, `expo-print`, `expo-sharing` |

### Project structure

```text
app/                 Screens (each file is a route)
  (tabs)/            Home, Activity, Goals, Profile
  onboarding/        Welcome, profile setup, app lock setup
  bills, budgets, debts, appearance
components/          UI pieces: finance, goals, profile, shared ui
contexts/            App state: finance, planner, user, theme, font, currency, lock, notifications
lib/                 Logic without UI: money, charts, planner, reminders, report, backup
  db/                SQLite tables and queries
plugins/             Expo config plugin for release signing
tests/               Unit tests and database checks
docs/                Screenshots and QA reports
```

Screens read and change data through contexts. Contexts call the queries in `lib/db`, then refresh the state. Calculations live in plain functions in `lib/`, so they can be tested without a phone.

### Database

Data is stored in `cashbook.db`. The tables are created the first time the app opens.

| Table | Holds |
|---|---|
| `transactions` | Income and expenses. The first line of `note` is the title. |
| `goals` | Saving goals, targets and amounts saved |
| `budgets` | One monthly limit for each category |
| `bills` | Amount, next due date, how often it repeats, reminder setting |
| `debts` | Money lent or borrowed, and how much is repaid |

Dates are saved as `YYYY-MM-DD` text in the phone's local time.

### When you change the code

- Import `Text` and `TextInput` from `components/ui/Typography`, not from `react-native`. Otherwise, the chosen font and dark mode text color won't apply.
- Use `COLORS` inside `themed(() => StyleSheet.create(...))`. A fixed color such as `#FFFFFF` for a background can hide text in dark mode.
- Format amounts with `formatCurrency`, and read typed amounts with `parseAmount`.
- Keep the app offline, and don't change existing tables in a way that breaks saved data.

## Platform support

CashBook is built and tested on **Android**. iOS and web have not been tested for this release.

## Contributing

1. Create a branch from `main`.
2. Make your change, then run `npm run typecheck` and `npm test`.
3. Check the screen in both light and dark mode.
4. Open a pull request that says what changed and why.

Found a bug? [Open an issue](https://github.com/farhanshahriyar/CashBook-App/issues) with your phone model, Android version and the steps to reproduce it.

## Author

Built by [Farhan Shahriyar](https://github.com/farhanshahriyar) and [Mashrur Bin Morshed](https://github.com/MashrurBinMorshed),, with contributions from [everyone who has helped](https://github.com/farhanshahriyar/CashBook-App/graphs/contributors).
