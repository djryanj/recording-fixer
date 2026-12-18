/**
 * WebView2 only delivers a touchpad pinch to the page (as Ctrl+wheel) when its pinch-zoom setting is
 * on, and that same setting lets Ctrl+wheel and Ctrl +/-/0 zoom the whole window. The app has its own
 * zoom (the timeline), so cancel the browser's here and leave the events to the app's handlers.
 */
export function blockPageZoom(target: Window = window): () => void {
  const onWheel = (e: WheelEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.cancelable) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
  };
  target.addEventListener('wheel', onWheel, { passive: false });
  target.addEventListener('keydown', onKey);
  return () => {
    target.removeEventListener('wheel', onWheel);
    target.removeEventListener('keydown', onKey);
  };
}
