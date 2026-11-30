<p align="center">
  <img src=".github/cover.jpg" alt="Sow2Track: sow breeding and care tracker" width="100%">
</p>

# Sow2Track

A sow breeding and care tracker for pig farm owners and their caretakers.

**Live website:** [https://sow2track.onrender.com](https://sow2track.onrender.com)

<p>
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Flutter-02569B?style=for-the-badge&logo=flutter&logoColor=white" alt="Flutter">
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express.js-444444?style=for-the-badge&logo=express&logoColor=white" alt="Express.js">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=111111" alt="Firebase">
</p>

## About

Sow2Track helps small pig farms keep track of each sow from breeding to weaning. The farm owner uses the website to manage the farm, and both the owner and the caretakers use the Android app for daily work. The system shows what needs attention each day, so important dates and checks are not missed.

Sow2Track is our **Capstone Project** for the Bachelor of Science in Information Technology program at Manuel S. Enverga University Foundation.

## Features

- **Dashboard:** shows the tasks and sows that need attention today, with late items listed first.
- **Breeding and farrowing:** record a breeding, confirm the pregnancy, and follow the sow through farrowing and weaning. The app counts the days to the expected farrowing date.
- **Sows and boars:** register and manage the herd, grouped by pen.
- **Calendar:** see what is due on each date.
- **Tasks:** give work to caretakers and track when it is done.
- **Health assessment:** check the condition of each sow, record the action taken, and plan the next check.
- **Vaccination and care:** plan vaccines and medicine for each stage.
- **Caretakers:** invite caretakers and manage the farm team.
- **Sow analytics:** see how each sow performs over time.
- **Notifications:** get reminders on the phone and in the browser.
- **Multiple farms and two languages:** switch between farms, and use the app in English or Filipino.
- **Demo farm:** try the website on a practice farm without making an account. Nothing in the demo is saved.

## Tech Stack

| Part | Tools |
|---|---|
| Website (farm owner) | React, TypeScript, Vite, Tailwind CSS |
| Android app (owner and caretaker) | Flutter, Dart |
| Backend API | Node.js, Express.js |
| Database | PostgreSQL (Neon) |
| Login and notifications | Firebase Authentication, Firebase Cloud Messaging |

## Getting Started

### Requirements

- Node.js 20 or newer
- Flutter SDK (for the Android app)
- A Firebase project with Authentication and Cloud Messaging turned on
- A PostgreSQL database, such as a free Neon project

### 1. Backend

```bash
cd backend
npm install
```

1. Download a service account key from Firebase (**Project settings > Service accounts**) and save it as `backend/serviceAccountKey.json`.
2. Create a `backend/.env` file with your database link:
   ```
   DATABASE_URL=postgres://user:password@host/dbname
   ```
3. Create the tables by running `scripts/neon-schema.sql`, then the files in `scripts/migrations` in date order.
4. Start the server. It runs on port 5000.
   ```bash
   npm run dev
   ```

### 2. Website

```bash
cd web
npm install
cp .env.example .env
npm run dev
```

Fill in the Firebase values in `web/.env` before you start. `VITE_API_BASE_URL` should point to the backend (`http://localhost:5000` by default).

### 3. Android app

```bash
cd mobile
flutter pub get
flutter run
```

The Android emulator connects to the backend at `http://10.0.2.2:5000`. On a real phone, give the address of your computer instead:

```bash
flutter run --dart-define=API_BASE_URL=http://<your-computer-ip>:5000
```

## Project Structure

| Folder | Contents |
|---|---|
| `backend/` | Express API: routes, controllers, notification jobs, and database scripts |
| `web/` | Website for the farm owner |
| `mobile/` | Flutter app for the owner and caretakers |
| `docs/` | Images and test cases |

> Keep `serviceAccountKey.json` and every `.env` file out of Git. They contain private keys.
