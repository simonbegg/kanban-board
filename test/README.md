# Tests

Vitest + React Testing Library, jsdom environment. Config: `vitest.config.ts`; global setup (jest-dom matchers, cleanup, `next/navigation` mock): `test/setup.ts`.

```bash
pnpm test              # run all tests
pnpm test:ui           # Vitest browser UI
pnpm test:coverage     # v8 coverage report
```

CI (`.github/workflows/test.yml`) runs the tests and coverage on every push and pull request to `main`.

## Where tests live

Tests sit next to the code they cover:

| File | Covers |
|---|---|
| `components/kanban-card.test.tsx` | Card rendering and interactions |
| `components/add-task-dialog.test.tsx` | Task form, validation, character limits |
| `components/board-selector.test.tsx` | Board loading, selection, creation |
| `contexts/auth-context.test.tsx` | Neon Auth context: bootstrap, sign in/up/out |
| `lib/api/boards.test.ts` | Board helpers |
| `lib/export.test.ts` | CSV cell quoting and formula neutralising |
| `app/api/export/route.test.ts` | Export route: auth, rate limit, user scoping, CSV/JSON output |
| `lib/paddle-webhook.test.ts` | Webhook signature check, status → plan, event ordering |
| `lib/utils.test.ts` | `cn()` |
| `test/integration/kanban-board-flow.test.tsx` | Placeholder for an end-to-end board flow |

Known failures: 7 in `board-selector.test.tsx` and 2 in `add-task-dialog.test.tsx` predate the move to Neon.

## Mocking

Mock at the module boundary, not the network:

- **Data layer:** mock `@/lib/api/boards` (or other `lib/api/*` helpers) in component tests, as `board-selector.test.tsx` does. For code that calls the Data API directly, mock `@/lib/db`'s `createClient()` to return an object with the `.from()/.rpc()` chain you need.
- **Auth:** mock `@/lib/auth/client` (`authClient`, `clearAccessToken`, `toAppUser`), as `auth-context.test.tsx` does. Stub `fetch` for `/api/account/bootstrap`.
- **Server routes:** mock `@/lib/db-server` (`sql`) and `@/lib/auth/server` (`getSessionUser` / `getAdminUser`).
- **Drag and drop:** mock `@dnd-kit/sortable` and `@dnd-kit/utilities`, as `kanban-card.test.tsx` does.

Define `vi.mock()` calls before importing the module under test (or use `vi.hoisted` for shared mock objects).

## Conventions

- Query by role, label or text (`getByRole('button', { name: /save/i })`); use test ids only when nothing else fits.
- Use `@testing-library/user-event` for interactions and `waitFor` / `findBy*` for anything async.
- Test what the user sees, not component internals.
