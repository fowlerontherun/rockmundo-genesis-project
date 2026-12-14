import { describe, expect, it, vi } from "vitest";
import { fetchRadioSingleSongIds } from "../../../../supabase/functions/update-music-charts/radioSingleScope";

function mockClient(pages: { data: { song_id: string }[] | null; error: unknown }[]) {
  let page = 0;
  const query = {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(async () => pages[page++]),
  };
  const from = vi.fn(() => query);
  return { query, from, client: { from } as unknown as Parameters<typeof fetchRadioSingleSongIds>[0] };
}

describe("chart radio single eligibility", () => {
  it("follows the single release foreign key, not the competing album link", async () => {
    const { client, query, from } = mockClient([{ data: [{ song_id: "single-song" }], error: null }]);
    expect(await fetchRadioSingleSongIds(client, ["single-song", "album-song"]))
      .toEqual(new Set(["single-song"]));
    expect(from).toHaveBeenCalledWith("release_songs");
    expect(query.select).toHaveBeenCalledWith(
      "song_id, release:releases!release_songs_release_id_fkey!inner(release_type)",
    );
    expect(query.eq).toHaveBeenCalledWith("release.release_type", "single");
    expect(query.in).toHaveBeenCalledWith("song_id", ["single-song", "album-song"]);
  });

  it("reads every page and deduplicates repeat release tracks", async () => {
    const { client, query } = mockClient([
      { data: Array.from({ length: 500 }, () => ({ song_id: "first" })), error: null },
      { data: [{ song_id: "last" }], error: null },
    ]);
    expect(await fetchRadioSingleSongIds(client, ["first", "last"]))
      .toEqual(new Set(["first", "last"]));
    expect(query.range.mock.calls).toEqual([[0, 499], [500, 999]]);
  });

  it("does not query when there are no eligible radio songs", async () => {
    const { client, from } = mockClient([]);
    expect(await fetchRadioSingleSongIds(client, [])).toEqual(new Set());
    expect(from).not.toHaveBeenCalled();
  });

  it("propagates failed lookups instead of publishing an incomplete chart", async () => {
    const failure = { code: "PGRST201", message: "Ambiguous relationship" };
    const { client } = mockClient([{ data: null, error: failure }]);
    await expect(fetchRadioSingleSongIds(client, ["song"])).rejects.toEqual(failure);
  });
});