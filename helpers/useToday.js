import { useEffect, useState } from 'react';
import { dayKey } from './format';

/** Now, every half minute: enough for "in 5 minutes", and a new day at midnight. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Today's key ("2026-12-16"); it changes by itself at midnight. */
export function useToday() {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(dayKey(new Date())), 30000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
