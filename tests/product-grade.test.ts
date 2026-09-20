import { describe, it, expect } from "vitest";
import { compareByGrade, defaultGradeForName, sortByGrade } from "@/lib/product-grade";

describe("product grade", () => {
  it("maps known products and defaults the rest to C", () => {
    expect(defaultGradeForName("机械臂训练平台")).toBe("S");
    expect(defaultGradeForName("SenseCraft Voice")).toBe("A");
    expect(defaultGradeForName("Helium")).toBe("B");
    expect(defaultGradeForName("SenseCAP PaaS")).toBe("C");
  });

  it("sorts S before A before B before C, then listed names", () => {
    const names = sortByGrade([
      { name: "SenseCAP PaaS", grade: "C" },
      { name: "支付中心", grade: "S" },
      { name: "机械臂训练平台", grade: "S" },
      { name: "Helium", grade: "B" },
      { name: "SenseCraft Voice", grade: "A" },
    ]).map((x) => x.name);
    expect(names).toEqual([
      "机械臂训练平台",
      "支付中心",
      "SenseCraft Voice",
      "Helium",
      "SenseCAP PaaS",
    ]);
  });

  it("treats missing grade as C", () => {
    expect(compareByGrade({ name: "Z" }, { name: "Helium", grade: "B" })).toBeGreaterThan(0);
  });
});
