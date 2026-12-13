import { useEffect, useState } from 'react';

/** True on short windows (e.g. 1366×768 laptops), so experiments can draw smaller charts and still fit without scrolling. */
export function useCompact(maxHeight = 820): boolean {
  const get = () => typeof window !== 'undefined' && window.innerHeight < maxHeight;
  const [compact, setCompact] = useState(get);
  useEffect(() => {
    const on = () => setCompact(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxHeight]);
  return compact;
}
