import { Redis } from "ioredis";

const redis = new Redis({
  host: process.env.REDIS_HOST ?? "localhost",
  port: Number(process.env.REDIS_PORT),

  // Required for BullMQ Worker connections.
  maxRetriesPerRequest: null,
});

redis.on("connect", () => {
  console.info("Redis connected");
});

redis.on("error", (error) => {
  console.error("Redis connection error:", error);
});

export default redis;
