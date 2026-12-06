import {
  createToaster,
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

type ToastKind = "success" | "danger";

/** Bridges the legacy `window.toast(message, kind)` calls to ui-sdk's toaster. */
export default function AdminToaster() {
  const [toaster] = useState(() => createToaster());

  useEffect(() => {
    const push = (message: string, kind: ToastKind = "success") => {
      if (kind === "danger") toaster.error(message);
      else toaster.success(message);
    };
    (window as Window & { toast?: typeof push }).toast = push;
    return () => {
      delete (window as Window & { toast?: typeof push }).toast;
      toaster.dismiss();
    };
  }, [toaster]);

  return (
    <>
      <ToastRegion
        toaster={toaster}
        side="bottom"
        align="end"
        className="fixed bottom-4 right-4 z-[80] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      >
        {() => (
          <Toast className="group relative flex items-start gap-3 rounded-xl border bg-popover px-4 py-3 text-popover-foreground shadow-xl data-[type=error]:border-destructive/30">
            <span
              aria-hidden="true"
              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-foreground/50 group-data-[type=success]:bg-foreground group-data-[type=error]:bg-destructive"
            />
            <div className="min-w-0 flex-1">
              <ToastTitle className="text-[13px] font-medium leading-5" />
              <ToastDescription className="mt-0.5 text-xs leading-4 text-muted-foreground" />
            </div>
            <ToastClose
              aria-label="Dismiss notification"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </ToastClose>
          </Toast>
        )}
      </ToastRegion>
    </>
  );
}
