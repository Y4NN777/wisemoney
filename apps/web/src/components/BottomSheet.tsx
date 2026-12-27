import { useRef, type ReactNode } from "react";
import { useKeyboardInset } from "../lib/keyboardInset.ts";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog.tsx";

type BottomSheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Where the focus goes on closing; by default, back to what opened the sheet if it is still there. */
  focusAfter?: (() => HTMLElement | null) | undefined;
  children: ReactNode;
};

/** A short form over the page: up from the bottom on a phone, above the keyboard; centred on a wide screen. */
export default function BottomSheet({ open, title, onClose, focusAfter, children }: BottomSheetProps) {
  // Read as it opens: the sheet has no trigger of its own for the dialog to return to.
  const opener = useRef<Element | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = document.activeElement;
  wasOpen.current = open;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      {open && (
        <DialogContent
          className="inset-x-0 bottom-[var(--keyboard-inset,0px)] top-auto max-h-[calc(92dvh-var(--keyboard-inset,0px))] w-full translate-x-0 translate-y-0 rounded-t-2xl rounded-b-none border-b-0 p-4 pt-2 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:bottom-auto sm:left-[50%] sm:top-[50%] sm:w-[calc(100%-2rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border-b sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const target = focusAfter?.() ?? opener.current;
            if (!(target instanceof HTMLElement) || !target.isConnected) return;
            event.preventDefault();
            target.focus();
          }}
        >
          <KeyboardInsetWatcher />
          {/* Visible title row: the close button lives here, clear of the content. */}
          <DialogHeader className="flex flex-row items-center pb-2 pr-10 pt-1">
            <DialogTitle className="text-base font-bold">{title}</DialogTitle>
          </DialogHeader>
          {children}
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Mounted with the open sheet: keeps --keyboard-inset current so the sheet sits above the keyboard. */
function KeyboardInsetWatcher() {
  useKeyboardInset();
  return null;
}
