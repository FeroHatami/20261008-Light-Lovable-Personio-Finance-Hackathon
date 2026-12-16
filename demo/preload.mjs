// Redirects the app's two hard-coded external hosts (Light sandbox, Lovable AI Gateway) to the local demo server.
// Loaded with: NODE_OPTIONS="--import ./demo/preload.mjs". The app code is not modified.
const BASE = process.env.DEMO_MOCK_URL ?? "http://127.0.0.1:54321";
const map = [
  ["https://api.sandbox.light.inc/rest/ext/v1", `${BASE}/light`],
  ["https://ai.gateway.lovable.dev", `${BASE}/ai`],
];
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  for (const [from, to] of map) {
    if (url.startsWith(from)) {
      const target = to + url.slice(from.length);
      return realFetch(
        typeof input === "string" || input instanceof URL ? target : new Request(target, input),
        init,
      );
    }
  }
  return realFetch(input, init);
};
