import Redis from "ioredis";

let publisher: Redis | null = null;

function getPublisher(): Redis {
  if (!publisher) {
    publisher = new Redis(process.env.REDIS_URL || "redis://localhost:6379");
    publisher.on("error", (err) => console.error("[redis-publisher]", err));
  }
  return publisher;
}

export async function publishEvent(event: string, payload: Record<string, unknown>) {
  try {
    await getPublisher().publish("eduboard:events", JSON.stringify({ event, payload, ts: Date.now() }));
  } catch (err) {
    console.error(`[publisher] failed to publish ${event}`, err);
  }
}
