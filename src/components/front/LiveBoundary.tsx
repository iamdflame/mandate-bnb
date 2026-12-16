"use client";
/**
 * Keeps the front door standing when one of its live parts fails in the
 * browser. Without it a throw in the ring or the labels reaches the route's
 * error page and the whole front door reads "This page did not load" (round 3
 * review, 16 Dec: once in 13 loads, not reproduced since). With it the part is
 * set aside, its fallback (the page's words, without the live drawing) takes
 * its place, and the error is logged with its component stack so the next
 * one names itself.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";

export default class LiveBoundary extends Component<{ name: string; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`Front door: the live ${this.props.name} failed and was set aside.`, error, info.componentStack);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
