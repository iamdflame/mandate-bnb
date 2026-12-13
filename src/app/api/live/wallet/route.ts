/**
 * The live spine for one wallet: the turns of the agents on its leash, as
 * they land, as server-sent events. The app (/app) listens to it so a turn
 * plays on your desk within seconds, not at the next minute's read.
 *
 *   GET /api/live/wallet?w=0x…
 *
 *   event: hello   the cursor to resume from
 *   event: run     a turn that just landed (lib/live/wallets WalletRunEvent)
 *   (comments)     a heartbeat every 15 s, so a proxy does not drop an idle stream
 *
 * Each event's id is the leash_runs row it came from; EventSource sends the
 * last one back as Last-Event-ID when it reconnects, and the stream resumes
 * from exactly there. A wallet is public on the chain and so is what an agent
 * does with it: no signature is needed to watch, as no signature is needed to
 * look it up on BscScan. The stream ends a little inside the function's time
 * limit, which EventSource treats as a normal close and reconnects from.
 */

import { watchWallet } from "@/lib/live/wallets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Inside the 60 s every API route here is held to (vercel.json): EventSource reconnects and resumes. */
const STREAM_MS = Number(process.env.LIVE_STREAM_MS ?? 55_000);
const HEARTBEAT_MS = 15_000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const w = url.searchParams.get("w") ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(w)) {
    return new Response(JSON.stringify({ ok: false, error: "w must be a 0x wallet address." }), { status: 400, headers: { "content-type": "application/json" } });
  }
  const raw = request.headers.get("last-event-id") ?? url.searchParams.get("after");
  const after = raw && /^\d{1,18}$/.test(raw) ? Number(raw) : null;
  const enc = new TextEncoder();

  let close: () => void = () => undefined;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const write = (s: string) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          open = false;
        }
      };
      const send = (event: string, data: unknown, id?: number | null) => write(`${id !== undefined && id !== null ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      write("retry: 3000\n\n");
      const watch = await watchWallet(w, after, (e) => send("run", e, e.id));
      if (!watch.ready) send("unavailable", { reason: "Your agents' record could not be read just now. The stream tries again when it reconnects; your desk still reads it every minute." });
      for (const e of watch.missed) send("run", e, e.id);
      const lastMissed = watch.missed.length ? watch.missed[watch.missed.length - 1]!.id : null;
      // The cursor never steps back behind a turn this stream just sent.
      const cursor = Math.max(watch.cursor ?? 0, lastMissed ?? 0, after ?? 0) || null;
      send("hello", { at: new Date().toISOString(), wallet: w.toLowerCase() }, cursor);

      const beat = setInterval(() => write(`: ${Date.now()}\n\n`), HEARTBEAT_MS);
      const end = setTimeout(() => close(), STREAM_MS);
      close = () => {
        if (!open) return;
        open = false;
        clearInterval(beat);
        clearTimeout(end);
        watch.stop();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", () => close());
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
