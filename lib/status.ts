/** Workflow types that mean the work is finished. */
export function isCompleteType(type: string | null | undefined) {
  return type === "DONE" || type === "CLOSED";
}
