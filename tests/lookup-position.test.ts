import { expect, it } from "vitest";
import {
  clampLookupPosition,
  placeLookupPanel,
} from "../src/lib/lookup-position";

const viewport = { left: 0, top: 0, width: 1200, height: 800 };
const size = { width: 560, height: 300 };
it("centers above a selection when there is room, otherwise below", () => {
  expect(
    placeLookupPanel(
      { left: 650, top: 450, width: 100, height: 25 },
      size,
      viewport,
    ),
  ).toEqual({ left: 420, top: 138 });
  expect(
    placeLookupPanel(
      { left: 650, top: 80, width: 100, height: 25 },
      size,
      viewport,
    ),
  ).toEqual({ left: 420, top: 117 });
});
it("keeps panels inside the viewport at the transcript edges", () => {
  expect(
    placeLookupPanel(
      { left: 1160, top: 760, width: 30, height: 25 },
      size,
      viewport,
    ),
  ).toEqual({ left: 628, top: 448 });
  expect(
    placeLookupPanel(
      { left: 0, top: 0, width: 10, height: 20 },
      size,
      viewport,
    ),
  ).toEqual({ left: 12, top: 32 });
  expect(
    clampLookupPosition({ left: -500, top: 1200 }, size, viewport),
  ).toEqual({ left: 12, top: 488 });
});
it("respects visual viewport offsets and small screens when neither side fits", () => {
  const mobile = { left: 20, top: 150, width: 390, height: 400 };
  expect(
    placeLookupPanel(
      { left: 70, top: 310, width: 80, height: 25 },
      { width: 366, height: 376 },
      mobile,
    ),
  ).toEqual({ left: 32, top: 162 });
  expect(placeLookupPanel(null, size, viewport)).toEqual({
    left: 320,
    top: 250,
  });
});
