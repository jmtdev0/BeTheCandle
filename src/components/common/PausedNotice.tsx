"use client";

/**
 * Site-wide notice shown while the Community Pot is paused.
 * It sits above the sidebar (z-[120]) and below the cookie banner (z-[200]).
 */
export default function PausedNotice() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[150] flex justify-center px-4 pt-3">
      <div
        role="status"
        className="pointer-events-auto max-w-xl rounded-2xl border border-amber-300/40 bg-black/85 px-4 py-2.5 text-center text-sm text-amber-100 shadow-2xl backdrop-blur-xl"
      >
        <strong className="font-semibold text-amber-200">Be The Candle is paused.</strong>{" "}
        Payouts are on hold until further notice. Everyone who joined the current round stays registered.
      </div>
    </div>
  );
}
