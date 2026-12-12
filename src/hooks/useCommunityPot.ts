import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  COMMUNITY_POT_META_COOKIE,
  type CommunityPotMetaCookiePayload,
  parseMetaCookie,
} from "@/lib/communityPotCookies";

interface CommunityPotParticipantView {
  id: string;
  displayName: string;
  polygonAddress: string;
  joinedAt: string;
  isViewer: boolean;
}

interface CommunityPotWeekView {
  id: string;
  label: string;
  status: string;
  amountUsdc: string;
  weekStartAt: string;
  distributionAt: string;
  participantCount: number;
  maxParticipants: number;
  spotsRemaining: number;
  countdownSeconds: number;
  isTestnet: boolean;
}

interface CommunityPotState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  week: CommunityPotWeekView | null;
  participants: CommunityPotParticipantView[];
  perParticipantAmountUsdc: string | null;
  viewerAddress: string | null;
  viewerJoinedWeekId: string | null;
}

const INITIAL_STATE: CommunityPotState = {
  loading: true,
  refreshing: false,
  error: null,
  week: null,
  participants: [],
  perParticipantAmountUsdc: null,
  viewerAddress: null,
  viewerJoinedWeekId: null,
};

function readMetaCookie(): CommunityPotMetaCookiePayload | null {
  if (typeof document === "undefined") {
    return null;
  }

  const prefix = `${COMMUNITY_POT_META_COOKIE}=`;
  const rawPair = document.cookie
    .split("; ")
    .find((chunk) => chunk.startsWith(prefix));

  if (!rawPair) {
    return null;
  }

  try {
    const value = decodeURIComponent(rawPair.slice(prefix.length));
    return parseMetaCookie(value);
  } catch {
    return null;
  }
}

// Browsers run a setTimeout at once when its delay is longer than 2^31 - 1 ms
// (about 24.8 days), so a far-off payout must not be scheduled with one.
const MAX_TIMEOUT_MS = 2_147_483_647;

function formatCountdown(seconds: number) {
  const clamped = Math.max(0, seconds);
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return {
    days,
    hours,
    minutes,
    seconds: secs,
    label: [
      days > 0 ? `${days}d` : null,
      `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

async function fetchStatus(): Promise<CommunityPotState> {
  const response = await fetch("/api/community-pot/status", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("No se pudo cargar el estado del Community Pot");
  }
  const payload = await response.json();
  const meta = readMetaCookie();
  const viewerFromServer = payload.viewer?.polygonAddress ?? null;
  const weekId = payload.week?.id ?? null;
  const viewerAddress =
    viewerFromServer ?? (meta && weekId && meta.weekId === weekId ? meta.polygonAddress : null);
  const viewerJoinedWeekId =
    viewerFromServer && weekId
      ? weekId
      : meta && weekId && meta.weekId === weekId
        ? weekId
        : null;
  return {
    loading: false,
    refreshing: false,
    error: null,
    week: payload.week,
    participants: payload.participants,
    perParticipantAmountUsdc: payload.perParticipantAmountUsdc,
    viewerAddress,
    viewerJoinedWeekId,
  };
}

export function useCommunityPot() {
  const [state, setState] = useState<CommunityPotState>(INITIAL_STATE);
  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [distributionWindowActive, setDistributionWindowActive] = useState(false);
  const [distributionResumeAt, setDistributionResumeAt] = useState<number | null>(null);
  const lastRefreshedAtRef = useRef<number>(0);

  const loadStatus = useCallback(async () => {
    setState((prev) => ({ ...prev, refreshing: true }));
    try {
      const nextState = await fetchStatus();
      setState(nextState);
      setCountdownSeconds(nextState.week?.countdownSeconds ?? 0);
      lastRefreshedAtRef.current = Date.now();
    } catch (error) {
      console.error(error);
      setState((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : "Error inesperado",
      }));
    }
  }, []);

  const startDistributionWindow = useCallback((week: CommunityPotWeekView | null) => {
    if (!week) {
      return;
    }
    const distributionTime = new Date(week.distributionAt).getTime();
    if (!Number.isFinite(distributionTime)) {
      return;
    }
    // Block UI from 1 minute before distribution until 1.5 minutes after
    const windowStart = distributionTime - 60_000; // -60s
    const windowEnd = distributionTime + 90_000; // +90s (1.5 minutes)
    const now = Date.now();
    if (now >= windowEnd) {
      return;
    }
    setDistributionWindowActive(true);
    setDistributionResumeAt(windowEnd);
    setCountdownSeconds(0);
  }, []);

  const joinCommunityPot = useCallback(async (polygonAddress: string, recaptchaToken: string) => {
    const response = await fetch("/api/community-pot/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ polygonAddress, recaptchaToken }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const reason = payload?.error ?? "Unable to join";
      throw new Error(reason);
    }

    const payload = await response.json();
    setState({
      loading: false,
      refreshing: false,
      error: null,
      week: payload.week,
      participants: payload.participants,
      perParticipantAmountUsdc: payload.perParticipantAmountUsdc,
      viewerAddress: payload.viewer?.polygonAddress ?? polygonAddress,
      viewerJoinedWeekId: payload.week?.id ?? null,
    });
    setCountdownSeconds(payload.week?.countdownSeconds ?? 0);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Removed automatic 60s refresh - now triggered on hover when stale

  useEffect(() => {
    setCountdownSeconds(state.week?.countdownSeconds ?? 0);
  }, [state.week?.countdownSeconds]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Schedule the distribution window to start at windowStart (distributionAt - 60s).
  // This ensures the UI overlay appears even when the user is already on the page
  // when the window begins (no reload required).
  useEffect(() => {
    if (!state.week) {
      return;
    }
    if (distributionWindowActive) {
      return;
    }
    const distributionTime = new Date(state.week.distributionAt).getTime();
    if (!Number.isFinite(distributionTime)) {
      return;
    }
    const windowStart = distributionTime - 60_000; // -60s
    const windowEnd = distributionTime + 90_000; // +90s
    const now = Date.now();

    // If we're already inside the window, start immediately
    if (now >= windowStart && now < windowEnd) {
      startDistributionWindow(state.week);
      return;
    }

    // If windowStart is in the future, schedule a timeout to start it exactly then
    if (now < windowStart) {
      const delay = Math.max(0, windowStart - now);
      if (delay > MAX_TIMEOUT_MS) {
        // Too far ahead for a timer; a later status load schedules it.
        return;
      }
      const timer = window.setTimeout(() => {
        startDistributionWindow(state.week);
      }, delay);
      return () => clearTimeout(timer);
    }
  }, [state.week, distributionWindowActive, startDistributionWindow]);

  useEffect(() => {
    if (!state.week) {
      return;
    }
    if (distributionWindowActive) {
      return;
    }
    if (countdownSeconds > 0) {
      return;
    }
    startDistributionWindow(state.week);
  }, [countdownSeconds, distributionWindowActive, state.week, startDistributionWindow]);

  useEffect(() => {
    if (!distributionWindowActive || distributionResumeAt == null) {
      return;
    }
    const now = Date.now();
    const delay = Math.min(Math.max(0, distributionResumeAt - now), MAX_TIMEOUT_MS);
    const timeout = window.setTimeout(() => {
      setDistributionWindowActive(false);
      setDistributionResumeAt(null);
      loadStatus().catch((error) => {
        console.error("Failed to refresh community pot after distribution", error);
      });
    }, delay);
    return () => clearTimeout(timeout);
  }, [distributionWindowActive, distributionResumeAt, loadStatus]);

  const countdown = useMemo(() => formatCountdown(countdownSeconds), [countdownSeconds]);

  return {
    ...state,
    countdown,
    joinCommunityPot,
    refresh: () => {
      if (distributionWindowActive) {
        return Promise.resolve();
      }
      return loadStatus();
    },
    refreshIfStale: (staleThresholdMs = 60_000) => {
      if (distributionWindowActive) {
        return Promise.resolve();
      }
      const now = Date.now();
      if (now - lastRefreshedAtRef.current >= staleThresholdMs) {
        return loadStatus();
      }
      return Promise.resolve();
    },
    viewerHasCurrentSlot: Boolean(state.week?.id && state.viewerJoinedWeekId === state.week.id),
    distributionWindowActive,
    distributionResumeAt,
  };
}
