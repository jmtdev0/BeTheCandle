"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useCookieConsent } from "@/contexts/CookieConsentContext";

/** Preference cookie that keeps the notice closed; set only when preferences are allowed. */
const DISMISSED_COOKIE = "paused_notice_dismissed";

function isDismissedByCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").includes(`${DISMISSED_COOKIE}=1`);
}

function rememberDismissal(days = 365) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${DISMISSED_COOKIE}=1; expires=${expires}; path=/; SameSite=Lax`;
}

/**
 * Site-wide notice shown while the Community Pot is paused.
 * It sits below the top row of buttons, above the sidebar (z-[120]) and below
 * the cookie banner (z-[200]). Only its close button takes clicks. Closing it
 * lasts for the page view, or for a year when preference cookies are allowed.
 */
export default function PausedNotice() {
  const { allowPreferences } = useCookieConsent();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (allowPreferences && isDismissedByCookie()) {
      setDismissed(true);
    }
  }, [allowPreferences]);

  if (dismissed) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    if (allowPreferences) {
      rememberDismissal();
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[150] flex justify-center px-4">
      <div
        role="status"
        className="relative max-w-xl rounded-2xl border border-amber-300/40 bg-black/85 py-2.5 pl-4 pr-10 text-center text-sm text-amber-100 shadow-2xl backdrop-blur-xl"
      >
        <strong className="font-semibold text-amber-200">Be The Candle is paused.</strong>{" "}
        Payouts are on hold until further notice. Everyone who joined the current round stays registered.
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss notice"
          title="Dismiss"
          className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-amber-200/80 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
