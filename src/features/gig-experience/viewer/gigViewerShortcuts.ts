export type GigViewerShortcut = "play" | "previous" | "next" | "camera" | "cinema" | "fullscreen";
export function resolveGigViewerShortcut(event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat" | "defaultPrevented">, interactiveTarget: boolean): GigViewerShortcut | null {
  if (interactiveTarget || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  switch (event.key.toLowerCase()) {
    case " ": case "k": return "play";
    case "arrowleft": return "previous";
    case "arrowright": return "next";
    case "c": return "camera";
    case "h": return "cinema";
    case "f": return "fullscreen";
    default: return null;
  }
}
