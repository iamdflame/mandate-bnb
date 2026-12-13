/**
 * The live spine: our agents' turns as they land, as server-sent events.
 *
 *   GET /api/live
 *
 *   event: hello   each agent's state now, and the cursor to resume from
 *   event: run     a turn that just landed: the run, and the agent's state with it
 *   (comments)     a heartbeat every 15 s, so a proxy does not drop an idle stream
 *
 * Each event's id is the house_runs row it came from. The browser's
 * EventSource sends the last one back as Last-Event-ID when it reconnects,
 * and the stream resumes from exactly there (lib/live/hub). The stream ends
 * itself a little inside the function's time limit, which EventSource treats
 * as a normal close and reconnects from, rather than being cut mid-write.
 *
 * Our own four agents only, acting on our demo account: they are labelled
 * ours wherever this is shown.
 */

import { CREW, cursorNow, latestRuns, recentRuns, stateOf, watchRuns } from "@/lib/live/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Inside the 60 s every API route here is held to (vercel.json): EventSource reconnects and resumes. */
const STREAM_MS = Number(process.env.LIVE_STREAM_MS ?? 55_000);
const HEARTBEAT_MS = 15_000;

export async function GET(request: Request) {
  const header = request.headers.get("last-event-id");
  const q = new URL(request.url).searchParams.get("after");
  const raw = header ?? q;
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

      // Reconnect a little later rather than at once, if the stream drops.
      write("retry: 3000\n\n");
      const watch = await watchRuns(after, (e) => send("run", e, e.id));
      if (!watch.ready) {
        send("unavailable", { reason: "Our agents' record could not be read just now. The stream tries again when it reconnects; nothing is shown as zero." });
      }
      // What the watcher missed while it was away, then everyone's state now.
      for (const e of watch.missed) send("run", e, e.id);
      // latest: each agent's newest turn with its readings, so a scene draws what the agent last read.
      send("hello", { at: new Date().toISOString(), crew: Object.fromEntries(CREW.map((s) => [s, stateOf(s)])), latest: latestRuns(), recent: after === null ? recentRuns(12) : [], ours: true }, cursorNow());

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
