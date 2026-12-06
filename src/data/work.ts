export interface WorkStat {
  value: string; // e.g. "+38%" or "412K"
  label: string; // e.g. "views in the first week"
}

export interface WorkItem {
  id: string;
  title: string;
  subtitle: string;
  /** Put the file in /public and use e.g. "/videos/my-clip.mp4". Leave empty for "coming soon". */
  videoSrc?: string;
  /** Put the image in /public and use e.g. "/work/my-poster.jpg". */
  posterSrc?: string;

  /* ---- everything below is optional: only what you fill in is shown ---- */

  /** Big name in the orbit + detail view (e.g. the artist or brand). Falls back to `title`. */
  client?: string;
  /** Big text printed on the card itself (e.g. the song / campaign name). Falls back to `title`. */
  headline?: string;
  year?: string;
  /** Short paragraph shown in the detail view. */
  description?: string;
  /** Up to 2-3 numbers shown in the detail view. */
  stats?: WorkStat[];
  /** "Role" row in the detail view, e.g. "Direction, DOP, Grade". */
  role?: string;
  /** "Channels" row in the detail view, e.g. "YouTube · Instagram". */
  channels?: string;
  /** Card colour, e.g. "#E50914". Leave empty to use the site colours in turn. */
  accent?: string;
  /** Link for the "Full case study" / "Watch" button (YouTube, Vimeo, Instagram...). */
  link?: string;
}

export interface WorkCategory {
  slug: string; // used in the URL: /work/<slug>
  title: string;
  tagline: string;
  items: WorkItem[];
}

/*
 * Example of a fully filled project (copy it into a category's `items`):
 *
 * {
 *   id: "mv-2",
 *   title: "Midnight Drive",
 *   subtitle: "Music Video · 2026",
 *   client: "Artist Name",
 *   headline: "Midnight Drive",
 *   year: "2026",
 *   posterSrc: "/work/midnight-drive.jpg",
 *   videoSrc: "/work/midnight-drive.mp4",
 *   description: "One night, one car, one take. Shot on location in Udaipur...",
 *   stats: [
 *     { value: "1.2M", label: "views" },
 *     { value: "3", label: "shoot days" },
 *   ],
 *   role: "Direction, DOP, Edit, Grade",
 *   channels: "YouTube · Instagram",
 *   accent: "#E50914",
 *   link: "https://youtube.com/...",
 * },
 */

export const CATEGORIES: WorkCategory[] = [
  {
    slug: "music-video",
    title: "Music Video",
    tagline: "High-energy visuals shot, graded and delivered for artists.",
    items: [
      {
        id: "mv-1",
        title: "Client Project 01",
        subtitle: "Music Video · 2025",
        year: "2025",
        role: "Direction, DOP, Grade",
        accent: "#D92323",
      },

      /* ---- SAMPLE projects: stills and lines from the "Conformity" showreel.
              Replace them with real projects (or delete) when you have them. ---- */
      {
        id: "sample-1",
        title: "Into the White",
        subtitle: "Conformity · 2025",
        headline: "Where the mountain breaks",
        year: "2025",
        posterSrc: "/work/sample-01.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Direction, Edit, Grade",
        channels: "Showreel",
        accent: "#EFECE6",
      },
      {
        id: "sample-2",
        title: "Rush Hour",
        subtitle: "Conformity · 2025",
        headline: "It shapes the way we move",
        year: "2025",
        posterSrc: "/work/sample-02.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Direction, DOP, Grade",
        channels: "Showreel",
        accent: "#15803D",
      },
      {
        id: "sample-3",
        title: "Free Fall",
        subtitle: "Conformity · 2025",
        headline: "Defying gravity",
        year: "2025",
        posterSrc: "/work/sample-03.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Edit, Grade, Sound",
        channels: "Showreel",
        accent: "#1D4ED8",
      },
      {
        id: "sample-4",
        title: "Sky Line",
        subtitle: "Conformity · 2025",
        headline: "A fracture in the perfect mould",
        year: "2025",
        posterSrc: "/work/sample-04.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Edit, Grade",
        channels: "Showreel",
        accent: "#5B21B6",
      },
      {
        id: "sample-5",
        title: "Faces",
        subtitle: "Conformity · 2025",
        headline: "Out of the grey",
        year: "2025",
        posterSrc: "/work/sample-05.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Direction, DOP",
        channels: "Showreel",
        accent: "#D92323",
      },
      {
        id: "sample-6",
        title: "Conformity",
        subtitle: "Conformity · 2025",
        headline: "The title sequence",
        year: "2025",
        posterSrc: "/work/sample-06.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Titles, VFX, Edit",
        channels: "Showreel",
        accent: "#EFECE6",
      },
      {
        id: "sample-7",
        title: "In the Mind",
        subtitle: "Conformity · 2025",
        headline: "Point of view",
        year: "2025",
        posterSrc: "/work/sample-07.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "DOP, Grade",
        channels: "Showreel",
        accent: "#15803D",
      },
      {
        id: "sample-8",
        title: "First Tracks",
        subtitle: "Conformity · 2025",
        headline: "Lines in the snow",
        year: "2025",
        posterSrc: "/work/sample-08.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Aerial, Edit",
        channels: "Showreel",
        accent: "#1D4ED8",
      },
      {
        id: "sample-9",
        title: "Nine to Five",
        subtitle: "Conformity · 2025",
        headline: "Grey suits, grey streets",
        year: "2025",
        posterSrc: "/work/sample-09.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Direction, Grade",
        channels: "Showreel",
        accent: "#5B21B6",
      },
      {
        id: "sample-10",
        title: "Drop In",
        subtitle: "Conformity · 2025",
        headline: "Commit to the line",
        year: "2025",
        posterSrc: "/work/sample-10.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "DOP, Edit",
        channels: "Showreel",
        accent: "#D92323",
      },
      {
        id: "sample-11",
        title: "Shatter",
        subtitle: "Conformity · 2025",
        headline: "And colour fades into grey",
        year: "2025",
        posterSrc: "/work/sample-11.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "VFX, Grade",
        channels: "Showreel",
        accent: "#EFECE6",
      },
      {
        id: "sample-12",
        title: "Big Air",
        subtitle: "Conformity · 2025",
        headline: "Hang time",
        year: "2025",
        posterSrc: "/work/sample-12.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Edit, Sound",
        channels: "Showreel",
        accent: "#15803D",
      },
      {
        id: "sample-13",
        title: "White Out",
        subtitle: "Conformity · 2025",
        headline: "An invisible force",
        year: "2025",
        posterSrc: "/work/sample-13.jpg",
        videoSrc: "/showcase_video.mp4",
        description: "A sequence from the Conformity showreel.",
        role: "Grade, Sound",
        channels: "Showreel",
        accent: "#1D4ED8",
      },
    ],
  },
  {
    slug: "film",
    title: "Film",
    tagline: "Short films and cinematic storytelling, from script to screen.",
    items: [],
  },
  {
    slug: "ep-visualization",
    title: "EP Visualization",
    tagline: "Visual worlds built around an artist's EP release.",
    items: [
      {
        id: "ep-1",
        title: "Client Project 02",
        subtitle: "EP Visualizer · 2025",
        year: "2025",
        role: "Concept, Visuals, Edit",
      },
    ],
  },
  {
    slug: "brand-story",
    title: "Brand Story",
    tagline: "Commercials and brand films that make people remember you.",
    items: [],
  },
];

export const getCategory = (slug: string) =>
  CATEGORIES.find((c) => c.slug === slug);