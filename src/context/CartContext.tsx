"use client";

/* =============================================================
 * RENTAL CART
 *
 * Holds the gear the visitor added with "Rent to cart".
 * Saved in the browser (localStorage) so it survives a refresh.
 * Each item is rented by the day (days) or, when the gear allows
 * it, by the hour (hours, never below the gear's minimum).
 * Every item has its own pickup date + time (India time); a new
 * item starts with the pickup of the item added before it.
 * ============================================================= */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { RentalEquipment } from "@/lib/rental-equipment";

/** What the cart needs to know about a piece of gear */
export type CartGear = Pick<RentalEquipment, "id" | "name" | "family" | "category" | "image" | "shortSpec">;

export type RentUnit = "day" | "hour";

export interface CartItem extends CartGear {
  quantity: number;
  /** "day" (default) or "hour" */
  unit: RentUnit;
  days: number;
  hours: number;
  /** Pickup date "YYYY-MM-DD" ("" until the visitor picks one) */
  startDate: string;
  /** Pickup time "HH:mm" */
  startTime: string;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (item: CartGear) => void;
  removeFromCart: (id: string) => void;
  updateDays: (id: string, days: number) => void;
  updateQuantity: (id: string, qty: number) => void;
  /** Switch between day and hourly rent; `minHours` keeps hours at or above the gear's minimum */
  updateUnit: (id: string, unit: RentUnit, minHours: number) => void;
  updateHours: (id: string, hours: number, minHours: number) => void;
  /** Set one item's pickup date / time */
  updatePickup: (id: string, pickup: { startDate?: string; startTime?: string }) => void;
  /** Use the same pickup for every item */
  setPickupForAll: (startDate: string, startTime: string) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  totalItems: number;
  /** Last item added (drives the "added" pop-up). `at` changes on every add. */
  lastAdded: { id: string; name: string; at: number } | null;
}

const STORAGE_KEY = "onset_rental_cart_v2";
export const MAX_DAYS = 30;
export const MAX_QTY = 10;
export const MAX_HOURS = 24;

/** Carts saved before hourly rent existed have no unit / hours yet */
function normalize(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is Partial<CartItem> & { id: string } => !!i && typeof i === "object" && typeof (i as CartItem).id === "string")
    .map((i) => ({
      ...(i as CartItem),
      quantity: Number(i.quantity) || 1,
      days: Number(i.days) || 1,
      unit: i.unit === "hour" ? "hour" : "day",
      hours: Number(i.hours) || 2,
      startDate: typeof i.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.startDate) ? i.startDate : "",
      startTime: typeof i.startTime === "string" && /^\d{2}:\d{2}$/.test(i.startTime) ? i.startTime : "10:00",
    }));
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n) || min));

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartContextType["lastAdded"]>(null);
  const [loaded, setLoaded] = useState(false);

  // Load the saved cart once
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      queueMicrotask(() => {
        setCart(normalize(parsed));
        setLoaded(true);
      });
    } catch {
      queueMicrotask(() => setLoaded(true));
    }
  }, []);

  // Save on every change (after the first load, so we never overwrite it with [])
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Private mode / storage full: cart still works for this visit
    }
  }, [cart, loaded]);

  const addToCart = useCallback((item: CartGear) => {
    const { id, name, family, category, image, shortSpec } = item;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === id);
      if (existing) {
        return prev.map((i) => (i.id === id ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + 1) } : i));
      }
      // Same pickup as the item added before it, so it isn't typed twice
      const last = prev[prev.length - 1];
      return [
        ...prev,
        {
          id,
          name,
          family,
          category,
          image,
          shortSpec,
          quantity: 1,
          unit: "day",
          days: 1,
          hours: 2,
          startDate: last?.startDate ?? "",
          startTime: last?.startTime ?? "10:00",
        },
      ];
    });
    setLastAdded({ id, name, at: Date.now() });
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateDays = useCallback((id: string, days: number) => {
    setCart((prev) => prev.map((i) => (i.id === id ? { ...i, days: clamp(days, 1, MAX_DAYS) } : i)));
  }, []);

  const updateQuantity = useCallback((id: string, qty: number) => {
    setCart((prev) => prev.map((i) => (i.id === id ? { ...i, quantity: clamp(qty, 1, MAX_QTY) } : i)));
  }, []);

  const updateUnit = useCallback((id: string, unit: RentUnit, minHours: number) => {
    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, unit, hours: clamp(Math.max(i.hours, minHours), minHours, MAX_HOURS) } : i)),
    );
  }, []);

  const updateHours = useCallback((id: string, hours: number, minHours: number) => {
    setCart((prev) => prev.map((i) => (i.id === id ? { ...i, hours: clamp(hours, minHours, MAX_HOURS) } : i)));
  }, []);

  const updatePickup = useCallback((id: string, pickup: { startDate?: string; startTime?: string }) => {
    setCart((prev) => prev.map((i) => (i.id === id ? { ...i, ...pickup } : i)));
  }, []);

  const setPickupForAll = useCallback((startDate: string, startTime: string) => {
    setCart((prev) => prev.map((i) => ({ ...i, startDate, startTime })));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const value = useMemo(
    () => ({
      cart,
      addToCart,
      removeFromCart,
      updateDays,
      updateQuantity,
      updateUnit,
      updateHours,
      updatePickup,
      setPickupForAll,
      clearCart,
      isCartOpen,
      setIsCartOpen,
      totalItems,
      lastAdded,
    }),
    [cart, addToCart, removeFromCart, updateDays, updateQuantity, updateUnit, updateHours, updatePickup, setPickupForAll, clearCart, isCartOpen, totalItems, lastAdded],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};