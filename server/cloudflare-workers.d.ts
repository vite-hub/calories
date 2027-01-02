// The rest of `@cloudflare/workers-types` would replace the standard Request and Response types.
declare module "cloudflare:workers" {
  export function waitUntil(promise: Promise<unknown>): void;
}
