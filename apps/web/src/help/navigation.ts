import { publicPageNavigation } from "../lib/publicPageNavigation.ts";

const helpPage = publicPageNavigation("/help");

export const openHelp = (sectionId?: string): void => helpPage.open(sectionId);
export const closeHelp = (): void => helpPage.close();
