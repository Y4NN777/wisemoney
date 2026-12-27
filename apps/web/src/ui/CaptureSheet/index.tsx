import { useLocation, useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import BottomSheet from "@/components/BottomSheet.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { type CaptureMode, DIRECTIONS, type Direction } from "./captureContext.ts";
import { TransactionForm } from "./TransactionForm.tsx";
import { TransferForm } from "./TransferForm.tsx";
import { GoalForm } from "./GoalForm.tsx";

export type {
  CaptureMode,
} from "./captureContext.ts";

const CAPTURE_MODES: readonly CaptureMode[] = ["transaction", "transfer", "goal"];

/**
 * Opens the capture sheet over the current screen by adding `capture` to the
 * URL search (replaced on close — the sheet is an overlay, not a destination).
 * The router's own history instance is used directly: search reducers are typed
 * against route-level search contracts the sheet (route-agnostic) cannot satisfy.
 */
export function useOpenCaptureSheet(): (mode: CaptureMode, direction?: Direction) => void {
  const router = useRouter();
  const history = router.history as { replace: (path: string) => void };
  return (mode, direction) => {
    const url = new URL(window.location.href);
    url.searchParams.set("capture", mode);
    if (direction != null) url.searchParams.set("direction", direction);
    history.replace(`${url.pathname}${url.search}`);
  };
}

function isCaptureMode(value: unknown): value is CaptureMode {
  return typeof value === "string" && (CAPTURE_MODES as readonly string[]).includes(value);
}

function isDirection(value: unknown): value is Direction {
  return typeof value === "string" && (DIRECTIONS as readonly string[]).includes(value);
}

export default function CaptureSheet() {
  const { t } = useTranslation();
  const location = useLocation();
  const router = useRouter();
  const rawCapture = (location.search as Record<string, unknown>).capture;
  const rawDirection = (location.search as Record<string, unknown>).direction;
  const open = isCaptureMode(rawCapture);
  const mode: CaptureMode = open ? rawCapture : "transaction";
  const initialDirection: Direction = isDirection(rawDirection) ? rawDirection : "expense";

  const mutateSearch = (mutate: (params: URLSearchParams) => void) => {
    const url = new URL(window.location.href);
    mutate(url.searchParams);
    const history = router.history as { replace: (path: string) => void };
    history.replace(`${url.pathname}${url.search}`);
  };

  const closeSheet = () => {
    mutateSearch((params) => {
      params.delete("capture");
      params.delete("direction");
    });
  };

  const switchMode = (nextMode: CaptureMode) => {
    mutateSearch((params) => {
      params.set("capture", nextMode);
    });
  };

  return (
    <BottomSheet open={open} title={t("capture.heading")} onClose={closeSheet}>
      {/* Real tabs: arrow keys move between them and each form is the panel of its tab. Activation
          is manual (Enter or Space) because each form takes the focus to its amount field. */}
      <Tabs value={mode} onValueChange={(next) => switchMode(next as CaptureMode)} activationMode="manual" className="grid gap-4">
        <TabsList className="grid w-full grid-cols-3 gap-1" aria-label={t("capture.ariaLabel")}>
          {CAPTURE_MODES.map((candidate) => (
            <TabsTrigger
              key={candidate}
              value={candidate}
              className="whitespace-normal px-2 leading-tight hover:text-foreground data-[state=active]:font-semibold"
            >
              {t(`capture.tabs.${candidate}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="transaction" className="mt-0" tabIndex={-1}><TransactionForm direction={initialDirection} onDone={closeSheet} /></TabsContent>
        <TabsContent value="transfer" className="mt-0" tabIndex={-1}><TransferForm onDone={closeSheet} /></TabsContent>
        <TabsContent value="goal" className="mt-0" tabIndex={-1}><GoalForm onDone={closeSheet} /></TabsContent>
      </Tabs>
    </BottomSheet>
  );
}
