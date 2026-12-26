# CashBook 📱

CashBook is a modern, professional financial management mobile application built with React Native and Expo. It empowers users to track their expenses, monitor income, and achieve their savings goals with a premium, intuitive interface.

---

## ✨ Features

- **📊 Comprehensive Financial Tracking**: Easily record income and expenses with detailed categorisation and notes.
- **🎯 Smart Saving Goals**: Set, track, and manage your financial milestones with visual progress indicators.
- **🛡️ Enterprise-Grade Security**: Protect your sensitive financial data with Biometric Authentication (Fingerprint/FaceID).
- **🎨 Dynamic Typography System**: Personalise your experience by switching between 7 premium Google Fonts globally.
- **🖼️ Interactive Onboarding**: A beautiful carousel-based introduction and seamless profile setup for new users.
- **📄 Professional Reporting**: Export your financial statements and transaction history to high-quality PDF files.
- **🧹 Data Management**: Full control over your data with secure "Clear All Data" functionality.
- **🌓 Modern UI/UX**: Built with a sleek, responsive design using Tailwind CSS for a premium feel.

---

## 📸 Screenshots

<p align="center">
  <img src="assets/1.jpg" width="30%" alt="Dashboard" />
  <img src="assets/2.jpg" width="30%" alt="Onboarding" />
  <img src="assets/carousel_image.jpg" width="30%" alt="Welcome Screen" />
</p>

---

## 🛠️ Technology Stack

- **Framework**: [React Native](https://reactnative.dev/) with [Expo](https://expo.dev/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Navigation**: [Expo Router](https://docs.expo.dev/router/introduction/) (File-based routing)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) via `twrnc`
- **Database**: [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) (via `expo-sqlite`) for robust local storage
- **State Management**: React Context API
- **Authentication**: `expo-local-authentication`
- **PDF Generation**: `expo-print` & `expo-sharing`

---

## 🚀 Getting Started

Ensure you have [Node.js](https://nodejs.org/) installed on your machine.

### 1. Clone the Repository

```bash
git clone https://github.com/farhanshahriyar/CashBook-App.git
cd CashBook-App
```

### 2. Install Dependencies

```bash
npm ci
```

`npm ci` installs the exact versions from `package-lock.json`. Avoid `npm install <package>` for Expo or React Native libraries; use `npx expo install <package>` so the version matches the Expo SDK.

### 3. Get the right Expo Go (important)

This project uses **Expo SDK 54**. Expo Go only opens projects built for the same SDK, and the Play Store / App Store version of Expo Go is usually a newer SDK. If the app does nothing or says *"Project is incompatible with this version of Expo Go"*, this is why.

- **Android:** uninstall Expo Go, then install the SDK 54 build from <https://expo.dev/go> (choose SDK 54 → Android), or directly: [Expo-Go-54.0.8.apk](https://github.com/expo/expo-go-releases/releases/download/Expo-Go-54.0.8/Expo-Go-54.0.8.apk).
- **iPhone:** follow the SDK 54 instructions on <https://expo.dev/go>.

### 4. Start the Development Server

```bash
npx expo start
```

Scan the QR code with Expo Go. Your phone and computer must be on the same Wi-Fi; if they can't reach each other, use `npx expo start --tunnel`.

### Without Expo Go

Plug in an Android phone with USB debugging on (or start an emulator) and run:

```bash
npx expo run:android
```

This builds and installs a real app. It needs Android Studio / the Android SDK, and the first build takes a few minutes.

### Checks

```bash
npm run typecheck   # TypeScript
npm test            # unit tests
npx expo-doctor     # Expo dependency health
```

---

## 📁 Project Structure

```text
├── app/               # Expo Router pages & layouts
│   ├── (tabs)/        # Main application tab screens
│   ├── onboarding/    # New user flow components
│   └── index.tsx      # Entry splash screen
├── assets/            # Static images and custom fonts
├── contexts/          # React Contexts for global state (Finance, User, AppLock, Font)
├── lib/               # Shared utilities, database queries, and constants
│   ├── db/            # SQLite schema and query logic
│   └── tw.ts          # Tailwind CSS configurations
└── components/        # Reusable UI components
```

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

<p align="center">
  Built by <a href="https://github.com/farhanshahriyar"> Farhan Shahriyar </a>
</p>
