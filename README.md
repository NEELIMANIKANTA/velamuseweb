# Vela Muse — web app (React)

The full Vela Muse app for the browser, with the same features as the iPhone/Android app for every role:
clients, stylists, students, salon managers and admins. Responsive from phones to wide desktops, light and dark.

Built with React 18, TypeScript, Vite, React Router, TanStack Query, lucide icons and recharts.
It uses the existing VELA server (`/api/v1`) — no separate backend.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then edit VITE_API_PROXY if your server isn't on 127.0.0.1:8088
npm run dev                  # http://localhost:5173
```

## Build for production

```bash
npm run build                # output in dist/
```

Serve `dist/` from any static host (or the VELA server). Two options for reaching the API:

- **Same domain as the server** (simplest): serve the app so `/api/v1` reaches the server; leave `VITE_API_BASE` empty.
- **Different domain**: set `VITE_API_BASE=https://api.example.com` before building (the server allows cross-origin requests).

Single-page app: configure the host to send unknown paths to `index.html` (e.g. `/app/bookings`).

| Setting | Purpose |
|---|---|
| `VITE_API_PROXY` | Dev only: where `/api` is proxied |
| `VITE_API_BASE` | Production API address when not on the same domain |
| `VITE_SITE_URL` | Where the Privacy / Terms / Support pages live (defaults to the API address) |
| `VITE_GOOGLE_CLIENT_ID` | Google sign-in (Web OAuth client ID; add the site's address to its authorized origins) |

## Where things are

- `src/lib` — API client, sign-in, theme, formats, types
- `src/components/ui.tsx` — shared UI pieces; `src/styles/app.css` — design tokens and styles
- `src/shell` — navigation per role, layout, routing
- `src/pages` — sign-in, guest browsing, profile, notifications
- `src/features/{client,consultation,staff,manager,admin}` — each role's screens (see `FEATURES.md`)
