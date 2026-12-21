/** A pinch zoom must not be interpreted as an on-screen keyboard. */
export function visibleViewport(layoutHeight: number, visualHeight: number|undefined, scale: number|undefined, editable: boolean) {
 const layout = Number.isFinite(layoutHeight) && layoutHeight > 0 ? layoutHeight : 1;
 const unzoomed = scale == null || Math.abs(scale - 1) < 0.01;
 const height = unzoomed && typeof visualHeight === "number" && Number.isFinite(visualHeight) && visualHeight > 0 ? Math.min(layout,visualHeight) : layout;
 return {height:Math.floor(height),keyboard:editable && unzoomed && layout-height >= 120};
}
