// Replaced at build time by `define` in vite.config.ts.
declare global {
  const __BUILD_VERSION__: string;
  const __BUILD_COMMIT__: string;
  const __BUILD_TIME__: string;
  namespace App {
    interface Locals {
      /** The signed-in person's email (from the app's session, after a Regno sign-in), or null. */
      user: string | null;
    }
  }
}

export {};
