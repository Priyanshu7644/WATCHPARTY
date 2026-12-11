# WatchParty Frontend

React + Vite frontend for **WatchParty**. See the root [README.md](../README.md) for full backend, extension, and Google OAuth setup instructions.

## Scripts

Run inside `frontend/`:

- `npm install` — Install frontend dependencies
- `npm run dev` — Start the Vite dev server on `http://localhost:5173` (proxies `/api` and `/ws` to `http://127.0.0.1:8000`)
- `npm run build` — Build the production bundle into `dist/`
- `npm run lint` — Run `oxlint`
- `npm run preview` — Preview the production build

## Environment Variables

Copy `.env.example` to `.env` inside `frontend/`:

```env
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```
