import { useState, useEffect, useRef } from 'react';

export function useRSSI() {
  const [rssi, setRSSI] = useState(-55);
  const baseRef = useRef(-55);

  useEffect(() => {
    const tick = setInterval(() => {
      const fluctuation = (Math.random() - 0.5) * 10;
      const next = Math.round(baseRef.current + fluctuation);
      setRSSI(Math.max(-95, Math.min(-25, next)));
    }, 800);

    const drift = setInterval(() => {
      baseRef.current = -45 - Math.random() * 45;
    }, 12000);

    return () => {
      clearInterval(tick);
      clearInterval(drift);
    };
  }, []);

  return { rssi, isSimulated: true };
}
