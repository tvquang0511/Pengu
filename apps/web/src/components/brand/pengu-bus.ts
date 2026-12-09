import type { PenguEventKey } from "./pengu-script";

export interface PenguReactPayload {
  event: PenguEventKey;
  vars?: Record<string, string | number>;
}

const EVENT_NAME = "pengu:mascot-react";

export function penguReact(
  event: PenguEventKey,
  vars?: Record<string, string | number>,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<PenguReactPayload>(EVENT_NAME, {
      detail: { event, vars },
    }),
  );
}

export function subscribePenguReact(
  handler: (payload: PenguReactPayload) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (e: Event) => {
    const custom = e as CustomEvent<PenguReactPayload>;
    if (custom.detail?.event) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
