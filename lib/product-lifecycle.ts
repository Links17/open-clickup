export const PRODUCT_LIFECYCLES = ["PLANNING", "ACTIVE", "MAINTENANCE", "STALLED"] as const;
export type ProductLifecycle = (typeof PRODUCT_LIFECYCLES)[number];

export const LIFECYCLE_LABELS: Record<ProductLifecycle, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  MAINTENANCE: "Maintenance",
  STALLED: "Stalled",
};

export const LIFECYCLE_COLORS: Record<ProductLifecycle, string> = {
  PLANNING: "#87909e",
  ACTIVE: "#6bc950",
  MAINTENANCE: "#5b9fff",
  STALLED: "#ff7800",
};

export function isProductLifecycle(value: unknown): value is ProductLifecycle {
  return typeof value === "string" && PRODUCT_LIFECYCLES.includes(value as ProductLifecycle);
}

export function normalizeProductLifecycle(value: unknown): ProductLifecycle {
  return isProductLifecycle(value) ? value : "ACTIVE";
}

export function defaultLifecycleForName(_name: string): ProductLifecycle {
  return "PLANNING";
}
