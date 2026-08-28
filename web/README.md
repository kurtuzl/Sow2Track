# Sow2Track — Web

Owner-facing web client for Sow2Track. Built with Vite + React + TypeScript and
Tailwind CSS v3.

## Slice 1 scope

- **User Login** — email/password via Firebase Authentication, plus Sign Up and
  Forgot Password (`sendPasswordResetEmail`).
- **Sow Registration / Sow Management** — register a sow and view the herd list.

Gestation Tracking and Expected Farrowing Date are **not** part of this slice.

## Setup

```bash
npm install
cp .env.example .env   # then fill in the Firebase Web app config
npm run dev
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_*` | Firebase Web app config (Project settings → Your apps → Web). |
| `VITE_API_BASE_URL` | Sow2Track backend base URL. Defaults to `http://localhost:5000`. |
| `VITE_USE_MOCK_SOW_API` | `true` while the backend has no `/api/sows` endpoint. Set `false` once it exists. |

The app shows a setup screen until the Firebase variables are present.

## How auth lines up with the backend

- **Sign up** calls `POST /api/auth/register` (backend creates the user with the
  Admin SDK), then signs in on the client, then calls `POST /api/users/profile`
  with `role: "Owner"`.
- **Login** uses the Firebase client SDK directly; the ID token is attached as
  `Authorization: Bearer <token>` on API calls, matching the backend's
  `verifyToken` middleware.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Type-check and build for production. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Type-check only. |
