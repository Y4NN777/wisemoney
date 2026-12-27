import { publicPageNavigation } from "../lib/publicPageNavigation.ts";
import { PRODUCT_VERSION } from "./releaseNotes.ts";

const updatesPage = publicPageNavigation("/updates");

export function releaseAnchor(version = PRODUCT_VERSION): string {
  return `v${version}`;
}

export const openUpdates = (version?: string): void => updatesPage.open(version == null ? undefined : releaseAnchor(version));
export const closeUpdates = (): void => updatesPage.close();
