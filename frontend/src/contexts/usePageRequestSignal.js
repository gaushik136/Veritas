import { useEffect, useRef } from 'react';

export function usePageRequestSignal() {
  const controller = useRef(null);

  useEffect(() => () => {
    controller.current?.abort();
    controller.current = null;
  }, []);

  return () => {
    controller.current ??= new AbortController();
    return controller.current.signal;
  };
}
