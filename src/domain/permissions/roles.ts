export const roles = [
  "owner",
  "admin",
  "store_manager",
  "production_manager",
  "accountant",
  "quality_inspector",
  "viewer",
] as const;
export type Role = (typeof roles)[number];
export const roleNames: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  store_manager: "Store Manager",
  production_manager: "Production Manager",
  accountant: "Accountant",
  quality_inspector: "Quality Inspector",
  viewer: "Viewer",
};
export const can = {
  master: (role: Role) => ["owner", "admin"].includes(role),
  job: (role: Role) => ["owner", "admin", "production_manager"].includes(role),
  approve: (role: Role) => ["owner", "admin"].includes(role),
  movement: (role: Role) => ["owner", "admin", "store_manager"].includes(role),
  inspect: (role: Role) =>
    ["owner", "admin", "quality_inspector"].includes(role),
  finance: (role: Role) => ["owner", "admin", "accountant"].includes(role),
  review: (role: Role) =>
    [
      "owner",
      "admin",
      "production_manager",
      "accountant",
      "quality_inspector",
    ].includes(role),
};
