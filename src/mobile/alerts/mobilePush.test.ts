import { describe, expect, it } from "vitest";
import { decodeVapidPublicKey, pushPreferences } from "./mobilePush";
import { defaultMobileAlertPreferences } from "./mobileAlerts";

describe("background companion push configuration", () => {
  it("decodes a valid URL-safe uncompressed P-256 public key", () => {
    const publicBytes = new Uint8Array(65);
    publicBytes[0] = 4;
    for (let index = 1; index < publicBytes.length; index++) publicBytes[index] = index * 3;
    const key = btoa(String.fromCharCode(...publicBytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(new Uint8Array(decodeVapidPublicKey(key))).toEqual(publicBytes);
  });

  it("rejects invalid browser application-server keys", () => {
    expect(() => decodeVapidPublicKey("not-a-key")).toThrow("Invalid push server public key");
    expect(() => decodeVapidPublicKey(btoa("x".repeat(65)))).toThrow("Invalid push server public key");
  });

  it("transmits only category and quiet-hour settings with device timezone", () => {
    const result = pushPreferences({ ...defaultMobileAlertPreferences,
      enabled: true, messages: false, quietHours: true, quietStart: "23:00", quietEnd: "07:00" }, "Europe/London");
    expect(result).toEqual({
      messages: false, activities: true, learning: true,
      quietHours: true, quietStart: "23:00", quietEnd: "07:00", timezone: "Europe/London",
    });
    expect(result).not.toHaveProperty("enabled");
  });
});
