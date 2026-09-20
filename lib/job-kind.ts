export const JOB_KINDS = ["ENGINEER", "PRODUCT", "PM", "OPS"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_KIND_BY_NAME: Record<string, JobKind> = {
  李沁烨: "PRODUCT",
  高世涵: "PRODUCT",
  阙和荣: "PM",
  张殿晶: "OPS",
};

export function jobKindFromName(name: string): JobKind | null {
  return JOB_KIND_BY_NAME[name] ?? null;
}

export function participatesInEstimate(kind: JobKind | null | undefined): boolean {
  return kind !== "PRODUCT" && kind !== "PM";
}

export function resolveJobKind(user: { name: string; jobKind?: JobKind | null }): JobKind {
  return user.jobKind ?? jobKindFromName(user.name) ?? "ENGINEER";
}

export function desiredJobKind(name: string, hasEffortTasks: boolean): JobKind | null {
  return jobKindFromName(name) ?? (hasEffortTasks ? "ENGINEER" : null);
}
