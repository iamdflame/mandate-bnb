/**
 * What the app's layout runs before first paint, so a choice made in this
 * browser holds from the first frame: values hidden, motion paused.
 *
 * Plain strings in a module without "use client": a client module's exports
 * reach a server component as references, not values, and the layout then
 * served a stub in place of this script (13 Dec).
 */

export const HIDE_VALUES_KEY = "mandate:hide-values";
export const MOTION_KEY = "mandate:motion";

/** Motion paused in this browser, for every page: the root layout runs this one (the desk's choice holds on public pages too, R1b rank 50). */
export const MOTION_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(MOTION_KEY)})==="off")document.documentElement.setAttribute("data-motion","off")}catch(e){}`;

export const PREPAINT_SCRIPT = `try{var s=localStorage,d=document.documentElement;if(s.getItem(${JSON.stringify(HIDE_VALUES_KEY)})==="1")d.setAttribute("data-hide-values","");if(s.getItem(${JSON.stringify(MOTION_KEY)})==="off")d.setAttribute("data-motion","off")}catch(e){}`;

/**
 * Run in the page's head, before paint: marks a returning wallet on <html>
 * and puts its short address where the stand-in can show it. Reads the same
 * key lib/identity/browser keeps (cleared on disconnect). It lives here, not
 * in WalletComingBack: as a client module's export it reached the server
 * layout as a reference, and every page ran `function(){throw…}` (15 Dec).
 */
/**
 * A tap on the phone menu before the page is interactive used to do nothing
 * (R1b): this keeps it, and the Navbar opens the menu once it mounts.
 */
export const MENU_EARLY_SCRIPT = `document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest(".k-nav__menu");if(b&&!window.__navReady){window.__menuTap=1;b.setAttribute("data-waking","1")}},true);`;

export const WALLET_BACK_SCRIPT = `try{var w=localStorage.getItem("mandate:last-wallet");if(w&&/^0x[0-9a-fA-F]{40}$/.test(w)){var d=document.documentElement;d.dataset.walletBack="1";d.style.setProperty("--k-wallet-back",JSON.stringify(w.slice(0,6)+"\\u2026"+w.slice(-4)))}}catch(e){}`;
