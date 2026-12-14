/**
 * DATOS DE DEMOSTRACIÓN
 * ---------------------------------------------------------------
 * Contenido ficticio para maquetar la tienda. No representa precios
 * ni productos reales y nunca debe usarse para registrar ventas.
 * Se reemplazará por las tablas `categories`, `products` y
 * `promotions` de Supabase en la fase de Catálogo.
 */
import { currencyConfig } from "@/config/currency";
import type { Category, Money, Product, Promotion } from "@/types/catalog";

/** Genera un precio demo en ambas monedas a partir de USD. */
const demoPrice = (usd: number): Money => ({
  usdCents: Math.round(usd * 100),
  vesCents: Math.round(usd * currencyConfig.demoReferenceRate * 100),
});

export const demoCategories: Category[] = [
  { id: "cat-rolls", slug: "rolls", name: "Rolls", description: "Uramaki y makis de 10 piezas.", sortOrder: 1 },
  { id: "cat-tempura", slug: "tempura", name: "Rolls tempura", description: "Empanizados y fritos al momento.", sortOrder: 2 },
  { id: "cat-sashimi", slug: "sashimi-nigiri", name: "Sashimi y nigiri", description: "Cortes de pescado sin arroz o sobre arroz.", sortOrder: 3 },
  { id: "cat-combos", slug: "combos", name: "Combos", description: "Surtidos para compartir.", sortOrder: 4 },
  { id: "cat-entradas", slug: "entradas", name: "Entradas", description: "Para abrir el apetito.", sortOrder: 5 },
  { id: "cat-bebidas", slug: "bebidas", name: "Bebidas", description: "Frías y calientes.", sortOrder: 6 },
];

export const demoProducts: Product[] = [
  {
    id: "p-acevichado", slug: "acevichado-roll", categoryId: "cat-rolls", kind: "item",
    name: "Acevichado roll", description: "Langostino empanizado y aguacate, cubierto de pescado blanco con salsa acevichada.",
    pieces: 10, price: demoPrice(11), tags: ["Picante suave"], isAvailable: true, isFeatured: true,
  },
  {
    id: "p-philadelphia", slug: "philadelphia-roll", categoryId: "cat-rolls", kind: "item",
    name: "Philadelphia roll", description: "Salmón, queso crema y cebollín, envuelto en ajonjolí tostado.",
    pieces: 10, price: demoPrice(9.5), tags: [], isAvailable: true, isFeatured: true,
  },
  {
    id: "p-dragon", slug: "dragon-roll", categoryId: "cat-rolls", kind: "item",
    name: "Dragon roll", description: "Anguila glaseada y pepino, cubierto de láminas de aguacate y salsa unagi.",
    pieces: 10, price: demoPrice(13), tags: [], isAvailable: true, isFeatured: false,
  },
  {
    id: "p-ebi-furai", slug: "ebi-furai-roll", categoryId: "cat-tempura", kind: "item",
    name: "Ebi furai roll", description: "Langostino tempura, queso crema y plátano maduro, frito en panko.",
    pieces: 10, price: demoPrice(10), compareAtPrice: demoPrice(12), tags: ["Promo"], isAvailable: true, isFeatured: true,
  },
  {
    id: "p-hot-salmon", slug: "hot-salmon-roll", categoryId: "cat-tempura", kind: "item",
    name: "Hot salmon roll", description: "Salmón y queso crema en tempura, con salsa de anguila y togarashi.",
    pieces: 10, price: demoPrice(10.5), tags: [], isAvailable: false, isFeatured: false,
  },
  {
    id: "p-sashimi-mix", slug: "sashimi-mixto", categoryId: "cat-sashimi", kind: "item",
    name: "Sashimi mixto", description: "Doce cortes de salmón, atún y pescado blanco del día.",
    pieces: 12, price: demoPrice(16), tags: [], isAvailable: true, isFeatured: false,
  },
  {
    id: "p-nigiri-salmon", slug: "nigiri-salmon", categoryId: "cat-sashimi", kind: "item",
    name: "Nigiri de salmón", description: "Dos piezas de salmón sobre arroz avinagrado.",
    pieces: 2, price: demoPrice(4.5), tags: [], isAvailable: true, isFeatured: false,
  },
  {
    id: "p-combo-duo", slug: "combo-duo", categoryId: "cat-combos", kind: "combo",
    name: "Combo dúo", description: "Dos rolls a elección de la casa y una entrada para compartir entre dos.",
    pieces: 24, price: demoPrice(22), compareAtPrice: demoPrice(26), tags: ["Promo"], isAvailable: true, isFeatured: true,
    includes: [{ productId: "p-philadelphia", quantity: 1 }, { productId: "p-acevichado", quantity: 1 }, { productId: "p-gyozas", quantity: 1 }],
  },
  {
    id: "p-combo-familiar", slug: "combo-familiar", categoryId: "cat-combos", kind: "combo",
    name: "Combo familiar", description: "Cuatro rolls, sashimi mixto y dos bebidas. Para cuatro personas.",
    pieces: 52, price: demoPrice(48), tags: [], isAvailable: true, isFeatured: false,
    includes: [{ productId: "p-sashimi-mix", quantity: 1 }, { productId: "p-dragon", quantity: 2 }, { productId: "p-philadelphia", quantity: 2 }],
  },
  {
    id: "p-gyozas", slug: "gyozas", categoryId: "cat-entradas", kind: "item",
    name: "Gyozas de cerdo", description: "Seis empanadillas a la plancha con salsa ponzu.",
    pieces: 6, price: demoPrice(6), tags: [], isAvailable: true, isFeatured: false,
  },
  {
    id: "p-edamame", slug: "edamame", categoryId: "cat-entradas", kind: "item",
    name: "Edamame", description: "Vainas de soya al vapor con sal marina.",
    price: demoPrice(4), tags: ["Vegetariano"], isAvailable: true, isFeatured: false,
  },
  {
    id: "p-te-verde", slug: "te-verde-frio", categoryId: "cat-bebidas", kind: "item",
    name: "Té verde frío", description: "Infusión de té verde, 500 ml.",
    price: demoPrice(2.5), tags: [], isAvailable: true, isFeatured: false,
  },
];

export const demoPromotions: Promotion[] = [
  {
    id: "promo-martes", slug: "martes-de-tempura", title: "Martes de tempura",
    description: "Los rolls tempura seleccionados con precio especial todos los martes.",
    productIds: ["p-ebi-furai"], startsAt: "2026-01-01", endsAt: "2027-12-31",
  },
  {
    id: "promo-duo", slug: "combo-duo", title: "Combo dúo a precio de lanzamiento",
    description: "Dos rolls y gyozas para compartir, por tiempo limitado.",
    productIds: ["p-combo-duo"], startsAt: "2026-01-01", endsAt: "2027-12-31",
  },
];
