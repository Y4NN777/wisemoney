export type HomeMode = "first-transaction" | "active";

/**
 * The space opens ready to record: an account exists from the start, so only the first movement
 * separates the opening screen from the full Home.
 */
export function getHomeMode(hasOperations: boolean): HomeMode {
  return hasOperations ? "active" : "first-transaction";
}
