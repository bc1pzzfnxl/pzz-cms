import { confirm } from "@ui-sdk/react/alert-dialog";
import { OverlayHost } from "@ui-sdk/react/overlays";
import { useEffect } from "react";
import type { ConfirmOptions } from "../../lib/confirm";

type ConfirmAction = (options: ConfirmOptions) => Promise<boolean>;

/** One ui-sdk overlay host for every confirmation in the admin. */
export default function ConfirmHost() {
  useEffect(() => {
    const host = window as Window & { confirmAction?: ConfirmAction };
    host.confirmAction = (options) => confirm(options);
    return () => {
      delete host.confirmAction;
    };
  }, []);

  return <OverlayHost />;
}
