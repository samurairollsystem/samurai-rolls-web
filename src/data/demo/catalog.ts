/**
 * DATOS DE DEMOSTRACIÓN — solo mientras Supabase no esté conectado.
 * ---------------------------------------------------------------
 * Contenido ficticio, sin fotografías. Nunca se usa para registrar
 * ventas. Con Supabase conectado, el catálogo sale de la base de datos.
 */
import type { Category, Money, Product, Promotion } from "@/types/catalog";

const DEMO_RATE = 250; // Bs. por USD, ficticio
const demoPrice = (usd: number): Money => ({
  usdCents: Math.round(usd * 100),
  vesCents: Math.round(usd * DEMO_RATE * 100),
});

export const demoCategories: Category[] = [
  { id: "cat-rolls", slug: "rolls", name: "Rolls", description: "Uramaki y makis de 10 piezas.", sortOrder: 1 },
  { id: "cat-tempura", slug: "tempura", name: "Rolls tempura", description: "Empanizados y fritos al momento.", sortOrder: 2 },
  { id: "cat-sashimi", slug: "sashimi-nigiri", name: "Sashimi y nigiri", description: "Cortes de pescado sin arroz o sobre arroz.", sortOrder: 3 },
  { id: "cat-combos", slug: "combos", name: "Combos", description: "Surtidos para compartir.", sortOrder: 4 },
  { id: "cat-entradas", slug: "entradas", name: "Entradas", description: "Para abrir el apetito.", sortOrder: 5 },
  { id: "cat-bebidas", slug: "bebidas", name: "Bebidas", description: "Frías y calientes.", sortOrder: 6 },
];

type DemoInput = Omit<Product, "images" | "isAvailable" | "isFeatured" | "tags" | "ingredients"> &
  Partial<Pick<Product, "isAvailable" | "isFeatured" | "tags" | "ingredients">>;

const p = (input: DemoInput): Product => ({
  images: [],
  ingredients: [],
  tags: [],
  isAvailable: true,
  isFeatured: false,
  ...input,
});

export const demoProducts: Product[] = [
  p({ id: "p-acevichado", slug: "acevichado-roll", categoryId: "cat-rolls", kind: "item", name: "Acevichado roll",
    description: "Producto de demostración.", ingredients: ["langostino empanizado", "aguacate", "pescado blanco", "salsa acevichada"],
    pieces: 10, price: demoPrice(11), tags: ["Popular"], isFeatured: true }),
  p({ id: "p-philadelphia", slug: "philadelphia-roll", categoryId: "cat-rolls", kind: "item", name: "Philadelphia roll",
    description: "Producto de demostración.", ingredients: ["salmón", "queso crema", "cebollín", "ajonjolí"],
    pieces: 10, price: demoPrice(9.5), isFeatured: true }),
  p({ id: "p-dragon", slug: "dragon-roll", categoryId: "cat-rolls", kind: "item", name: "Dragon roll",
    description: "Producto de demostración.", ingredients: ["anguila", "pepino", "aguacate", "salsa unagi"],
    pieces: 10, price: demoPrice(13) }),
  p({ id: "p-ebi-furai", slug: "ebi-furai-roll", categoryId: "cat-tempura", kind: "item", name: "Ebi furai roll",
    description: "Producto de demostración.", ingredients: ["langostino tempura", "queso crema", "plátano maduro", "panko"],
    pieces: 10, price: demoPrice(10), compareAtPrice: demoPrice(12), tags: ["Promo"], isFeatured: true }),
  p({ id: "p-hot-salmon", slug: "hot-salmon-roll", categoryId: "cat-tempura", kind: "item", name: "Hot salmon roll",
    description: "Producto de demostración.", ingredients: ["salmón", "queso crema", "salsa de anguila", "togarashi"],
    pieces: 10, price: demoPrice(10.5), isAvailable: false }),
  p({ id: "p-sashimi-mix", slug: "sashimi-mixto", categoryId: "cat-sashimi", kind: "item", name: "Sashimi mixto",
    description: "Producto de demostración.", ingredients: ["salmón", "atún", "pescado blanco"], pieces: 12, price: demoPrice(16) }),
  p({ id: "p-nigiri-salmon", slug: "nigiri-salmon", categoryId: "cat-sashimi", kind: "item", name: "Nigiri de salmón",
    description: "Producto de demostración.", ingredients: ["salmón", "arroz"], pieces: 2, price: demoPrice(4.5) }),
  p({ id: "p-combo-duo", slug: "combo-duo", categoryId: "cat-combos", kind: "combo", name: "Combo dúo",
    description: "Producto de demostración.", pieces: 24, price: demoPrice(22), compareAtPrice: demoPrice(26), tags: ["Promo"], isFeatured: true,
    includes: [{ productId: "p-philadelphia", quantity: 1 }, { productId: "p-acevichado", quantity: 1 }, { productId: "p-gyozas", quantity: 1 }] }),
  p({ id: "p-combo-familiar", slug: "combo-familiar", categoryId: "cat-combos", kind: "combo", name: "Combo familiar",
    description: "Producto de demostración.", pieces: 52, price: demoPrice(48),
    includes: [{ productId: "p-sashimi-mix", quantity: 1 }, { productId: "p-dragon", quantity: 2 }, { productId: "p-philadelphia", quantity: 2 }] }),
  p({ id: "p-gyozas", slug: "gyozas", categoryId: "cat-entradas", kind: "item", name: "Gyozas",
    description: "Producto de demostración.", ingredients: ["cerdo", "salsa ponzu"], pieces: 6, price: demoPrice(6) }),
  p({ id: "p-edamame", slug: "edamame", categoryId: "cat-entradas", kind: "item", name: "Edamame",
    description: "Producto de demostración.", ingredients: ["soya", "sal marina"], price: demoPrice(4), tags: ["Vegetariano"] }),
  p({ id: "p-te-verde", slug: "te-verde-frio", categoryId: "cat-bebidas", kind: "item", name: "Té verde frío",
    description: "Producto de demostración.", price: demoPrice(2.5) }),
];

export const demoPromotions: Promotion[] = [
  { id: "promo-martes", slug: "martes-de-tempura", title: "Martes de tempura",
    description: "Promoción de demostración.", productIds: ["p-ebi-furai"] },
  { id: "promo-duo", slug: "combo-duo", title: "Combo dúo",
    description: "Promoción de demostración.", productIds: ["p-combo-duo"] },
];
