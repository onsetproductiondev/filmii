"use client";

/* =============================================================
 * RENTAL CART SIDEBAR
 *
 * Opens from the right (full screen on phones) when the cart
 * pop-up or the navbar bag is clicked.
 *
 *  1. Gear list: quantity + days for each item, remove.
 *  2. "Your details": name, email, city (all required).
 *  3. Two buttons: CALL TO BOOK and WHATSAPP.
 *     Whichever is pressed, the details + gear list are first
 *     emailed to the studio (Netlify Forms), then the phone
 *     dialer / WhatsApp opens.
 *
 * Rendered into <body> (portal) so it always opens on top, even
 * over the gear viewer.
 * ============================================================= */

import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Check, Minus, Phone, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_DAYS, MAX_QTY, useCart, type CartItem } from "@/context/CartContext";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "@/lib/contact-config";
import { sendLead } from "@/lib/send-lead";
import { lockScroll } from "@/lib/scroll-lock";

type Method = "call" | "whatsapp";

const FORM_ID = "rental-cart-form";

const fieldClass =
  "w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3.5 py-3 text-sm text-white placeholder-neutral-600 outline-none transition-colors focus:border-[#E50914] [&:user-invalid]:border-red-500/70";
const labelClass = "mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-400";

/** "• Sony FX3 × 1 · 2 days" lines, used in the email and WhatsApp message */
const gearLines = (cart: CartItem[]) =>
  cart.map((i) => `• ${i.name} × ${i.quantity} · ${i.days} day${i.days === 1 ? "" : "s"}`).join("\n");

export default function CartDrawer() {
  const { cart, isCartOpen, setIsCartOpen } = useCart();

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isCartOpen && <Drawer key="cart-drawer" onClose={() => setIsCartOpen(false)} empty={cart.length === 0} />}
    </AnimatePresence>,
    document.body,
  );
}

function Drawer({ onClose, empty }: { onClose: () => void; empty: boolean }) {
  const { cart, removeFromCart, updateDays, updateQuantity, clearCart, totalItems } = useCart();
  const { playHoverSound, playShutterSound } = useSound();
  const closeRef = useRef<HTMLButtonElement>(null);

  const [form, setForm] = useState({ name: "", email: "", city: "" });
  // Set after a Call / WhatsApp press: shows the "details sent" note
  const [sentVia, setSentVia] = useState<Method | null>(null);

  const primary = CALL_LINES[0];

  // Lock page scroll + close on Escape
  useEffect(() => {
    const unlock = lockScroll();
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  /* Both buttons submit the form, so the browser checks name / email / city first.
   * Only when all three are valid does this run. */
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const method: Method = submitter?.value === "whatsapp" ? "whatsapp" : "call";

    const name = form.name.trim();
    const email = form.email.trim();
    const city = form.city.trim();
    const items = gearLines(cart);

    playShutterSound();

    // 1. Email the lead to the studio (runs in the background)
    void sendLead({
      name,
      email,
      city,
      contact_method: method === "call" ? "Phone call" : "WhatsApp",
      item_count: String(totalItems),
      items,
    });

    // 2. Open the dialer / WhatsApp (must happen right away, inside the click)
    if (method === "whatsapp") {
      const text =
        `Hi ${STUDIO_NAME}, I'd like to rent:\n${items}\n\n` +
        `Name: ${name}\nCity: ${city}\nEmail: ${email}`;
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else if (primary) {
      window.location.href = `tel:${primary.tel}`;
    }

    setSentVia(method);
  };

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[230] bg-black/75 backdrop-blur-md"
      />

      {/* Panel */}
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label="Rental cart"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 260, damping: 32, mass: 0.9 }}
        className="fixed inset-y-0 right-0 z-[240] flex w-full max-w-md flex-col border-l border-neutral-800 bg-neutral-950 text-white shadow-[0_0_60px_rgba(229,9,20,0.25)]"
      >
        {/* ---------- Header ---------- */}
        <header className="flex items-center justify-between gap-3 border-b border-neutral-800 px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-[#E50914]/30 bg-[#E50914]/10 p-2 text-[#E50914]">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-xl uppercase tracking-wider sm:text-2xl">
                Rental <span className="text-[#E50914]">cart</span>
              </h3>
              <p className="font-mono text-[11px] uppercase text-neutral-400">
                {totalItems} item{totalItems === 1 ? "" : "s"} selected
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => {
              playHoverSound();
              onClose();
            }}
            aria-label="Close rental cart"
            className="rounded-full border border-neutral-800 bg-neutral-900 p-2 text-neutral-400 transition-colors hover:border-[#E50914] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {empty ? (
          /* ---------- Empty ---------- */
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center text-neutral-400">
            <ShoppingBag className="h-12 w-12 text-neutral-700" />
            <p className="font-mono text-sm uppercase">Your rental cart is empty</p>
            <p className="max-w-xs text-xs">
              Open any camera, lens or light in the Equipment section and press <b className="text-white">Rent to cart</b>.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                document.getElementById("equipment")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="mt-2 rounded-full border border-white/20 px-5 py-2.5 font-mono text-[11px] font-bold uppercase tracking-widest text-white transition-colors hover:border-[#E50914] hover:bg-[#E50914]"
            >
              Browse equipment
            </button>
          </div>
        ) : (
          <>
            {/* ---------- Scrolling body: gear + details ---------- */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              <ul className="space-y-3">
                <AnimatePresence initial={false}>
                  {cart.map((item) => (
                    <motion.li
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 60 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      className="flex gap-3 rounded-xl border border-neutral-800 bg-neutral-900/80 p-3"
                    >
                      <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-neutral-800 bg-[radial-gradient(circle,rgba(229,9,20,0.25),#0A0A0A_70%)] sm:h-20 sm:w-20">
                        <Image src={item.image} alt={item.name} fill sizes="80px" className="object-contain p-1.5" />
                      </span>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-[#E50914]">
                              {item.family}
                            </span>
                            <h4 className="truncate text-sm font-semibold">{item.name}</h4>
                            <p className="truncate text-[11px] text-neutral-500">{item.shortSpec}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playHoverSound();
                              removeFromCart(item.id);
                            }}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-neutral-500 transition-colors hover:text-[#E50914]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Stepper
                            label="Qty"
                            value={item.quantity}
                            max={MAX_QTY}
                            onChange={(v) => updateQuantity(item.id, v)}
                            itemName={item.name}
                          />
                          <Stepper
                            label="Days"
                            icon
                            value={item.days}
                            max={MAX_DAYS}
                            onChange={(v) => updateDays(item.id, v)}
                            itemName={item.name}
                          />
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>

              <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                Rates &amp; availability confirmed on the call
              </p>

              {/* ---------- Your details ---------- */}
              <form id={FORM_ID} onSubmit={handleSubmit} className="mt-6 space-y-4 border-t border-neutral-800 pt-5">
                <div>
                  <p className="font-display text-lg uppercase tracking-wider">
                    Your <span className="text-[#E50914]">details</span>
                  </p>
                  <p className="text-xs text-neutral-500">Fill these in, then call or WhatsApp us to book.</p>
                </div>

                <div>
                  <label htmlFor="cart-name" className={labelClass}>Name *</label>
                  <input
                    id="cart-name"
                    name="name"
                    required
                    autoComplete="name"
                    placeholder="Your full name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="cart-email" className={labelClass}>Email *</label>
                  <input
                    id="cart-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="cart-city" className={labelClass}>City *</label>
                  <input
                    id="cart-city"
                    name="city"
                    required
                    autoComplete="address-level2"
                    placeholder="e.g. Udaipur"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className={fieldClass}
                  />
                </div>
              </form>

              <button
                type="button"
                onClick={() => {
                  playHoverSound();
                  clearCart();
                  setSentVia(null);
                }}
                className="mt-5 w-full py-2 font-mono text-[11px] uppercase tracking-widest text-neutral-500 transition-colors hover:text-white"
              >
                Clear cart
              </button>
            </div>

            {/* ---------- Footer: always visible ---------- */}
            <footer className="border-t border-neutral-800 bg-neutral-950 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
              <AnimatePresence>
                {sentVia && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-3 flex items-start gap-2 overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-300"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Details sent to the studio.{" "}
                      {sentVia === "call" && primary
                        ? `If the call didn't start, dial ${primary.display}.`
                        : "Send the WhatsApp message to finish your booking."}
                    </span>
                  </motion.p>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="submit"
                  form={FORM_ID}
                  name="method"
                  value="call"
                  onMouseEnter={playHoverSound}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#E50914] px-3 py-3.5 font-mono text-[11px] font-bold uppercase tracking-wider text-white shadow-[0_0_24px_rgba(229,9,20,0.45)] transition-colors hover:bg-red-700 sm:text-xs"
                >
                  <Phone className="h-4 w-4" />
                  Call to book
                </button>
                <button
                  type="submit"
                  form={FORM_ID}
                  name="method"
                  value="whatsapp"
                  onMouseEnter={playHoverSound}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600 px-3 py-3.5 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-emerald-700 sm:text-xs"
                >
                  <WhatsAppIcon />
                  WhatsApp
                </button>
              </div>
            </footer>
          </>
        )}
      </motion.aside>
    </>
  );
}

/* ---------- − value + ---------- */
function Stepper({
  label,
  value,
  max,
  onChange,
  itemName,
  icon = false,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (v: number) => void;
  itemName: string;
  icon?: boolean;
}) {
  const btn =
    "flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-950 py-0.5 pl-2 pr-0.5 font-mono text-[11px]">
      {icon && <Calendar className="h-3 w-3 text-[#E50914]" />}
      <span className="mr-0.5 uppercase text-neutral-500">{label}</span>
      <button
        type="button"
        className={btn}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label={`Fewer ${label.toLowerCase()} for ${itemName}`}
      >
        <Minus className="h-3 w-3" />
      </button>
      <span className="w-5 text-center font-bold text-white" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={btn}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={`More ${label.toLowerCase()} for ${itemName}`}
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-current">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.56.93.95-3.47-.23-.36a9.4 9.4 0 0 1-1.44-5.01c0-5.2 4.23-9.43 9.44-9.43a9.36 9.36 0 0 1 6.67 2.77 9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.3 11.3 0 0 0 12.04.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.96 1.52 5.68L.6 23.6l5.99-1.57a11.3 11.3 0 0 0 5.44 1.39h.01c6.26 0 11.36-5.1 11.36-11.36 0-3.04-1.18-5.89-3.33-8.03" />
    </svg>
  );
}