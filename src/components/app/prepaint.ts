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

export const PREPAINT_SCRIPT = `try{var s=localStorage,d=document.documentElement;if(s.getItem(${JSON.stringify(HIDE_VALUES_KEY)})==="1")d.setAttribute("data-hide-values","");if(s.getItem(${JSON.stringify(MOTION_KEY)})==="off")d.setAttribute("data-motion","off")}catch(e){}`;
