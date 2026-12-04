// Copyright © 2026 Christopher Snow

import { MaterialSymbol } from "./MaterialSymbol";

export type HeaderAvailability = "ready" | "busy" | "neutral" | "unavailable" | "paused";

const shapes = {
  busy: "M8 1.5a6.5 6.5 0 1 0 6.5 6.5H12a4 4 0 1 1-4-4V1.5Z",
  neutral: "M4 7h8v2H4z",
  unavailable: "M7 2h2v8H7zM7 12h2v2H7z",
  paused: "M4 3h3v10H4zM9 3h3v10H9z",
} as const;

/** Decorative shape, independent of the button's accessible state and action. */
export function HeaderStatusBadge({ status }: { status: HeaderAvailability }) {
  return (
    <span className="header-offline-badge" data-badge={status} aria-hidden="true">
      {status === "ready" ? (
        <MaterialSymbol name="check" />
      ) : (
        <svg viewBox="0 0 16 16" focusable="false" aria-hidden="true">
          <path d={shapes[status]} />
        </svg>
      )}
    </span>
  );
}
