import { describe, expect, it } from "vitest";
import { computeDampedDragX, evaluateSwipeGesture } from "@/hooks/useModalSwipe";

describe("evaluateSwipeGesture", () => {
  it("rejects vertical or unlocked gestures", () => {
    expect(
      evaluateSwipeGesture({
        dx: -150,
        dy: 10,
        elapsedMs: 120,
        containerWidth: 390,
        axis: "vertical",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBeNull();

    expect(
      evaluateSwipeGesture({
        dx: -150,
        dy: 10,
        elapsedMs: 120,
        containerWidth: 390,
        axis: null,
        hasPrev: true,
        hasNext: true,
      }),
    ).toBeNull();
  });

  it("rejects short accidental brushes even when fast", () => {
    expect(
      evaluateSwipeGesture({
        dx: -45,
        dy: 2,
        elapsedMs: 40,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBeNull();

    expect(
      evaluateSwipeGesture({
        dx: 60,
        dy: 5,
        elapsedMs: 50,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBeNull();
  });

  it("accepts deliberate horizontal drags meeting distance threshold", () => {
    expect(
      evaluateSwipeGesture({
        dx: -110,
        dy: 12,
        elapsedMs: 450,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBe("next");

    expect(
      evaluateSwipeGesture({
        dx: 110,
        dy: -15,
        elapsedMs: 450,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBe("prev");
  });

  it("accepts fast deliberate horizontal flicks and rejects diagonal flicks", () => {
    expect(
      evaluateSwipeGesture({
        dx: -70,
        dy: 8,
        elapsedMs: 100,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBe("next");

    expect(
      evaluateSwipeGesture({
        dx: -70,
        dy: 40,
        elapsedMs: 100,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: true,
      }),
    ).toBeNull();
  });

  it("respects prev/next boundaries", () => {
    expect(
      evaluateSwipeGesture({
        dx: 140,
        dy: 0,
        elapsedMs: 200,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: false,
        hasNext: true,
      }),
    ).toBeNull();

    expect(
      evaluateSwipeGesture({
        dx: -140,
        dy: 0,
        elapsedMs: 200,
        containerWidth: 390,
        axis: "horizontal",
        hasPrev: true,
        hasNext: false,
      }),
    ).toBeNull();
  });
});

describe("computeDampedDragX", () => {
  it("tracks 1:1 when neighbor exists and applies rubber-band resistance at boundaries", () => {
    const allowed = computeDampedDragX(-100, true, true);
    const blocked = computeDampedDragX(-100, true, false);
    expect(allowed).toBe(-100);
    expect(blocked).toBe(-22);
    expect(Math.abs(allowed)).toBeGreaterThan(Math.abs(blocked));
    expect(computeDampedDragX(-400, true, false)).toBe(-56);
    expect(computeDampedDragX(600, true, true, 400)).toBe(400);
  });
});
