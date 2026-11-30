import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MobileAlerts from "./MobileAlerts";
import { alertScope, readMobileAlertPreferences } from "../alerts/mobileAlerts";

vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "user-1", profileId: "character-1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const permissionRequest = vi.fn();
const scope = alertScope("user-1", "character-1");

beforeEach(() => {
  localStorage.clear();
  permissionRequest.mockReset();
  permissionRequest.mockImplementation(async () => {
    (Notification as unknown as { permission: string }).permission = "granted";
    return "granted";
  });
  vi.stubGlobal("Notification", { permission: "default", requestPermission: permissionRequest });
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({ showNotification: vi.fn() }) } });
});

describe("mobile notification settings", () => {
  it("requests permission only after a deliberate user action and saves opt-in", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><MobileAlerts /></MemoryRouter>);
    expect(permissionRequest).not.toHaveBeenCalled();
    expect(readMobileAlertPreferences(scope).enabled).toBe(false);
    await user.click(screen.getByRole("button", { name: "Enable notifications" }));
    await waitFor(() => expect(readMobileAlertPreferences(scope).enabled).toBe(true));
    expect(permissionRequest).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("checkbox", { name: "Direct messages" }));
    expect(readMobileAlertPreferences(scope).messages).toBe(false);
    await user.click(screen.getByRole("button", { name: /Turn off alerts/ }));
    expect(readMobileAlertPreferences(scope).enabled).toBe(false);
  });

  it("keeps alerts off when permission is refused", async () => {
    permissionRequest.mockResolvedValue("denied");
    const user = userEvent.setup();
    render(<MemoryRouter><MobileAlerts /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Enable notifications" }));
    await waitFor(() => expect(permissionRequest).toHaveBeenCalledOnce());
    expect(readMobileAlertPreferences(scope).enabled).toBe(false);
  });
});
