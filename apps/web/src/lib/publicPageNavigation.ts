// The router is imported lazily: a static import would create an evaluation-time
// cycle (router.ts → routes → __root.tsx → the caller) and break route creation.
let routerPromise: Promise<typeof import("../router.ts")> | null = null;
function loadRouter() {
  routerPromise ??= import("../router.ts");
  return routerPromise;
}

/**
 * Opening and closing a page that lives outside the vault. Closing goes back to where the user was,
 * or to the start page when the public page was opened directly.
 */
export function publicPageNavigation(to: "/help" | "/updates") {
  let openedFromApp = false;
  return {
    open(hash?: string): void {
      openedFromApp = true;
      void loadRouter().then(({ router }) => router.navigate({ to, ...(hash == null ? {} : { hash }) }));
    },
    close(): void {
      const goBack = openedFromApp;
      openedFromApp = false;
      void loadRouter().then(({ router }) => goBack ? router.history.back() : router.navigate({ to: "/" }));
    },
  };
}
