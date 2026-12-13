/**
 * When a character may move. Its CSS animation runs only while it is on screen,
 * and none run until the page has painted and gone idle: thirty-odd agents
 * starting their loops in the first frame doubled the time to first paint on a
 * mid-range phone. Off screen they stop, which also spares the battery.
 * Until then each one shows its still pose, the same one reduced motion shows.
 */
let io: IntersectionObserver | null = null;
let booting = false;
const waiting = new Set<Element>();

function boot() {
  if (booting) return;
  booting = true;
  const start = () => {
    io = new IntersectionObserver(
      (entries) => {
        let slotMoved = false;
        for (const e of entries) {
          e.target.toggleAttribute("data-on", e.isIntersecting);
          if (slots.has(e.target)) slotMoved = true;
        }
        if (slotMoved) rank();
      },
      { rootMargin: "160px 0px" },
    );
    waiting.forEach((el) => io!.observe(el));
    waiting.clear();
  };
  const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 400));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

export function watchMotion(el: Element): () => void {
  if (typeof IntersectionObserver === "undefined") {
    el.setAttribute("data-on", "");
    return () => undefined;
  }
  if (io) io.observe(el);
  else {
    waiting.add(el);
    boot();
  }
  return () => {
    waiting.delete(el);
    io?.unobserve(el);
  };
}

/*
  Stages (components/scenes/Stage) cost more than a character: a scene is a
  small world, and its one-offs repaint it. So only a few move at once: four
  at 1024 px and up, two on a tablet, one on a phone. A stage that needs its
  owner moves first, then one playing a run that just landed, then one on
  alert, then the rest in page order. A stage off screen, or in a hidden tab,
  holds no slot; the others keep a designed still.
*/

/** Higher moves first. */
export const SLOT_PRIORITY = { rest: 0, alert: 1, beat: 2, needsYou: 3 } as const;

interface Slot {
  priority: number;
  onChange: (moving: boolean) => void;
  moving: boolean;
}

const slots = new Map<Element, Slot>();
let listening = false;
let ranking = false;

/** How many stages may move at this width. */
export function slotBudget(width: number): number {
  return width >= 1024 ? 4 : width >= 768 ? 2 : 1;
}

function rank() {
  if (typeof document === "undefined") return;
  const n = document.visibilityState === "hidden" ? 0 : slotBudget(window.innerWidth);
  const order = [...slots.entries()]
    .filter(([el]) => el.isConnected && el.hasAttribute("data-on"))
    .sort(([a, sa], [b, sb]) => sb.priority - sa.priority || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const winners = new Set(order.slice(0, n).map(([el]) => el));
  for (const [el, s] of slots) {
    const moving = winners.has(el);
    if (moving !== s.moving) {
      s.moving = moving;
      s.onChange(moving);
    }
  }
}

/** Ranks once per frame at most, however many stages changed in it. */
function rankSoon() {
  if (ranking) return;
  ranking = true;
  requestAnimationFrame(() => {
    ranking = false;
    rank();
  });
}

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", rank);
  for (const q of ["(min-width: 768px)", "(min-width: 1024px)"]) window.matchMedia(q).addEventListener("change", rankSoon);
}

/**
 * Asks for one of the few moving slots. `onChange` hears whether this stage
 * may move now, whenever that changes. Release it when the stage goes.
 */
export function claimSlot(el: Element, priority: number, onChange: (moving: boolean) => void): { release: () => void; setPriority: (p: number) => void } {
  if (typeof window === "undefined") return { release: () => undefined, setPriority: () => undefined };
  listen();
  slots.set(el, { priority, onChange, moving: false });
  const unwatch = watchMotion(el);
  rankSoon();
  return {
    release: () => {
      unwatch();
      slots.delete(el);
      rankSoon();
    },
    setPriority: (p: number) => {
      const s = slots.get(el);
      if (s && s.priority !== p) {
        s.priority = p;
        rankSoon();
      }
    },
  };
}
