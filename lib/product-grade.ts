export const PRODUCT_GRADES = ["S", "A", "B", "C"] as const;
export type ProductGrade = (typeof PRODUCT_GRADES)[number];

export const GRADE_RANK: Record<ProductGrade, number> = {
  S: 0,
  A: 1,
  B: 2,
  C: 3,
};

export const GRADE_COLORS: Record<ProductGrade, string> = {
  S: "#e5484d",
  A: "#ff7800",
  B: "#5b9fff",
  C: "#87909e",
};

/** Seed mapping by product / space name. Unlisted products default to C. */
export const DEFAULT_PRODUCT_GRADES: Record<string, ProductGrade> = {
  机械臂训练平台: "S",
  "SenseCraft Vibe Coding": "S",
  "SenseCraft HMI": "S",
  运维: "S",
  用户中心: "S",
  计量中心: "S",
  支付中心: "S",
  "SenseCraft Voice": "A",
  MeshMSG: "B",
  Helium: "B",
  设备管理平台: "B",
};

const NAME_ORDER = [
  "机械臂训练平台",
  "SenseCraft Vibe Coding",
  "SenseCraft HMI",
  "运维",
  "用户中心",
  "计量中心",
  "支付中心",
  "SenseCraft Voice",
  "MeshMSG",
  "Helium",
  "设备管理平台",
];

export function isProductGrade(value: unknown): value is ProductGrade {
  return typeof value === "string" && PRODUCT_GRADES.includes(value as ProductGrade);
}

export function normalizeProductGrade(value: unknown): ProductGrade {
  return isProductGrade(value) ? value : "C";
}

export function defaultGradeForName(name: string): ProductGrade {
  return DEFAULT_PRODUCT_GRADES[name] ?? "C";
}

export function compareByGrade(
  a: { name: string; grade?: ProductGrade | string | null },
  b: { name: string; grade?: ProductGrade | string | null },
): number {
  const ga = GRADE_RANK[normalizeProductGrade(a.grade)];
  const gb = GRADE_RANK[normalizeProductGrade(b.grade)];
  if (ga !== gb) return ga - gb;
  const ia = NAME_ORDER.indexOf(a.name);
  const ib = NAME_ORDER.indexOf(b.name);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  return a.name.localeCompare(b.name, "zh");
}

export function sortByGrade<T extends { name: string; grade?: ProductGrade | string | null }>(items: T[]): T[] {
  return [...items].sort(compareByGrade);
}
