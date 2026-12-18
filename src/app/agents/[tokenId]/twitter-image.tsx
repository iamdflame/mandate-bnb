// X shows the same card as everyone else (opengraph-image): one drawing, one set of facts, one read.
// The route settings are written here again: Next reads them from each file's own source.
export { default, alt, size, contentType } from "./opengraph-image";
export const runtime = "nodejs";
export const revalidate = 3600;
