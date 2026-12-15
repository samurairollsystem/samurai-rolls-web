/** Roles del personal. En Supabase: tabla `user_roles` (un usuario puede tener varios)
 *  y se aplicarán con Row Level Security. */
export const STAFF_ROLES = ["admin", "cashier", "kitchen", "driver"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Administrador",
  cashier: "Vendedor / Caja",
  kitchen: "Cocina",
  driver: "Repartidor",
};
