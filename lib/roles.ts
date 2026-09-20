export type Role = "GUEST" | "MEMBER" | "ADMIN" | "OWNER";

export const ROLES: Role[] = ["GUEST", "MEMBER", "ADMIN", "OWNER"];

export const ROLE_RANK: Record<Role, number> = { GUEST: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };

/** ADMIN and OWNER can see every member's hours. */
export function isHoursLead(role: string | undefined | null): boolean {
  if (!role || !(role in ROLE_RANK)) return false;
  return ROLE_RANK[role as Role] >= ROLE_RANK.ADMIN;
}
