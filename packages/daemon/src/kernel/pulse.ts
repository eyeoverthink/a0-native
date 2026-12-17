// kernel/pulse.ts — the nervous system.
// extraction of the app's unified SSE bus, judged honestly: the factory
// already records every state change in the append-only ledger through one
// chokepoint — factory.event(). the pulse hooks exactly there: what the
// ledger witnesses, the pulse pushes. the ledger is the truth; the pulse is
// only the feeling of it arriving live. a client that misses a beat loses
// nothing — the ledger can always be re-read.
//
// doctrine:
// - observability, never authority: the stream carries envelopes, not power
// - bounded: the floor's life is precious, its observers finite
// - dead clients are reaped silently — a disconnected observer is weather,
//   not an error
type Envelope = {
  kind: string;
  task_id: string | null;
  mission_id: string | null;
  actor: string;
  at: string;
  detail?: unknown;
};

const MAX_CLIENTS = 32;
const clients = new Set<{ send: (chunk: string) => boolean }>();

// factory.event() calls this once per ledger write. broadcast failure can
// never break the ledger — the write already happened, and a client that
// misses a beat loses nothing: the ledger can always be re-read.
export function pulseEmit(env: Envelope): void {
  if (!clients.size) return;
  const chunk = `data: ${JSON.stringify(env)}\n\n`;
  for (const client of [...clients]) {
    try {
      if (!client.send(chunk)) clients.delete(client);
    } catch {
      clients.delete(client);
    }
  }
}

// returns false when the bound is reached — the refusal is honest
export function addPulseClient(send: (chunk: string) => boolean): boolean {
  if (clients.size >= MAX_CLIENTS) return false;
  const client = { send };
  clients.add(client);
  return true;
}

export function dropPulseClient(send: (chunk: string) => boolean): void {
  for (const client of [...clients]) {
    if (client.send === send) clients.delete(client);
  }
}

export function pulseClientCount(): number {
  return clients.size;
}

export function resetPulse(): void {
  clients.clear();
}
