import { useCallback, useEffect, useRef, useState } from 'react';

export function useFullscreenContainer<T extends HTMLElement>() {
  const containerRef = useRef<T>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cssFullscreen, setCssFullscreen] = useState(false);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsFullscreen(cssFullscreen || document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    syncFullscreenState();
    return () => document.removeEventListener('fullscreenchange', syncFullscreenState);
  }, [cssFullscreen]);

  useEffect(() => {
    if (!cssFullscreen) return;
    const exitWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCssFullscreen(false);
    };
    window.addEventListener('keydown', exitWithEscape);
    return () => window.removeEventListener('keydown', exitWithEscape);
  }, [cssFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (document.fullscreenElement === container && container) {
      try {
        await document.exitFullscreen();
      } catch {
        setCssFullscreen(true);
        setIsFullscreen(true);
      }
      return;
    }
    if (cssFullscreen) {
      setCssFullscreen(false);
      setIsFullscreen(false);
      return;
    }
    if (!container) return;
    if (typeof container.requestFullscreen === 'function') {
      try {
        await container.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fall back to a viewport-filling layout in embedded webviews that deny native fullscreen.
      }
    }
    setCssFullscreen(true);
    setIsFullscreen(true);
  }, [cssFullscreen]);

  return { containerRef, isFullscreen, toggleFullscreen, cssFullscreen };
}
