"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// seconds (bigint) -> milliseconds (number) safely
export function secBigIntToMs(tsSec: bigint): number {
    // max safe seconds that still fit in JS milliseconds as a safe integer
    const MAX_SAFE_SEC = BigInt(Math.floor(Number.MAX_SAFE_INTEGER / 1000));
    const clamped = tsSec > MAX_SAFE_SEC ? MAX_SAFE_SEC : tsSec;
    return Number(clamped * 1000n);
}

// if the contract sometimes returns 0 (not set), handle gracefully
export function targetMsFromOnchain(tsSec?: bigint | null): number | null {
    if (!tsSec || tsSec === 0n) return null;        // no countdown yet
    const ms = secBigIntToMs(tsSec);
    return Math.max(ms, Date.now());                // if already past, fire immediately
}

type UseCountdownOpts = {
    /** target time in ms (Date.now() + duration) or a Date */
    target: number | Date;
    /** tick interval (ms). 1000 for per-second updates */
    intervalMs?: number;
    /** called exactly once when countdown hits 0 */
    onEnd?: () => void;
    /** start paused (default false) */
    startPaused?: boolean;
};

export function useCountdown({
                                 target,
                                 intervalMs = 1000,
                                 onEnd,
                                 startPaused = false,
                             }: UseCountdownOpts) {
    const targetMs = typeof target === "number" ? target : target.getTime();
    const [remainingMs, setRemainingMs] = useState<number>(() => {
        if (typeof window === "undefined") return 0; // SSR-safe
        return Math.max(0, targetMs - Date.now());
    });
    const [running, setRunning] = useState<boolean>(() => !startPaused);
    const endedRef = useRef(false);
    const timerRef = useRef<number | null>(null);

    const clear = () => {
        if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
        }
    };

    const tick = useCallback(() => {
        const now = Date.now();
        const ms = Math.max(0, targetMs - now);
        setRemainingMs(ms);
        if (ms === 0 && !endedRef.current) {
            endedRef.current = true;
            clear();
            onEnd?.();
        }
    }, [targetMs, onEnd]);

    const start = useCallback(() => {
        if (running) return;
        endedRef.current = false;
        setRunning(true);
    }, [running]);

    const pause = useCallback(() => {
        setRunning(false);
    }, []);

    const reset = useCallback(
        (newTarget: number | Date) => {
            const t = typeof newTarget === "number" ? newTarget : newTarget.getTime();
            endedRef.current = false;
            setRunning(true);
            setRemainingMs(Math.max(0, t - Date.now()));
        },
        []
    );

    // (re)start interval when running or target changes
    useEffect(() => {
        clear();
        tick(); // sync immediately
        if (running) {
            timerRef.current = window.setInterval(tick, intervalMs);
        }
        return clear;
    }, [running, intervalMs, tick]);

    // breakdown util
    const total = Math.ceil(remainingMs / 1000); // round up to show “1s” instead of “0.2s”
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    return {
        remainingMs,
        days,
        hours,
        minutes,
        seconds,
        running,
        start,
        pause,
        reset,
    };
}

import React from "react";

type CountdownProps = {
    target: number | Date;
    onEnd?: () => void;
    className?: string;
};

export default function Countdown({ target, onEnd, className }: CountdownProps) {
    const { days, hours, minutes, seconds, running, pause, start } = useCountdown({
        target,
        onEnd,
    });

    return (
        <div className={className}>
        <div className="flex items-center gap-2 font-mono text-xl">
        <TimeBox label="D" value={days} />
    <span>:</span>
    <TimeBox label="H" value={hours} />
    <span>:</span>
    <TimeBox label="M" value={minutes} />
    <span>:</span>
    <TimeBox label="S" value={seconds} />
    </div>

    <div className="mt-2 flex gap-2">
    <button onClick={running ? pause : start} className="border px-3 py-1 rounded">
        {running ? "Pause" : "Resume"}
        </button>
        </div>
        </div>
);
}

function TimeBox({ label, value }: { label: string; value: number }) {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return (
        <div className="flex flex-col items-center">
        <div className="rounded px-2 py-1 border min-w-[3rem] text-center">{pad(value)}</div>
            <div className="text-xs text-gray-500">{label}</div>
        </div>
);
}


export function ClaimCountdown({
                                   nextClaimAtSec,
                                   onEnd,
                               }: {
    nextClaimAtSec?: bigint | null;
    onEnd?: () => void;
}) {
    const targetMs = targetMsFromOnchain(nextClaimAtSec);

    if (targetMs === null) {
        return <span className="text-sm text-muted-foreground">no timer</span>;
    }

    const { days, hours, minutes, seconds, running } = useCountdown({
        target: targetMs, // <-- number ms
        onEnd,
    });

    return (
        <div className="flex items-center gap-2">
      <span className="font-mono">
        {String(days).padStart(2, "0")}:
          {String(hours).padStart(2, "0")}:
          {String(minutes).padStart(2, "0")}:
          {String(seconds).padStart(2, "0")}
      </span>
            {!running && <span className="text-xs text-emerald-600">ready</span>}
        </div>
    );
}
