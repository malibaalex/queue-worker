# queue-worker

A minimal Express 5 + TypeScript + BullMQ + Redis project demonstrating background job processing.

The goal is to understand the job lifecycle: enqueueing, processing, retries, failures, and dead-letter handling.

**What you get:** an Express job producer · a BullMQ worker · local Redis · automatic retries with backoff · failed-job inspection · a Vitest + Supertest test suite.

**Learning objective:** Submit five jobs, make one consistently fail, observe three retries, and identify the state of the job at every step.

## Contents

[Requirements](#requirements) ·
[Quick start](#quick-start) ·
[Environment](#environment) ·
[Docker](#docker) ·
[API](#api) ·
[Job lifecycle](#job-lifecycle) ·
[Project structure](#project-structure) ·
[Tests](#tests) ·
[Scripts](#scripts) ·
[Not included](#not-included)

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

Start Redis and the application:

```bash
docker compose up --build
```

The application listens on port `3000` by default.

Check that the application and Redis are running:

```bash
curl http://localhost:3000/health

curl http://localhost:3000/health/redis
```

Submit the five demonstration jobs:

```bash
curl -X POST http://localhost:3000/jobs/demo
```

Watch the application logs:

```bash
docker compose logs -f app
```

You should observe four successful jobs and one poison message that eventually exhausts its attempts.

## Environment

Environment variables are loaded from `.env`.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Application environment |
| `PORT` | `3000` | Express HTTP port |
| `REDIS_HOST` | `localhost` | Redis hostname |
| `REDIS_PORT` | `6379` | Redis port |

Inside Docker Compose, the application connects to Redis using the service hostname `redis`, not `localhost`.

Example `.env`:

```bash
NODE_ENV=development
PORT=3000
REDIS_HOST=localhost
REDIS_PORT=6379
```

## Docker

Docker Compose runs two services:

1. `app`: Express producer and BullMQ worker.
2. `redis`: Redis instance used by BullMQ.

```yaml
services:
  app:
    build: .
    container_name: queue-worker-app
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: development
      PORT: 3000
      REDIS_HOST: redis
      REDIS_PORT: 6379
    depends_on:
      redis:
        condition: service_healthy

  redis:
    image: redis:7-alpine
    container_name: queue-worker-redis
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes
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
| `app` | 3000 | HTTP producer and background worker |
| `redis` | 6379 | Queue storage and coordination |

Useful commands:

```bash
# Start both services
docker compose up -d --build

# Follow application logs
docker compose logs -f app

# Inspect Redis logs
docker compose logs -f redis

# Open a Redis CLI session
docker compose exec redis redis-cli

# Stop services (preserve Redis data)
docker compose down

# Stop services and delete Redis data
docker compose down -v
```

## API

The HTTP API is deliberately small. Its responsibility is to accept requests and enqueue jobs.

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Check application availability |
| GET | `/health/redis` | Check Redis connectivity |
| POST | `/jobs/demo` | Submit five demonstration jobs |

### Health checks

Check Express:

```bash
curl http://localhost:3000/health
```

Check Redis connectivity:

```bash
curl http://localhost:3000/health/redis
```

The Redis endpoint should report an unsuccessful health result if Redis cannot be reached.

### Submit demonstration jobs

```bash
curl -X POST http://localhost:3000/jobs/demo
```

The producer adds five jobs to the same queue:

| Job | Type | Expected result |
|---|---|---|
| Job 1 | Normal | Completed |
| Job 2 | Normal | Completed |
| Job 3 | Poison message | Failed after retries |
| Job 4 | Normal | Completed |
| Job 5 | Normal | Completed |

The endpoint returns the created job IDs.

The worker processes the jobs asynchronously. A successful HTTP response only confirms that the jobs were accepted for enqueueing, not that processing has finished.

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
       Success      Error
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

We retain failed jobs instead of automatically deleting them so they can be inspected.

A separate BullMQ DLQ would require another queue. That is deliberately outside this exercise.

## Project structure

```text
queue-worker/
├── README.md
├── Dockerfile
├── docker-compose.yml
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── vitest.config.ts
├── .env
├── .env.example
├── .gitignore
│
├── src/
│   ├── server.ts
│   ├── app/
│   │   ├── app.ts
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
│       └── job-types.ts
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
| `health-routes.ts` | Application and Redis health endpoints |
| `job-routes.ts` | Job submission endpoint |
| `config/redis.ts` | Redis connection configuration |
| `queue/job-queue.ts` | BullMQ Queue instance and job creation |
| `queue/job-worker.ts` | BullMQ Worker instance |
| `jobs/job-processor.ts` | Processes jobs and handles poison messages |
| `jobs/job-types.ts` | Shared job payload types |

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

We should not mock BullMQ in the lifecycle test. The purpose is to verify real queue behavior, including retries and failed-job retention.

### Run tests

Start Redis:

```bash
docker compose up -d redis
```

Run the tests:

```bash
pnpm test
```

Run tests in watch mode:

```bash
pnpm test:watch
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
| `health.test.ts` | Application health and Redis connectivity |
| `jobs.test.ts` | Job submission endpoint and response |
| `job-lifecycle.test.ts` | Successful processing, retries, final failure and failed-job inspection |

### Testing boundaries

**Endpoint tests**

Use Supertest to send real HTTP requests to the Express application.

Test:
- Health endpoint responses.
- Redis health endpoint responses.
- Job submission.
- Invalid requests, if request validation is implemented.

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

### Important testing detail

A successful producer response does not prove that a job was processed.

The HTTP endpoint and the queue lifecycle must be tested independently.

## Scripts

The project should expose these basic commands:

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the application in development mode |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Run the compiled application |
| `pnpm test` | Run the test suite |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm typecheck` | Check TypeScript types |
| `pnpm lint` | Run ESLint |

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

- [ ] Start the application and Redis using Docker Compose.
- [ ] Check application health.
- [ ] Check Redis connectivity.
- [ ] Submit five jobs through Express.
- [ ] Observe four successful jobs.
- [ ] Observe the poison message fail on its first attempt.
- [ ] Observe three retries (four total attempts).
- [ ] Identify `delayed` between retry attempts.
- [ ] Confirm the poison message reaches `failed`.
- [ ] Inspect the retained failed job as the logical DLQ.
- [ ] Explain the difference between `waiting`, `active`, `delayed`, `completed`, and `failed`.

**The objective is not simply to make a queue work. It is to understand what happens to a job from the moment it is produced until it is successfully processed or permanently fails.**