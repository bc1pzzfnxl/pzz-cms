export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ConfirmAction = (options: ConfirmOptions) => Promise<boolean>;

/**
 * Show the shared admin confirmation dialog. The single `ConfirmHost` exposes
 * ui-sdk's `confirm` on `window` so Astro scripts and every React island share
 * the same overlay store; before hydration we fall back to the native dialog.
 */
export async function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const host = (window as Window & { confirmAction?: ConfirmAction }).confirmAction;
  if (host) return host(options);

  return window.confirm(
    options.description ? `${options.title}\n\n${options.description}` : options.title,
  );
}
