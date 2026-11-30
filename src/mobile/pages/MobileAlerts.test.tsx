import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MobileAlerts from "./MobileAlerts";
import { alertScope, readMobileAlertPreferences } from "../alerts/mobileAlerts";

vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ userId: "user-1", profileId: "character-1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
const push = vi.hoisted(() => ({
  fetch: vi.fn(), status: vi.fn(), enable: vi.fn(), update: vi.fn(), disable: vi.fn(),
}));
vi.mock("../alerts/mobilePush", () => ({
  supportsBackgroundPush: () => true,
  fetchBackgroundPushConfig: push.fetch,
  backgroundPushStatus: push.status,
  enableBackgroundPush: push.enable,
  updateBackgroundPush: push.update,
  disableBackgroundPush: push.disable,
}));

const permissionRequest = vi.fn();
const scope = alertScope("user-1", "character-1");

beforeEach(() => {
  localStorage.clear();
  permissionRequest.mockReset();
  Object.values(push).forEach((mock) => mock.mockReset());
  push.fetch.mockResolvedValue({ available: false, publicKey: null });
  push.status.mockResolvedValue(false);
  push.enable.mockResolvedValue(undefined);
  push.update.mockResolvedValue(undefined);
  push.disable.mockResolvedValue(undefined);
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

  it("requires a second explicit opt-in for closed-app notifications", async () => {
    push.fetch.mockResolvedValue({ available: true, publicKey: "test-public-key" });
    const user = userEvent.setup();
    render(<MemoryRouter><MobileAlerts /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Background alerts are off")).toBeInTheDocument());
    expect(push.enable).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Enable notifications" }));
    await user.click(await screen.findByRole("button", { name: "Enable background notifications" }));
    await waitFor(() => expect(push.enable).toHaveBeenCalledWith("character-1", expect.objectContaining({ enabled: true }), "test-public-key"));
    expect(screen.getByText("Background alerts are on")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Direct messages" }));
    await waitFor(() => expect(push.update).toHaveBeenCalledWith("character-1", expect.objectContaining({ messages: false })));
    await user.click(screen.getByRole("button", { name: "Turn off background notifications" }));
    await waitFor(() => expect(push.disable).toHaveBeenCalledWith("character-1"));
  });

  it("removes background opt-in when device alerts are switched off", async () => {
    push.fetch.mockResolvedValue({ available: true, publicKey: "test-public-key" });
    push.status.mockResolvedValue(true);
    const user = userEvent.setup();
    render(<MemoryRouter><MobileAlerts /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Enable notifications" }));
    await waitFor(() => expect(screen.getByText("Background alerts are on")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /Turn off alerts on this device/ }));
    await waitFor(() => expect(push.disable).toHaveBeenCalledWith("character-1"));
    expect(readMobileAlertPreferences(scope).enabled).toBe(false);
  });

  it("stops background alerts if preference sync fails", async () => {
    push.fetch.mockResolvedValue({ available: true, publicKey: "test-public-key" });
    push.status.mockResolvedValue(true);
    push.update.mockRejectedValue(new Error("unavailable"));
    const user = userEvent.setup();
    render(<MemoryRouter><MobileAlerts /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Background alerts are on")).toBeInTheDocument());
    await user.click(screen.getByRole("checkbox", { name: "Direct messages" }));
    await waitFor(() => expect(screen.getByText("Background alerts are off")).toBeInTheDocument());
  });
});
