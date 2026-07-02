import type { WebEvent } from "@hukukai/contracts";

// SPEC-010 Part B — In-process pub/sub for SSE fan-out
// Each connected SSE client registers a subscriber filtered by tenantId + userId.
// The worker process uses Postgres LISTEN/NOTIFY to bridge events to the API process.

type Subscriber = {
  tenantId: string;
  userId: string;
  emit: (event: WebEvent) => void;
};

class EventHub {
  private subscribers = new Set<Subscriber>();
  private eventId = 0;

  subscribe(sub: Subscriber): () => void {
    this.subscribers.add(sub);
    return () => {
      this.subscribers.delete(sub);
    };
  }

  publish(tenantId: string, userId: string, event: WebEvent): void {
    for (const sub of this.subscribers) {
      if (sub.tenantId === tenantId && sub.userId === userId) {
        sub.emit(event);
      }
    }
  }

  publishTenant(tenantId: string, event: WebEvent): void {
    for (const sub of this.subscribers) {
      if (sub.tenantId === tenantId) {
        sub.emit(event);
      }
    }
  }

  nextEventId(): string {
    return String(++this.eventId);
  }

  get subscriberCount(): number {
    return this.subscribers.size;
  }
}

export const eventHub = new EventHub();
