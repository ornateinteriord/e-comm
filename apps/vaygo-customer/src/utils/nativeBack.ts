type BackHandler = () => boolean;

const handlers: Array<{ fn: BackHandler }> = [];

/**
 * Registers a LIFO back-button interceptor for in-page drawers, modals, or multi-step flows.
 */
export function registerBackHandler(fn: BackHandler): () => void {
  const entry = { fn };
  handlers.push(entry);
  return () => {
    const idx = handlers.lastIndexOf(entry);
    if (idx !== -1) handlers.splice(idx, 1);
  };
}

/**
 * Consumes hardware back presses cleanly by first running registered LIFO handlers,
 * then closing any topmost visible MUI Dialog / Drawer before falling back to route history.
 */
export function consumeNativeBack(): boolean {
  for (let i = handlers.length - 1; i >= 0; i -= 1) {
    try {
      if (handlers[i].fn()) return true;
    } catch {
      // ignore handler failure
    }
  }

  const openModals = Array.from(
    document.querySelectorAll('.MuiModal-root:not(.MuiModal-hidden)'),
  ) as HTMLElement[];
  if (openModals.length > 0) {
    const topModal = openModals[openModals.length - 1];
    const backdrop = topModal.querySelector('.MuiBackdrop-root') as HTMLElement | null;
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true });
    topModal.dispatchEvent(esc);
    document.dispatchEvent(esc);
    backdrop?.click();
    return true;
  }

  return false;
}
