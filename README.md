# Queue Worker

A minimal Express 5 + TypeScript + BullMQ + Redis project demonstrating background job processing.

The goal is to understand the job lifecycle: enqueueing, processing, retries, failures, and dead-letter handling.

**What you get:** an Express job producer · a BullMQ worker · local Redis · automatic retries with backoff · failed-job inspection · a Vitest + Supertest test suite.

**Learning objective:** Submit five jobs, make one consistently fail, observe three retries, and identify the state of the job at every step.

## Contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Environment](#environment)
- [Docker](#docker)
- [API](#api)
- [Job lifecycle](#job-lifecycle)
- [Project structure](#project-structure)
- [Tests](#tests)
- [Scripts](#scripts)
- [Not included](#not-included)

## Requirements

- Node.js 24 or newer
- pnpm
- Docker and Docker Compose

## Quick start

Install dependencies:

```bash
pnpm install
```

Configure the environment:

```bash
cp .env.example .env
```

Start Redis:

```bash
docker compose up -d
```

Start the application locally:

```bash
pnpm dev
```

The Express application listens on port `3000` by default. The worker runs alongside the application and processes jobs from Redis.

Check Redis connectivity:

```bash
curl http://localhost:3000/health
```

Submit a job:

```bash
curl -X POST http://localhost:3000/jobs \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello from the queue","shouldFail":false}'
```

Use the returned job ID to inspect its state:

```bash
curl http://localhost:3000/jobs/YOUR_JOB_ID
```

## Environment

Environment variables are loaded from `.env`.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Application environment |
| `PORT` | `3000` | Express HTTP port |
| `REDIS_HOST` | `localhost` | Redis hostname |
| `REDIS_PORT` | `6379` | Redis port |

Example `.env`:

```bash
NODE_ENV=development
PORT=3000
REDIS_HOST=localhost
REDIS_PORT=6379
```

The application runs outside Docker, so it connects to Redis through `localhost`.

## Docker

Docker Compose runs **Redis only**. Express and the BullMQ worker run locally using Node.js.

```yaml
services:
  redis:
    image: redis:7-alpine
    container_name: queue_worker_redis
    command: redis-server --appendonly yes
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5

volumes:
  redis_data:
```

| Service | Port | Responsibility |
|---|---:|---|
| `redis` | 6379 | Queue storage and coordination |
| Express + Worker | 3000 | HTTP producer and background processing, running locally |

Useful commands:

```bash
# Start Redis
docker compose up -d

# Inspect Redis logs
docker compose logs -f redis

# Open a Redis CLI session
docker compose exec redis redis-cli

# Stop Redis (preserve data)
docker compose down

# Stop Redis and delete persisted data
docker compose down -v
```

## API

The HTTP API is deliberately small. Its responsibility is to accept requests, enqueue jobs, and expose their current state.

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Check Redis connectivity |
| POST | `/jobs` | Submit a job |
| GET | `/jobs/:id` | Inspect a job |

### Health check

```bash
curl http://localhost:3000/health
```

Successful response (`200`):

```json
{
  "status": "ok",
  "redis": "connected"
}
```

If Redis cannot be reached, the endpoint returns `503 Service Unavailable`.

### Submit a job

```bash
curl -X POST http://localhost:3000/jobs \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Send welcome email",
    "shouldFail": false
  }'
```

Successful response (`202 Accepted`):

```json
{
  "id": "1",
  "state": "waiting",
  "message": "Job accepted"
}
```

The `message` field must be a non-empty string. The `shouldFail` field must be a boolean.

The `shouldFail` property is a demonstration switch used to simulate a poison message. It does not send an actual email.

Invalid requests return `400 Bad Request`.

### Inspect a job

Use the ID returned by the submission endpoint:

```bash
curl http://localhost:3000/jobs/1
```

Example response:

```json
{
  "id": "1",
  "state": "waiting",
  "attemptsMade": 0,
  "data": {
    "message": "Send welcome email",
    "shouldFail": false
  },
  "result": null,
  "failedReason": null
}
```

The state and result depend on the job's progress. A job might already be active or completed by the time it is inspected.

If the job does not exist, the endpoint returns `404 Not Found`.

### Submit a poison job

```bash
curl -X POST http://localhost:3000/jobs \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Poison job",
    "shouldFail": true
  }'
```

The processor deliberately throws an error for this job. BullMQ handles the retries automatically.

## Job lifecycle

The central concept of this project is the lifecycle of a background job.

```text
             Producer
                 |
                 v
              WAITING
                 |
                 v
               ACTIVE
                 |
           +-----+-----+
           |           |
        Success       Error
           |           |
           v           v
       COMPLETED     DELAYED
                       |
                       v
                     ACTIVE
                       |
                  Retry limit
                    reached
                       |
                       v
                     FAILED
                       |
                       v
                  Logical DLQ
```

### Job states

| State | Meaning |
|---|---|
| `waiting` | Job is waiting to be processed |
| `active` | A worker is currently processing the job |
| `delayed` | Job failed and is waiting for another attempt |
| `completed` | Processing finished successfully |
| `failed` | Processing failed and no more attempts remain |

BullMQ manages these states and their transitions.

### Retry configuration

The poison message always throws an error during processing.

We configure four total attempts:

```ts
{
  attempts: 4,
  backoff: {
    type: "fixed",
    delay: 1000,
  },
  removeOnFail: false,
}
```

**Important:** Four attempts means one initial attempt plus three retries.

The expected lifecycle is:

```text
waiting
   |
   v
active (attempt 1)
   |
   v
delayed
   |
   v
active (attempt 2)
   |
   v
delayed
   |
   v
active (attempt 3)
   |
   v
delayed
   |
   v
active (attempt 4)
   |
   v
failed
```

The other four jobs should reach `completed`.

### Dead-letter handling (DLQ)

This exercise uses BullMQ's retained failed jobs as a **logical dead-letter queue**.

When a job exhausts its configured attempts, it enters BullMQ's `failed` state.

We retain failed jobs using `removeOnFail: false` so they can be inspected.

A separate BullMQ DLQ would require another queue. That is deliberately outside this exercise.

## Project structure

```text
queue-worker/
├── README.md
├── docker-compose.yml
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── tsconfig.build.json
├── vitest.config.ts
├── .env
├── .env.example
├── .env.test
├── .env.test.example
├── .gitignore
│
├── src/
│   ├── server.ts
│   ├── app/
│   │   ├── app.ts
│   │   ├── error-handler.ts
│   │   └── routes/
│   │       ├── health-routes.ts
│   │       └── job-routes.ts
│   ├── config/
│   │   └── redis.ts
│   ├── queue/
│   │   ├── job-queue.ts
│   │   └── job-worker.ts
│   └── jobs/
│       ├── job-processor.ts
│       └── job-type.ts
│
└── tests/
    ├── app.test.ts
    ├── health.test.ts
    ├── jobs.test.ts
    └── queue/
        └── job-lifecycle.test.ts
```

### Responsibilities

| File | Responsibility |
|---|---|
| `server.ts` | Starts the HTTP server and worker |
| `app/app.ts` | Configures and exports the Express application |
| `app/error-handler.ts` | Handles application errors |
| `health-routes.ts` | Redis health endpoint |
| `job-routes.ts` | Job submission and inspection endpoints |
| `config/redis.ts` | Redis connection configuration |
| `queue/job-queue.ts` | BullMQ Queue instance and job creation |
| `queue/job-worker.ts` | BullMQ Worker instance |
| `jobs/job-processor.ts` | Processes jobs and handles poison messages |
| `jobs/job-type.ts` | Shared job payload and result types |

### Architecture boundaries

- Express is responsible for receiving requests and producing jobs.
- BullMQ manages the queue and job lifecycle.
- Redis stores queue data and coordinates producers and workers.
- The worker processes jobs independently of HTTP request handling.
- The processor contains the actual job execution logic.
- `createApp()` is exported separately so endpoint tests can run without starting the HTTP server or worker.

Keep the architecture small. There is no need for generic base classes, repositories, or unnecessary service layers.

## Tests

Testing is part of this exercise because we need to verify both the HTTP producer and the actual queue behavior.

We use:

- **Vitest** for the test runner and assertions.
- **Supertest** for Express endpoint testing.
- **Real Redis** for BullMQ lifecycle testing.

Endpoint tests mock external dependencies such as Redis and the queue. This allows us to test HTTP behavior without requiring a running Redis instance.

The lifecycle test must use real BullMQ and Redis. We should not mock BullMQ in that test because its purpose is to verify actual processing, retries, and failed-job retention.

### Run tests

Start Redis:

```bash
docker compose up -d
```

Run the test suite:

```bash
pnpm test
```

Run tests in watch mode:

```bash
pnpm test:watch
```

Run only HTTP endpoint tests:

```bash
pnpm exec vitest run tests/health.test.ts tests/jobs.test.ts
```

### Test structure

```text
tests/
├── app.test.ts
├── health.test.ts
├── jobs.test.ts
└── queue/
    └── job-lifecycle.test.ts
```

### What is covered

| Test | What it verifies |
|---|---|
| `app.test.ts` | Express application initialization and basic routing |
| `health.test.ts` | Redis health responses |
| `jobs.test.ts` | Job submission, validation, error handling, and job inspection |
| `job-lifecycle.test.ts` | Successful processing, retries, final failure, and failed-job inspection |

### Testing boundaries

**HTTP endpoint tests**

Use Supertest to send real HTTP requests to the Express application.

Test:

- Redis health endpoint responses.
- Job submission.
- Request validation.
- Job inspection.
- Queue errors and HTTP error responses.

**Queue lifecycle test**

Use a dedicated test queue and real Redis.

Verify:

1. Five jobs are added.
2. Four normal jobs complete.
3. The poison message fails.
4. The poison message receives three retries.
5. The poison message reaches `failed` after four total attempts.
6. The failed job remains available for inspection.

Use a separate test queue name and clean up test jobs afterward. Never let tests accidentally operate on the demonstration queue.

### Testing boundaries explained

A successful producer response does not prove that a job was processed.

The HTTP endpoint and the queue lifecycle must be tested independently:

- HTTP tests verify the API contract.
- Lifecycle tests verify actual BullMQ behavior.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the application in development mode |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Run the compiled application |
| `pnpm test` | Run the test suite |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm typecheck` | Check TypeScript types |
| `pnpm lint` | Run ESLint |
| `pnpm format` | Format project files |
| `pnpm format:check` | Check formatting |

## Not included

This project intentionally focuses on the foundation of background job processing.

It does not include:

- Authentication or user accounts.
- Database or Prisma.
- Actual email delivery.
- Resend or other email providers.
- Multiple queues.
- A separate BullMQ DLQ.
- Worker supervision or orchestration.
- Scheduled jobs.
- A job-management dashboard.
- Production monitoring.
- CI/CD.

The goal is to understand and own the fundamentals before introducing additional infrastructure.

## Definition of done

- [ ] Start Redis using Docker Compose.
- [ ] Start Express and the worker locally.
- [ ] Check Redis health.
- [ ] Submit five jobs through Express.
- [ ] Observe four successful jobs.
- [ ] Observe the poison message fail on its first attempt.
- [ ] Observe three retries (four total attempts).
- [ ] Identify `delayed` between retry attempts.
- [ ] Confirm the poison message reaches `failed`.
- [ ] Inspect the retained failed job as the logical DLQ.
- [ ] Verify the HTTP endpoint tests.
- [ ] Verify the real Redis-backed lifecycle test.
- [ ] Explain the difference between `waiting`, `active`, `delayed`, `completed`, and `failed`.

**The objective is not simply to make a queue work. It is to understand what happens to a job from the moment it is produced until it is successfully processed or permanently fails.**