export type Role = "GUEST" | "MEMBER" | "ADMIN" | "OWNER";

export const ROLES: Role[] = ["GUEST", "MEMBER", "ADMIN", "OWNER"];

export const ROLE_RANK: Record<Role, number> = { GUEST: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };

/** ADMIN and OWNER see the team-hours block on Home. The /hours page is visible to everyone. */
export function isHoursLead(role: string | undefined | null): boolean {
  if (!role || !(role in ROLE_RANK)) return false;
  return ROLE_RANK[role as Role] >= ROLE_RANK.ADMIN;
}
