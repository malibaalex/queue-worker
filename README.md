# express-auth-system

An Express 5 + TypeScript + Prisma (PostgreSQL) template with cookie-based JWT authentication.
Clone it, run it, and copy the `features/user/` folder for every new feature.

**What you get:** sign-up, sign-in, refresh-token rotation, logout and "me" endpoints · Zod validation ·
rate limiting · security headers, CORS allowlist, structured logs and graceful shutdown ·
a Vitest + Supertest test suite that runs against a real database · GitHub Actions CI.

**Contents:**
[Requirements](#requirements) ·
[Quick start](#quick-start) ·
[Environment](#environment) ·
[Docker](#docker) ·
[API](#api) ·
[Security and operations](#security-and-operations) ·
[Project structure](#project-structure) ·
[Tests](#tests) ·
[CI](#ci) ·
[Adding an endpoint](#adding-an-endpoint) ·
[Adding a whole new feature](#adding-a-whole-new-feature-new-table) ·
[Scripts](#scripts) ·
[Not included](#not-included)

## Requirements

- Node.js 24 or newer
- pnpm
- Docker (runs PostgreSQL for you)

## Quick start

```bash
pnpm install
cp .env.example .env              # values are listed in "Environment" below
docker compose up -d postgres     # start the dev database
pnpm prisma:generate              # generate the Prisma client
pnpm prisma:migrate               # create the tables
pnpm dev                          # start the server (auto-reloads)
```

Check that it works (the default port is `4001`):

```bash
curl http://localhost:4001/health

curl -c cookies.txt -X POST http://localhost:4001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","fullName":"Me","password":"Password123!"}'

curl -b cookies.txt http://localhost:4001/api/auth/me
```

## Environment

All variables are read and validated in one place: `src/core/utils/utils-env.ts`.
The app refuses to start if one is missing or invalid. Copy `.env.example` to `.env`.

| Variable                            | Default      | Notes                                                                                           |
| ----------------------------------- | ------------ | ----------------------------------------------------------------------------------------------- |
| `NODE_ENV`                          | development  | `development`, `test` or `production`                                                           |
| `PORT`                              | 4001         | `0` picks a free port (used by tests)                                                           |
| `APP_URL`                           | required     | Public URL of the API                                                                           |
| `TRUST_PROXY`                       | 0            | Reverse-proxy hops in front of the app. Use `1` behind one load balancer, otherwise rate limits see the proxy's IP |
| `CORS_ORIGINS`                      | empty        | Comma-separated browser origins allowed to call the API. Empty means same-origin only           |
| `LOG_LEVEL`                         | auto         | `fatal` … `trace`, `silent`. Default: `debug` in development, `info` otherwise                  |
| `LOG_TO_FILE`                       | false        | Also write rotating files to `./logs`. Keep `false` in containers (logs go to stdout)           |
| `DATABASE_URL`                      | required     | PostgreSQL connection string                                                                    |
| `JWT_ACCESS_SECRET_KEY`             | required     | At least 32 characters                                                                          |
| `JWT_ACCESS_SECRET_KEY_EXPIRES_IN`  | 900          | Seconds (15 minutes)                                                                            |
| `JWT_REFRESH_SECRET_KEY`            | required     | At least 32 characters, **different** from the access secret                                    |
| `JWT_REFRESH_SECRET_KEY_EXPIRES_IN` | 604800       | Seconds (7 days)                                                                                |
| `COOKIE_SECRET`                     | required     | At least 32 characters                                                                          |

Generate secrets with `openssl rand -base64 48`.
In production the app refuses to start while a secret still starts with `change-me`.
`POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` are only used by `docker-compose.yml`.

## Docker

`docker-compose.yml` starts **two** PostgreSQL databases so the tests can never touch your dev data:

```yaml
services:
  postgres: # your dev database
    image: postgres:18-alpine
    container_name: dev_postgres
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data # keeps your data between restarts

  postgres-test: # used only by the tests
    image: postgres:18-alpine
    container_name: test_postgres
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}_test # a different database name
    ports:
      - "5433:5432" # a different port
    tmpfs:
      - /var/lib/postgresql/data # data lives in memory and disappears on stop

volumes:
  pgdata:
```

| Service         | Port   | Database                 | Data kept?       |
| --------------- | ------ | ------------------------ | ---------------- |
| `postgres`      | `5432` | `template_database`      | yes (`pgdata`)   |
| `postgres-test` | `5433` | `template_database_test` | no, starts empty |

```bash
docker compose up -d postgres          # dev
docker compose up -d postgres-test     # tests
docker compose down                    # stop everything (dev data is kept)
docker compose down -v                 # stop and also delete dev data
```

## API

Auth routes live under `/api/auth`. Every response has the same shape, and `requestId`
matches the `x-request-id` response header and the id in the server logs:

```json
{ "status": 200, "message": "success", "timestamp": "2026-01-01T00:00:00.000Z", "requestId": "5c1f…", "data": {} }
```

| Method | Path       | Needs                   | Rate limit | Success | Errors             |
| ------ | ---------- | ----------------------- | ---------- | ------- | ------------------ |
| GET    | `/`        | nothing                 | none       | 200     | 405                |
| GET    | `/health`  | nothing                 | none       | 200     |                    |
| POST   | `/signup`  | nothing                 | 5 / 15 min | 201     | 400, 409, 429      |
| POST   | `/signin`  | nothing                 | 5 / 15 min | 200     | 400, 401, 403, 429 |
| POST   | `/refresh` | refresh cookie          | 20 / 5 min | 200     | 401, 429           |
| POST   | `/signout` | nothing                 | none       | 200     |                    |
| GET    | `/me`      | access cookie or Bearer | none       | 200     | 401                |

(`/signup` to `/me` are mounted under `/api/auth`.) Any body problem returns `400`
(malformed JSON, failed validation) or `413` (body over 100 kb).

How auth works:

- Sign-up and sign-in set two HttpOnly cookies: `access_token` (short-lived) and `refresh_token` (long-lived).
  `/me` also accepts `Authorization: Bearer <access token>`.
- `refresh` swaps the refresh token for a new one each time, so an old token stops working.
  Refresh tokens are stored hashed in the database, one row per session.
- Every protected request re-reads the user from the database, so a suspended user loses access at once.
- Only `ACTIVE` users can sign in. Wrong password and unknown email give the same 401.
- The password hash is never returned: responses go through the user mapper (`user-utils-mapper.ts`).
- Rate limits are counted per IP (plus the email in the body) and kept in memory.
  Over the limit you get `429` and a `Retry-After` header.

## Security and operations

What `src/app/app.ts` and `src/server.ts` set up, in order:

1. `trust proxy` from `TRUST_PROXY`, so rate limits and logs see the real client IP.
2. `helmet()` security headers (and no `x-powered-by`).
3. `pino-http` request logging with a request id (`x-request-id`). Cookies, `Authorization`,
   `Set-Cookie`, passwords and tokens are redacted in logs.
4. CORS allowlist from `CORS_ORIGINS`, with credentials.
5. JSON body parser limited to 100 kb, then the cookie parser.
6. Feature routes, `GET /health`, the 404 handler, and the error handler last.

The error handler logs every unexpected error with the request id and always answers
`500 server error`. The message and stack trace never reach the client.

On `SIGTERM` or `SIGINT` the server stops accepting connections, closes idle ones,
disconnects Prisma and exits. After 10 seconds it exits anyway.

The body limit (100 kb) and the shutdown timeout (10 s) are constants in `app.ts` and `server.ts`.

## Project structure

```
src/
├── server.ts                  # entry point: start the app, graceful shutdown
├── app/
│   ├── app.ts                 # Express app: security, logger, parsers, routes, /health, 404, error handler
│   ├── error-handler.ts       # logs errors and maps them to responses
│   └── routes/
│       ├── index.ts           # collects the routes of every feature
│       └── v1/user-routes.ts  # route definitions of the user feature
├── core/                      # shared code, knows nothing about features
│   ├── base/                  # base classes: controller, middleware, route, validator, rate limiter
│   ├── database/              # Prisma client + base service
│   ├── utils/                 # env, logger, constants, rate-limit presets
│   └── validator/             # shared Zod schemas (id, query)
├── features/
│   └── user/                  # everything about users and auth lives here
│       ├── controllers/       # one controller per endpoint + the feature's base controller
│       ├── middlewares/       # authenticated user, email check
│       ├── services/          # one class per database query (user/, refresh-token/)
│       ├── utils/             # cookie, password, token, mapper, constants
│       └── validators/        # Zod schemas and rules
└── types/
prisma/                        # schema + migrations
tests/                         # see "Tests"
```

A request travels through these layers, in this order:

```
route -> rate limit -> validator -> middlewares -> controller -> service -> database
```

Rules the code follows:

- **A feature is one folder.** Adding an endpoint touches `features/<name>/` plus one line in the routes file.
- `core/` never imports from `features/` or `app/`. Features import from `core/`.
  A feature uses another feature only through its `index.ts` files.
- **Services only talk to the database.** Hashing, tokens, cookies and response shaping happen in controllers.
- Every folder exposes its classes through `index.ts` (`User.FindByEmail.call(...)`, `UserControllers.SignUp`).
- The folder gives the kind, the file name starts with the feature: `controllers/user-signin-controller.ts`,
  `services/user/user-find-by-email.ts`, `middlewares/user-authenticated.ts`.
- `@/` in imports means `src/`.

## Tests

The tests send real HTTP requests to the app (Supertest) and check the real database. Nothing is mocked except the rate limiter.

### Run them

```bash
docker compose up -d postgres-test     # the test database
cp .env.test.example .env.test         # test settings (see below)
pnpm test
```

Run a single file with `pnpm vitest run tests/auth/signin.test.ts`.

### How it is set up

Dependencies (`vitest`, `vite`, `supertest`, `@types/supertest`) are already in `package.json`. Then four pieces:

| File                    | What it does                                                                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `.env.test`             | Settings for tests. Same variables as `.env`, but `DATABASE_URL` points to the test database (port `5433`).                              |
| `vitest.config.ts`      | Loads `.env.test` into the tests, runs test files one after another (they share one database) and registers the two setup files below.   |
| `tests/global-setup.ts` | Runs **once** before everything. Stops with an error unless the database name contains `test`, then applies the migrations.               |
| `tests/setup.ts`        | Runs before **each** test file. Replaces the rate limiter with a pass-through, otherwise tests would hit `429` after a few requests.      |

`.env.test` looks like this:

```bash
NODE_ENV=test
PORT=0
APP_URL=http://localhost:3000
TRUST_PROXY=0
CORS_ORIGINS=
LOG_TO_FILE=false
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/template_database_test?schema=public
COOKIE_SECRET=test-cookie-secret-at-least-32-characters
JWT_ACCESS_SECRET_KEY=test-access-secret-at-least-32-characters
JWT_ACCESS_SECRET_KEY_EXPIRES_IN=900
JWT_REFRESH_SECRET_KEY=test-refresh-secret-at-least-32-characters
JWT_REFRESH_SECRET_KEY_EXPIRES_IN=604800
```

The `.env` file is never read during tests, so the dev database is safe.
Change the username and password in `DATABASE_URL` if yours differ from the Docker defaults.

### What is in `tests/`

```
tests/
├── global-setup.ts        # once: safety check + migrations
├── setup.ts               # each file: disable rate limiting
├── app.test.ts            # welcome route, 404, 405
├── auth/                  # one file per endpoint: signup, signin, refresh, signout, me
├── middlewares/           # authenticated-user, existing-email, rate-limit
└── lib/                   # helpers shared by the tests
```

The helpers in `tests/lib/`:

| File           | Use it to                                                                                |
| -------------- | ---------------------------------------------------------------------------------------- |
| `app.ts`       | Get the Express app to send requests to                                                  |
| `routes.ts`    | Keep every URL in one place (`ROUTES.signIn`, ...)                                       |
| `db.ts`        | `resetDb()` empties the tables, `closeDb()` disconnects, `prisma` reads the data         |
| `factories.ts` | `createUser()` inserts a ready-to-use user                                               |
| `auth.ts`      | `signIn()` gets real tokens, `makeToken()` builds expired or forged ones, cookie helpers |
| `probe.ts`     | Test one middleware alone on a tiny app                                                  |

### What a test looks like

Every endpoint test follows the same four steps: reset the database, create data, call the endpoint, check the response and the database.

```ts
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { app } from "@tests/lib/app.js";
import { closeDb, prisma, resetDb } from "@tests/lib/db.js";
import { createUser } from "@tests/lib/factories.js";
import { ROUTES } from "@tests/lib/routes.js";

describe("POST /api/auth/signin", () => {
  beforeEach(resetDb); // 1. start from empty tables
  afterAll(closeDb);

  it("signs in a user", async () => {
    const { user, password } = await createUser(); // 2. create data

    const res = await request(app) // 3. call the endpoint
      .post(ROUTES.signIn)
      .send({ email: user.email, password });

    expect(res.status).toBe(200); // 4. check the response...
    expect(await prisma.refreshToken.count()).toBe(1); // ...and the database
  });
});
```

### What is covered

- **Endpoints** (`tests/auth`): success, bad input (400), wrong credentials (401/403), duplicate email (409), token rotation and reuse, logout, cookie settings, and that the password never leaks.
- **Middlewares** (`tests/middlewares`): the authenticated-user check against forged, expired, tampered and unsigned tokens and against deleted or suspended users; the existing-email check; and the rate limiter itself (limit, `429`, `Retry-After`, window reset).
- **App** (`tests/app.test.ts`): welcome route, 404 and 405.

### If something fails

| Message                                               | Fix                                                                                                            |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `Refusing to run tests: DATABASE_URL points at "..."` | `.env.test` is missing or has the dev URL. Also check `echo $DATABASE_URL`: a shell variable wins over files.  |
| `ECONNREFUSED` / cannot reach the database            | Start it: `docker compose up -d postgres-test`.                                                                |
| Every auth test returns 404                           | The URLs in `tests/lib/routes.ts` do not match the route paths in `src/app/routes/v1/user-routes.ts`.          |

To migrate the test database by hand: `NODE_ENV=test pnpm prisma:deploy`.

## CI

`.github/workflows/ci.yml` runs on every push and pull request to `develop`, and once a week. Jobs run in parallel:

| Job        | What it does                                                                        |
| ---------- | ----------------------------------------------