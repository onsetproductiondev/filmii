/* =============================================================
 * Rental gear shown in the gear viewer and the "Choose your kit" grid.
 *
 * image – transparent PNG (no background) in /public/images/gear/
 *
 * To add gear: put the PNG in /public/images/gear/ and add an
 * entry below. The viewer and the grid pick it up automatically.
 * Clicking a wheel card opens the FIRST item of that category.
 * ============================================================= */

export type RentalEquipment = {
  id: string;
  number: string;
  name: string;
  family: string;
  category: "cameras" | "lenses" | "lighting" | "tripods" | "grip";
  shortSpec: string;
  image: string;
  /** Optional dark studio photo (not used at the moment) */
  photo?: string;
  description: string;
};

export const rentalEquipment: RentalEquipment[] = [
  /* ---------- Cameras ---------- */
  {
    id: "sony-fx3",
    number: "01",
    name: "Sony FX3",
    family: "Cinema camera",
    category: "cameras",
    shortSpec: "Full frame · 4K 120p",
    image: "/images/gear/sony-fx3.png",
    description: "A compact full-frame cinema camera with a top handle and XLR audio, ready for run-and-gun or rigged shoots.",
  },
  {
    id: "sony-a7s3",
    number: "02",
    name: "Sony A7S III",
    family: "Mirrorless camera",
    category: "cameras",
    shortSpec: "Full frame · Low light",
    image: "/images/gear/sony-a7s3.png",
    description: "A full-frame mirrorless camera known for clean low-light video and reliable autofocus.",
  },
  {
    id: "bmpcc-6k-pro",
    number: "03",
    name: "BMPCC 6K Pro",
    family: "Cinema camera",
    category: "cameras",
    shortSpec: "Blackmagic · 6K RAW",
    image: "/images/gear/bmpcc-6k-pro.png",
    description: "Blackmagic's Pocket Cinema Camera with 6K Blackmagic RAW and a cinematic colour look straight out of the box.",
  },
  {
    id: "canon-r6-ii",
    number: "04",
    name: "Canon EOS R6 II",
    family: "Mirrorless camera",
    category: "cameras",
    shortSpec: "Full frame · 4K 60p",
    image: "/images/gear/canon-r6-ii.png",
    description: "A versatile full-frame mirrorless camera with Canon colour and fast, dependable autofocus.",
  },

  /* ---------- Lenses ---------- */
  {
    id: "lens-prime",
    number: "05",
    name: "Cine Prime 35mm",
    family: "Cinema prime lens",
    category: "lenses",
    shortSpec: "35mm · T1.5",
    image: "/images/gear/lens-prime.png",
    description: "A cinema prime with geared focus and iris rings for smooth, precise pulls.",
  },
  {
    id: "lens-zoom",
    number: "06",
    name: "Cine Zoom",
    family: "Cinema zoom lens",
    category: "lenses",
    shortSpec: "Zoom · Lens support",
    image: "/images/gear/lens-zoom.png",
    description: "A cinema zoom with geared zoom, focus and iris rings and a lens support foot.",
  },
  {
    id: "lens-anamorphic",
    number: "07",
    name: "Anamorphic",
    family: "Anamorphic lens",
    category: "lenses",
    shortSpec: "Widescreen · Blue flare",
    image: "/images/gear/lens-anamorphic.png",
    description: "An anamorphic lens for the widescreen look, oval bokeh and streaky blue flares.",
  },
  {
    id: "lens-vintage",
    number: "08",
    name: "Vintage Cine",
    family: "Vintage cine lens",
    category: "lenses",
    shortSpec: "Rehoused · Warm look",
    image: "/images/gear/lens-vintage.png",
    description: "A rehoused vintage lens with a soft, warm character that takes the digital edge off.",
  },

  /* ---------- Lights ---------- */
  {
    id: "amaran-200d",
    number: "09",
    name: "Amaran 200d",
    family: "Daylight COB light",
    category: "lighting",
    shortSpec: "200W · Daylight",
    image: "/images/gear/amaran-200d.png",
    description: "A compact daylight COB light with a Bowens mount for reflectors, softboxes and lantern modifiers.",
  },
  {
    id: "godox-sl60w",
    number: "10",
    name: "Godox SL60W",
    family: "LED light + softbox",
    category: "lighting",
    shortSpec: "60W · Softbox",
    image: "/images/gear/godox-sl60w.png",
    description: "A budget-friendly LED light with a square softbox for soft, flattering key and fill light.",
  },
];