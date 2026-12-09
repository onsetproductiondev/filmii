"use client";

/* =============================================================
 * RENTAL CART
 *
 * Holds the gear the visitor added with "Rent to cart".
 * Saved in the browser (localStorage) so it survives a refresh.
 * Rates are "on request", so the cart keeps quantity + days only.
 * ============================================================= */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { RentalEquipment } from "@/lib/rental-equipment";

/** What the cart needs to know about a piece of gear */
export type CartGear = Pick<RentalEquipment, "id" | "name" | "family" | "category" | "image" | "shortSpec">;

export interface CartItem extends CartGear {
  quantity: number;
  days: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (item: CartGear) => void;
  removeFromCart: (id: string) => void;
  updateDays: (id: string, days: number) => void;
  updateQuantity: (id: string, qty: number) => void;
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
        if (Array.isArray(parsed)) setCart(parsed as CartItem[]);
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
      return [...prev, { id, name, family, category, image, shortSpec, quantity: 1, days: 1 }];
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

  const clearCart = useCallback(() => setCart([]), []);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const value = useMemo(
    () => ({
      cart,
      addToCart,
      removeFromCart,
      updateDays,
      updateQuantity,
      clearCart,
      isCartOpen,
      setIsCartOpen,
      totalItems,
      lastAdded,
    }),
    [cart, addToCart, removeFromCart, updateDays, updateQuantity, clearCart, isCartOpen, totalItems, lastAdded],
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