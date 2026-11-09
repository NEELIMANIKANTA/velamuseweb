# Vela Muse web: how features are built

React 18 + TypeScript + Vite, React Router 6, TanStack Query 5, lucide-react icons, recharts for charts.
The web app has **the same features as the Flutter app** (`D:\us Projects\vela`) and talks to the same
Spring Boot server (`D:\us Projects\vela backend\velamuse`), base path `/api/v1`.

## Folder ownership

Each feature folder owns its screens. **Only edit your own folder.** Shared code is read-only for features:
`src/lib/*`, `src/components/ui.tsx`, `src/shell/*`, `src/pages/*`, `src/styles/app.css`.
If you need a helper or extra CSS, put it in your folder (e.g. `src/features/client/client.css`, imported by your component).

| Folder | Exports (from `index.ts`, must keep these names) | Used for |
|---|---|---|
| `features/client` | `ClientHome`, `ClientBookings`, `ClientJourney`, `routes` | Client tabs, booking flow, service detail, journey record |
| `features/consultation` | `ConsultHub`, `routes` | Stylist "Clients" / student "Consult" / manager "Consultations": hub, intake, 10-step flow, record, supervisor review |
| `features/staff` | `StylistToday`, `StaffAcademy`, `StaffCalendar`, `StaffBookings`, `StaffServices`, `StaffLeave`, `StudentLessons`, `StudentPractice`, `routes` | Stylist + student screens and staff screens shared with manager/admin |
| `features/manager` | `ManagerHome`, `Roster`, `Team`, `Approvals`, `SalonSettings`, `Analytics`, `ClientView`, `routes` | Manager screens; `Team`, `Analytics`, `Approvals`, `SalonSettings`, `ClientView` are also used by admin |
| `features/admin` | `AdminHome`, `Salons`, `AiSettings`, `AuditLog`, `Tools`, `routes` | Admin-only screens |

Navigation per role is in `src/shell/nav.tsx` (paths under `/app/`). Extra pages go in your `routes` array:
`export const routes: FeatureRoute[] = [{ path: 'book', Component: BookVisit }]` → `/app/book`.

### Agreed cross-feature paths (use these exact links)
- `/app/book?serviceId=&salonId=&date=yyyy-mm-dd&reschedule=<bookingId>` (client) — book / reschedule a visit
- `/app/services/:id` (client) — service detail with reviews
- `/app/journey/:id` (client) — one consultation record (client view, signed record)
- `/app/consult/new` (consultation) — start a consultation (client intake)
- `/app/consult/:id` (consultation) — consultation record (staff view); `/app/consult/:id/edit` the step flow
- `/app/consult/:id/review` (consultation) — supervisor reviews a student's consultation
- `/app/team/:userId` (manager) — one person (edit, verify license, mentor)
- `/app/salons/:id` (admin) — edit a salon
- Tabs: see `src/shell/nav.tsx` (e.g. `/app/bookings`, `/app/calendar`, `/app/academy`, `/app/leave`, `/app/approvals`, `/app/hours`).

## Building blocks (import from `@/...`)
- `api.get/post/put/patch/del/upload` from `@/lib/api` — returns `data` from `{ success, message, data }`, throws `ApiError` with the server's message. `errorText(e)` for display. `serverUrl(path)` for image/video URLs.
- `useAuth()` from `@/lib/auth` — `user` (`User` type), `refresh()`, `setUser()`. `hasRole(user, 'ROLE_MANAGER')`.
- Types in `@/lib/types` (`Service`, `Booking`, `Salon`, `Review`, `WaitlistSpot`, `User`, ...). Add local types in your folder for other shapes.
- Format helpers in `@/lib/format`: `usd`, `time12`, `shortDate`, `longDate`, `dateTime`, `ago`, `minutesLabel`, `parseYmd`, `ymd`, `addDays`, `today`, `zoneLabel`, `initials`, `ROLE_LABEL`.
- UI in `@/components/ui`: `PageHeader`, `Section`, `Card` (clickable with `onClick`), `Stat`, `Pill` + `toneFor(status)`, `Avatar`, `Thumb` (service photo), `DateBlock`, `Spinner`, `Empty`, `ErrorState`, `Load` (renders a query's loading/error/data), `Banner`, `Field`, `Switch`, `Chips`, `Segmented`, `Modal`, `Confirm`, `useToast()`.
- CSS classes (see `src/styles/app.css`): `card`, `hero`, `grid-2/3/4/auto`, `stack`, `row`, `row-top`, `between`, `wrap`, `grow`, `list` + `list-row`, `btn btn-primary|btn-gold|btn-ghost|btn-text|btn-danger|btn-danger-text|btn-sm|btn-block`, `chip`, `chips`, `scroll-x` + `day` (day picker), `input`, `select`, `textarea`, `table-wrap` + `table`, `pill ok|warn|danger|info|neutral|dark`, `banner`, `progress`, `eyebrow`, `muted`, `soft`, `small`, `tiny`, `bold`, `num`.

## Patterns
- Data: `useQuery({ queryKey: ['feature', ...], queryFn: () => api.get<T>('/path') })`; changes with `useMutation`, then `queryClient.invalidateQueries`, and `toast('Saved')` / `toast(errorText(e), true)`.
- Endpoints: read the Flutter service/screen you are porting (it shows the exact path and body) and the backend controller. Don't invent endpoints.
- **Responsive**: must work from 360 px phones to wide desktops. Use the grid classes (they collapse on small screens), `table-wrap` for tables (scrolls sideways inside itself, never the page), modals become bottom sheets on phones automatically. No fixed widths over 340 px.
- **Accessible**: real `<button>`/`<a>`, `aria-label` on icon-only buttons, labels on inputs (`Field` with `htmlFor`), don't rely on color alone.
- US formats: dollars, 12-hour times, "Tue, Nov 10". Booking dates/times are the salon's local time (`bookingDate` + `startTime`); use `startsAt` (UTC instant) to compare with now.
- Both themes: only use CSS variables (`var(--ink)`, `var(--card)`, ...) — never hard-coded light colors.
- Plain, friendly wording like the mobile app. No placeholder or fake data; show real server data and empty states.

## Check your work
- `npx tsc -b` must pass with no errors (strict, no unused variables).
- A test server with sample data runs at `http://127.0.0.1:18090` (H2 test database). You can `curl` it to see real response shapes.
