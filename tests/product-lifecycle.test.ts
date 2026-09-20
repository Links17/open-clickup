import { describe, expect, it } from "vitest";
import {
  LIFECYCLE_LABELS,
  defaultLifecycleForName,
  isProductLifecycle,
  normalizeProductLifecycle,
} from "@/lib/product-lifecycle";

describe("product lifecycle", () => {
  it("accepts Planning / Active / Maintenance / Stalled", () => {
    expect(isProductLifecycle("PLANNING")).toBe(true);
    expect(isProductLifecycle("ACTIVE")).toBe(true);
    expect(isProductLifecycle("MAINTENANCE")).toBe(true);
    expect(isProductLifecycle("STALLED")).toBe(true);
    expect(isProductLifecycle("进行")).toBe(false);
    expect(normalizeProductLifecycle("nope")).toBe("ACTIVE");
  });

  it("shows English labels", () => {
    expect(LIFECYCLE_LABELS.PLANNING).toBe("Planning");
    expect(LIFECYCLE_LABELS.ACTIVE).toBe("Active");
    expect(LIFECYCLE_LABELS.MAINTENANCE).toBe("Maintenance");
    expect(LIFECYCLE_LABELS.STALLED).toBe("Stalled");
  });

  it("defaults new unnamed products to Planning", () => {
    expect(defaultLifecycleForName("New Thing")).toBe("PLANNING");
  });
});
