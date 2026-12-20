// Apply only to migrated screen roots. Unset and every other value retain legacy styling.
export const uiV2Class = import.meta.env.VITE_UI_V2_ENABLED === "true" ? "rm-ui-v2" : undefined;
