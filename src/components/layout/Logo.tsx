/* The site's main logo: big stacked ONSET / PRODUCTION.
 * Used by the navbar, the full-screen menu and the /work pages. */

// Heavy "bold shadow" look: a thin outline in the same colour thickens the letters,
// a tight dark drop + a soft dark halo lift them off any background,
// and PRODUCTION gets a faint red glow.
const LOGO_SHADOW = "0 2px 0 rgba(0,0,0,0.45), 0 4px 14px rgba(0,0,0,0.85), 0 0 34px rgba(0,0,0,0.6)";

export default function Logo() {
  return (
    <span className="font-logo block uppercase leading-[0.88] text-white">
      <span
        className="block text-[1.75rem] sm:text-[2.1rem] lg:text-[2.45rem]"
        style={{ textShadow: LOGO_SHADOW, WebkitTextStroke: "0.6px currentColor" }}
      >
        Onset
      </span>
      <span
        className="block text-[1.75rem] text-[#E1000F] sm:text-[2.1rem] lg:text-[2.45rem]"
        style={{
          textShadow: `${LOGO_SHADOW}, 0 0 22px rgba(225,0,15,0.35)`,
          WebkitTextStroke: "0.6px currentColor",
        }}
      >
        Production
      </span>
    </span>
  );
}
