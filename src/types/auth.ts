/** Roles del personal. Se reflejarán en Supabase (tabla `staff_profiles`)
 *  y se aplicarán con Row Level Security. */
export const STAFF_ROLES = ["admin", "cashier", "kitchen", "courier"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Administrador",
  cashier: "Cajero",
  kitchen: "Cocina",
  courier: "Repartidor",
};
