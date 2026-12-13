/**
 * How close a Venus loan is to liquidation, by health factor, for the wallet
 * check, the alerts and the app alike. Below `danger` one ordinary price move
 * liquidates it; below `thin` a fall of a third or less does. Guard-1 keeps
 * its own, more cautious trigger (GUARD in lib/house/venus). Its own module so
 * the browser can read it without the chain readers.
 */
export const HF_BANDS = { danger: 1.05, thin: 1.5 } as const;
