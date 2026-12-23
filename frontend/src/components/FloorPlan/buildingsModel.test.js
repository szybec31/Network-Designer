import { floorSize, levelLabel, locationOptions, nextLevel, sortFloors } from "./buildingsModel";

const t = (key, options) => `${key}${options ? `:${options.level}` : ""}`;

describe("buildingsModel", () => {
  it("nazywa kondygnacje i proponuje następną", () => {
    expect(levelLabel(0, t)).toBe("floorplan:level_ground");
    expect(levelLabel(2, t)).toBe("floorplan:level_above:2");
    expect(levelLabel(-1, t)).toBe("floorplan:level_below:-1");
    expect(nextLevel([])).toBe(0);
    expect(nextLevel([{ level: -1 }, { level: 1 }])).toBe(2);
  });

  it("sortuje piętra i liczy wymiary ze skali", () => {
    const floors = [{ floor_id: 3, level: 1 }, { floor_id: 5, level: -1 }, { floor_id: 4, level: 1 }];
    expect(sortFloors(floors).map((f) => f.floor_id)).toEqual([5, 3, 4]);
    expect(floorSize({ image_width: 1000, image_height: 500, scale: { px_per_m: 20 } })).toEqual({
      width: 50, height: 25, area: 1250,
    });
    expect(floorSize({ image_width: 1000, image_height: 500, scale: null })).toBeNull();
  });

  it("buduje listę lokalizacji budynek · piętro", () => {
    const buildings = [{ name: "A", floors: [{ floor_id: 2, level: 1, title: "Biura" }, { floor_id: 1, level: 0, title: "Parter" }] }];
    expect(locationOptions(buildings)).toEqual(["A", "A · Parter", "A · Biura"]);
  });
});
