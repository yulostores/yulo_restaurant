import { describe, expect, it } from "vitest";
import { isSoldByWeight, parseWeightInput, weightLabel, weightPrice } from "./weight";

describe("weight pricing", () => {
  it("labels grams and kilos", () => {
    expect([1000, 1500, 500, 100].map(weightLabel)).toEqual(["1 kg", "1.5 kg", "500 g", "100 g"]);
  });
  it("prices each weight from the 1 kg price, nearest rupee, at least ₹1", () => {
    expect([1000, 500, 250, 100].map((g) => weightPrice(850, g))).toEqual([850, 425, 213, 85]);
    expect(weightPrice(5, 10)).toBe(1);
  });
  it("reads typed weights in g or kg", () => {
    expect(parseWeightInput("750", "g")).toEqual({ grams: 750 });
    expect(parseWeightInput("1.5", "kg")).toEqual({ grams: 1500 });
    expect(parseWeightInput("5", "g").error).toMatch(/Between 10 g/);
    expect(parseWeightInput("", "g").error).toMatch(/Enter a weight/);
    expect(parseWeightInput("0.0005", "kg").error).toMatch(/whole grams/);
  });
  it("knows a dish sold by weight", () => {
    expect(isSoldByWeight({ weightOptions: [500] })).toBe(true);
    expect(isSoldByWeight({ weightOptions: [] })).toBe(false);
    expect(isSoldByWeight({})).toBe(false);
  });
});
