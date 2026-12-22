import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it } from "vitest";
import { useSectionTab } from "./useSectionTab";

it.each(["tab", "section"])("validates %s and preserves unrelated and repeated parameters", (key) => {
  const other = key === "tab" ? "section" : "tab";
  const preserved = `?${other}=holding&id=a&id=b`;
  const { result } = renderHook(() => {
    const [tab, select] = useSectionTab<string>("all", ["all", "reports"], key);
    return { tab, select, search: useLocation().search };
  }, {
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={[`/companies${preserved}&${key}=invalid`]}>{children}</MemoryRouter>
    ),
  });

  expect(result.current.tab).toBe("all");
  act(() => result.current.select("reports"));
  expect(result.current.search).toBe(`${preserved}&${key}=reports`);
  act(() => result.current.select("invalid"));
  expect(result.current.tab).toBe("reports");
  act(() => result.current.select("all"));
  expect(result.current.search).toBe(preserved);
});
