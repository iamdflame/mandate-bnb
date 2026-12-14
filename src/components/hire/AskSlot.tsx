"use client";

import dynamic from "next/dynamic";

/**
 * Paid questions in flight or answered while their drawer was closed: their
 * toasts and the drawer that opens on one. Loaded just after the page, like
 * the passkey approvals; it reads the ask store when it mounts, so an answer
 * that landed before it arrives is still shown.
 */
const AskSlot = dynamic(() => import("./AskHost"), { ssr: false });

export default AskSlot;
