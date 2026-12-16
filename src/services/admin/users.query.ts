import { STAFF_ROLES, type StaffRole } from "@/types/auth";

/**
 * Tipos y funciones puras de la lista de usuarios (sin acceso a datos):
 * se usan en el servidor y se prueban en tests/users-query.test.mjs.
 */
export type StaffUser = {
  id: string;
  email: string;
  fullName: string;
  roles: StaffRole[];
  active: boolean;
  lastSignInAt: string | null;
  createdAt: string;
};

// --- Búsqueda, filtros y paginación (funciones puras) -----------------------

export type StaffRoleFilter = StaffRole | "sin-rol" | "";
export type StaffStatusFilter = "activos" | "desactivados" | "";
export type StaffQuery = { q: string; rol: StaffRoleFilter; estado: StaffStatusFilter; pagina: number };

export const STAFF_PAGE_SIZE = 20;

/** Lee y sanea los parámetros de la URL (?q=&rol=&estado=&pagina=). */
export function parseStaffQuery(params: Record<string, string | string[] | undefined>): StaffQuery {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const rol = one(params.rol);
  const estado = one(params.estado);
  const pagina = Number.parseInt(one(params.pagina), 10);
  return {
    q: one(params.q).trim().slice(0, 100),
    rol: rol === "sin-rol" || (STAFF_ROLES as readonly string[]).includes(rol) ? (rol as StaffRoleFilter) : "",
    estado: estado === "activos" || estado === "desactivados" ? estado : "",
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
  };
}

const fold = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Filtra por nombre/correo, rol y estado; devuelve la página pedida. O(n). */
export function filterStaffUsers(users: StaffUser[], query: StaffQuery) {
  const terms = fold(query.q).split(/\s+/).filter(Boolean);
  const matches = users.filter((u) => {
    if (query.estado === "activos" && !u.active) return false;
    if (query.estado === "desactivados" && u.active) return false;
    if (query.rol === "sin-rol" && u.roles.length > 0) return false;
    if (query.rol && query.rol !== "sin-rol" && !u.roles.includes(query.rol)) return false;
    if (terms.length === 0) return true;
    const haystack = fold(`${u.fullName} ${u.email}`);
    return terms.every((t) => haystack.includes(t));
  });
  const pages = Math.max(1, Math.ceil(matches.length / STAFF_PAGE_SIZE));
  const page = Math.min(query.pagina, pages);
  return { total: matches.length, page, pages, items: matches.slice((page - 1) * STAFF_PAGE_SIZE, page * STAFF_PAGE_SIZE) };
}
