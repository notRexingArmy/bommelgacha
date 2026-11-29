import { useId } from "react";
import type { BadgeIconKind, BadgeMetal, BadgeShape } from "@/config/badges";

const METAL_STOPS: Record<BadgeMetal, [string, string, string]> = {
  bronze: ["#f5b98b", "#c67642", "#693518"],
  silver: ["#f1f5f9", "#94a3b8", "#334155"],
  platinum: ["#e0f2fe", "#cbd5e1", "#475569"],
  gold: ["#fef08a", "#eab308", "#854d0e"],
  ruby: ["#fda4af", "#e11d48", "#881337"],
  emerald: ["#a7f3d0", "#10b981", "#064e3b"],
  aurora: ["#86efac", "#38bdf8", "#e879f9"],
};

function renderShapePath(shape: BadgeShape) {
  switch (shape) {
    case "circle":
      return <circle cx="50" cy="48" r="39" />;
    case "shield":
      return <path d="M50 8 L85 20 L82 54 C80 73 66 85 50 92 C34 85 20 73 18 54 L15 20 Z" />;
    case "octagon":
      return <polygon points="32,10 68,10 90,32 90,64 68,86 32,86 10,64 10,32" />;
    case "hexagon":
      return <polygon points="50,8 86,28 86,68 50,88 14,68 14,28" />;
    case "diamond":
      return <polygon points="50,6 92,48 50,90 8,48" />;
    case "burst":
      return (
        <polygon points="50,6 60,15 73,11 76,24 89,29 84,42 93,52 83,61 86,74 73,77 68,89 56,84 46,92 38,83 25,86 22,73 10,68 15,56 7,46 16,37 13,24 26,21 31,9 43,14" />
      );
    case "rounded":
      return <rect x="13" y="11" width="74" height="74" rx="18" />;
    case "pentagon":
      return <polygon points="50,8 90,38 75,86 25,86 10,38" />;
  }
}

function renderInnerShapePath(shape: BadgeShape) {
  switch (shape) {
    case "circle":
      return <circle cx="50" cy="48" r="31" />;
    case "shield":
      return <path d="M50 16 L77 26 L75 53 C73 68 62 77 50 83 C38 77 27 68 25 53 L23 26 Z" />;
    case "octagon":
      return <polygon points="35,18 65,18 82,35 82,61 65,78 35,78 18,61 18,35" />;
    case "hexagon":
      return <polygon points="50,16 78,32 78,64 50,80 22,64 22,32" />;
    case "diamond":
      return <polygon points="50,16 82,48 50,80 18,48" />;
    case "burst":
      return <circle cx="50" cy="48" r="29" />;
    case "rounded":
      return <rect x="21" y="19" width="58" height="58" rx="13" />;
    case "pentagon":
      return <polygon points="50,17 81,40 69,78 31,78 19,40" />;
  }
}

function renderGlyph(icon: BadgeIconKind, fill: string) {
  switch (icon) {
    case "cards":
      return (
        <g fill={fill}>
          <rect x="31" y="34" width="22" height="30" rx="3" transform="rotate(-12 42 49)" opacity="0.7" />
          <rect x="44" y="31" width="22" height="30" rx="3" transform="rotate(8 55 46)" />
        </g>
      );
    case "crown":
      return <path fill={fill} d="M27 60 L31 35 L42 46 L50 30 L58 46 L69 35 L73 60 Z" />;
    case "trophy":
      return (
        <g fill={fill}>
          <path d="M34 31 H66 V47 C66 56 59 62 50 62 C41 62 34 56 34 47 Z" />
          <rect x="46" y="61" width="8" height="8" />
          <rect x="38" y="68" width="24" height="5" rx="2" />
        </g>
      );
    case "copy":
      return (
        <g fill={fill}>
          <rect x="33" y="36" width="24" height="30" rx="4" opacity="0.6" />
          <rect x="42" y="29" width="24" height="30" rx="4" />
        </g>
      );
    case "sparkle":
      return <path fill={fill} d="M50 24 L56 42 L74 48 L56 54 L50 72 L44 54 L26 48 L44 42 Z" />;
    case "diamond":
      return <polygon fill={fill} points="36,34 64,34 73,45 50,69 27,45" />;
    case "glitch":
      return (
        <g fill={fill}>
          <polygon points="36,34 64,34 73,45 50,69 27,45" />
          <rect x="26" y="43" width="48" height="3" fill="#13151d" opacity="0.65" />
          <rect x="32" y="51" width="36" height="2.5" fill="#13151d" opacity="0.65" />
        </g>
      );
    case "holo_star":
      return <path fill={fill} d="M50 25 L57 41 L74 43 L61 54 L65 71 L50 62 L35 71 L39 54 L26 43 L43 41 Z" />;
    case "bommel_star":
      return (
        <g fill={fill}>
          <path d="M50 25 L57 41 L74 43 L61 54 L65 71 L50 62 L35 71 L39 54 L26 43 L43 41 Z" />
          <rect x="30" y="45" width="40" height="3" fill="#13151d" opacity="0.7" />
        </g>
      );
    case "pack":
      return (
        <g fill={fill}>
          <path d="M35 28 L65 28 L65 68 L35 68 Z" />
          <circle cx="45" cy="46" r="3" fill="#13151d" />
          <circle cx="55" cy="46" r="3" fill="#13151d" />
        </g>
      );
    case "trade":
      return (
        <g fill="none" stroke={fill} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M33 41 H66 M58 33 L67 41 L58 49" />
          <path d="M67 57 H34 M42 49 L33 57 L42 65" />
        </g>
      );
    case "cloud":
      return (
        <g fill={fill}>
          <path d="M33 55 C27 55 24 50 25 44 C26 39 31 36 36 37 C38 31 44 28 51 29 C58 29 63 34 64 40 C69 40 74 44 74 49 C74 53 70 55 65 55 Z" />
          <rect x="37" y="59" width="3.5" height="9" rx="1.5" />
          <rect x="48" y="59" width="3.5" height="11" rx="1.5" />
          <rect x="59" y="59" width="3.5" height="9" rx="1.5" />
        </g>
      );
    case "flame":
      return (
        <path
          fill={fill}
          d="M52 24 C63 36 69 46 66 57 C64 65 57 70 50 70 C40 70 33 63 33 53 C33 44 40 37 44 33 C44 39 47 42 49 42 C48 35 49 29 52 24 Z"
        />
      );
    case "recycle":
      return (
        <g fill="none" stroke={fill} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M38 34 L50 26 L62 34" />
          <path d="M67 47 L63 62 L49 62" />
          <path d="M39 62 L32 50 L38 38" />
        </g>
      );
    case "bug":
      return (
        <g fill={fill}>
          <circle cx="50" cy="35" r="7" />
          <ellipse cx="50" cy="54" rx="13" ry="15" />
          <path
            stroke={fill}
            strokeWidth="3.5"
            strokeLinecap="round"
            d="M35 45 L26 41 M35 54 L25 54 M36 63 L27 67 M65 45 L74 41 M65 54 L75 54 M64 63 L73 67"
          />
        </g>
      );
  }
}

export function BadgeArt({
  shape,
  icon,
  metal,
  pill,
  locked = false,
  size = 56,
}: {
  shape: BadgeShape;
  icon: BadgeIconKind;
  metal: BadgeMetal;
  pill?: string;
  locked?: boolean;
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `badge-grad-${uid}`;
  const [c1, c2, c3] = locked ? ["#4b5563", "#374151", "#1f2937"] : METAL_STOPS[metal];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 ${locked ? "opacity-45 grayscale" : "drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="52%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </linearGradient>
      </defs>
      <g fill={`url(#${gradId})`}>{renderShapePath(shape)}</g>
      <g fill="#161820">{renderInnerShapePath(shape)}</g>
      {renderGlyph(icon, `url(#${gradId})`)}
      {pill && (
        <g>
          <rect
            x="24"
            y="72"
            width="52"
            height="19"
            rx="9.5"
            fill={`url(#${gradId})`}
            stroke="#13151d"
            strokeWidth="2.5"
          />
          <text
            x="50"
            y="85.5"
            textAnchor="middle"
            fill="#0b0c10"
            fontSize="11.5"
            fontWeight="900"
            fontFamily="ui-monospace, monospace"
          >
            {pill}
          </text>
        </g>
      )}
    </svg>
  );
}
