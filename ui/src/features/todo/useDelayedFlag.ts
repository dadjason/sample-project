import { useEffect, useState } from "react";

// Returns true only if `active` stays true for at least `delayMs`, so
// brief operations don't flash a loading indicator.
export default function useDelayedFlag(active: boolean, delayMs = 300): boolean {
    const [delayed, setDelayed] = useState(false);

    useEffect(() => {
        if (!active) {
            return;
        }
        const timer = setTimeout(() => setDelayed(true), delayMs);
        return () => {
            clearTimeout(timer);
            setDelayed(false);
        };
    }, [active, delayMs]);

    return active && delayed;
}
