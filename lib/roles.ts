export type Role = "GUEST" | "MEMBER" | "ADMIN" | "OWNER";

export const ROLES: Role[] = ["GUEST", "MEMBER", "ADMIN", "OWNER"];

export const ROLE_RANK: Record<Role, number> = { GUEST: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };
