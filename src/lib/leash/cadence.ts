/**
 * How often each agent on a person's leash looks, in minutes. Its own module
 * so the browser (the app's agent poses) can read it without the runner.
 */
export const LEASH_CADENCE_MIN = { "guard-1": 10, "yield-1": 60 } as const;
