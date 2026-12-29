import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getDayRefreshDelay, getLocalWeekday } from '@/features/programs/schedule';

export function useCurrentWeekday() {
  const [today, setToday] = useState(getLocalWeekday);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setToday(getLocalWeekday(now));
      timer = setTimeout(refresh, getDayRefreshDelay(now));
    }
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
