"use client";

import { useSyncExternalStore } from "react";
import type { CurrencyCode } from "@/config/currency";

/**
 * Carrito del navegador (localStorage). Solo guarda QUÉ y CUÁNTO: los
 * precios siempre se leen del catálogo y el total final lo calcula la base
 * de datos al crear el pedido.
 */
export type CartLine = { productId: string; quantity: number; notes: string };
export type CartState = { lines: CartLine[]; currency: CurrencyCode | null };

const KEY = "samurai-cart-v1";
const EMPTY: CartState = { lines: [], currency: null };
const MAX_QTY = 99;
const MAX_LINES = 50;

let state: CartState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (parsed && Array.isArray(parsed.lines)) {
      state = {
        currency: parsed.currency === "USD" || parsed.currency === "VES" ? parsed.currency : null,
        lines: parsed.lines
          .filter((l: unknown): l is CartLine => !!l && typeof (l as CartLine).productId === "string")
          .map((l: CartLine) => ({
            productId: l.productId,
            quantity: Math.min(MAX_QTY, Math.max(1, Math.trunc(Number(l.quantity) || 1))),
            notes: typeof l.notes === "string" ? l.notes.slice(0, 200) : "",
          }))
          .slice(0, MAX_LINES),
      };
    }
  } catch {
    // Almacenamiento no disponible o dañado: se empieza vacío.
  }
}

function set(next: CartState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Modo privado sin almacenamiento: el carrito vive en memoria.
  }
  listeners.forEach((l) => l());
}

// Sincroniza entre pestañas abiertas
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCart(): CartState {
  return useSyncExternalStore(
    subscribe,
    () => {
      load();
      return state;
    },
    () => EMPTY,
  );
}

export function useCartCount(): number {
  return useCart().lines.reduce((sum, l) => sum + l.quantity, 0);
}

export const cart = {
  add(productId: string, quantity = 1) {
    load();
    const existing = state.lines.find((l) => l.productId === productId);
    const lines = existing
      ? state.lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l))
      : [...state.lines, { productId, quantity: Math.min(MAX_QTY, quantity), notes: "" }].slice(0, MAX_LINES);
    set({ ...state, lines });
  },
  setQuantity(productId: string, quantity: number) {
    load();
    const q = Math.trunc(quantity);
    set({
      ...state,
      lines: q <= 0 ? state.lines.filter((l) => l.productId !== productId) : state.lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(MAX_QTY, q) } : l)),
    });
  },
  setNotes(productId: string, notes: string) {
    load();
    set({ ...state, lines: state.lines.map((l) => (l.productId === productId ? { ...l, notes: notes.slice(0, 200) } : l)) });
  },
  remove(productId: string) {
    load();
    set({ ...state, lines: state.lines.filter((l) => l.productId !== productId) });
  },
  setCurrency(currency: CurrencyCode) {
    load();
    set({ ...state, currency });
  },
  clear() {
    set({ ...state, lines: [] });
  },
};
