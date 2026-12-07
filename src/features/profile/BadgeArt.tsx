import { useId } from "react";
import { BADGE_METAL_STOPS, type BadgeIconKind, type BadgeMetal, type BadgeShape } from "@/config/badges";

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
    case "bolt":
      return <polygon fill={fill} points="54,23 32,51 48,51 44,73 68,43 52,43" />;
    case "heart":
      return (
        <path
          fill={fill}
          d="M50 69 C33 58 26 48 26 39 C26 32 32 27 38 27 C43 27 47 30 50 34 C53 30 57 27 62 27 C68 27 74 32 74 39 C74 48 67 58 50 69 Z"
        />
      );
    case "shield":
      return (
        <path
          fill={fill}
          d="M50 26 L68 33 L66 51 C65 60 58 67 50 71 C42 67 35 60 34 51 L32 33 Z"
        />
      );
    case "sword":
      return (
        <g fill={fill}>
          <path d="M67 27 L71 31 L48 54 L44 50 Z" />
          <rect x="35" y="45" width="18" height="4.5" rx="2" transform="rotate(45 44 47)" />
          <path d="M37 57 L41 61 L33 69 L29 65 Z" />
        </g>
      );
    case "gem":
      return (
        <g fill={fill}>
          <polygon points="36,31 64,31 73,44 50,69 27,44" />
          <polyline
            fill="none"
            stroke="#161820"
            strokeWidth="2.4"
            points="28,44 72,44 M42,31 38,44 50,68 62,44 58,31"
          />
        </g>
      );
    case "dice":
      return (
        <g fill={fill}>
          <rect x="31" y="29" width="38" height="38" rx="8" />
          <circle cx="42" cy="40" r="3.4" fill="#161820" />
          <circle cx="58" cy="40" r="3.4" fill="#161820" />
          <circle cx="50" cy="48" r="3.4" fill="#161820" />
          <circle cx="42" cy="56" r="3.4" fill="#161820" />
          <circle cx="58" cy="56" r="3.4" fill="#161820" />
        </g>
      );
    case "gift":
      return (
        <g fill={fill}>
          <rect x="31" y="38" width="38" height="8" rx="2" />
          <rect x="34" y="48" width="32" height="20" rx="2.5" />
          <rect x="47" y="38" width="6" height="30" fill="#161820" />
          <path
            fill="none"
            stroke={fill}
            strokeWidth="3.5"
            strokeLinecap="round"
            d="M49 38 C42 38 38 34 39 30 C40 27 45 27 49 34 M51 38 C58 38 62 34 61 30 C60 27 55 27 51 34"
          />
        </g>
      );
    case "coin":
      return (
        <g fill={fill}>
          <circle cx="50" cy="48" r="20" />
          <circle cx="50" cy="48" r="14" fill="none" stroke="#161820" strokeWidth="2.8" />
          <rect x="47.5" y="39" width="5" height="18" rx="2" fill="#161820" />
        </g>
      );
    case "clock":
      return (
        <g fill="none" stroke={fill} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="50" cy="48" r="19" />
          <path d="M50 36 V49 L59 54" />
        </g>
      );
    case "eye":
      return (
        <g fill={fill}>
          <path d="M25 48 C31 37 40 32 50 32 C60 32 69 37 75 48 C69 59 60 64 50 64 C40 64 31 59 25 48 Z" />
          <circle cx="50" cy="48" r="8" fill="#161820" />
          <circle cx="52.5" cy="45.5" r="2.8" fill={fill} />
        </g>
      );
    case "ghost":
      return (
        <g fill={fill}>
          <path d="M33 67 V44 C33 34 40 27 50 27 C60 27 67 34 67 44 V67 L61 62 L55 67 L50 62 L45 67 L39 62 Z" />
          <circle cx="43.5" cy="44" r="3.4" fill="#161820" />
          <circle cx="56.5" cy="44" r="3.4" fill="#161820" />
        </g>
      );
    case "skull":
      return (
        <g fill={fill}>
          <path d="M33 46 C33 35 40 28 50 28 C60 28 67 35 67 46 C67 53 63 57 59 59 V66 H41 V59 C37 57 33 53 33 46 Z" />
          <circle cx="43" cy="46" r="4.2" fill="#161820" />
          <circle cx="57" cy="46" r="4.2" fill="#161820" />
          <rect x="46" y="60" width="2.2" height="6" fill="#161820" />
          <rect x="51.8" y="60" width="2.2" height="6" fill="#161820" />
        </g>
      );
    case "rocket":
      return (
        <g fill={fill}>
          <path d="M50 24 C58 32 62 42 60 56 H40 C38 42 42 32 50 24 Z" />
          <path d="M40 48 L31 58 L40 60 Z M60 48 L69 58 L60 60 Z" />
          <circle cx="50" cy="43" r="4.2" fill="#161820" />
          <path d="M45 60 L50 71 L55 60 Z" />
        </g>
      );
    case "moon":
      return (
        <path
          fill={fill}
          d="M57 27 C45 27 36 37 36 49 C36 60 46 69 58 69 C62 69 66 68 69 65 C60 65 53 58 53 48 C53 38 59 31 67 29 C64 28 60 27 57 27 Z"
        />
      );
    case "sun":
      return (
        <g fill={fill} stroke={fill} strokeWidth="3.5" strokeLinecap="round">
          <circle cx="50" cy="48" r="10.5" stroke="none" />
          <path d="M50 26 V32 M50 64 V70 M28 48 H34 M66 48 H72 M34.5 32.5 L38.8 36.8 M61.2 59.2 L65.5 63.5 M65.5 32.5 L61.2 36.8 M38.8 59.2 L34.5 63.5" />
        </g>
      );
    case "snowflake":
      return (
        <g fill="none" stroke={fill} strokeWidth="4" strokeLinecap="round">
          <path d="M50 26 V70 M31 37 L69 59 M69 37 L31 59" />
          <path d="M45 31 L50 36 L55 31 M45 65 L50 60 L55 65" />
        </g>
      );
    case "clover":
      return (
        <g fill={fill}>
          <circle cx="50" cy="36" r="9.5" />
          <circle cx="38" cy="48" r="9.5" />
          <circle cx="62" cy="48" r="9.5" />
          <path fill="none" stroke={fill} strokeWidth="4.5" strokeLinecap="round" d="M50 48 V70" />
        </g>
      );
    case "music":
      return (
        <g fill={fill}>
          <circle cx="39" cy="60" r="6.5" />
          <circle cx="61" cy="56" r="6.5" />
          <path d="M43 60 V32 L65 27 V56 H60.5 V33.5 L47.5 36.5 V60 Z" />
        </g>
      );
    case "wand":
      return (
        <g fill={fill}>
          <rect x="29" y="54" width="32" height="5.5" rx="2.5" transform="rotate(-45 45 57)" />
          <path d="M62 24 L64.5 31 L71.5 33.5 L64.5 36 L62 43 L59.5 36 L52.5 33.5 L59.5 31 Z" />
        </g>
      );
    case "key":
      return (
        <g fill="none" stroke={fill} strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="39" cy="42" r="9.5" />
          <path d="M46 49 L68 70 M60 62 L66 56 M64 66 L70 60" />
        </g>
      );
    case "target":
      return (
        <g fill="none" stroke={fill} strokeWidth="4">
          <circle cx="50" cy="48" r="19" />
          <circle cx="50" cy="48" r="11" />
          <circle cx="50" cy="48" r="4" fill={fill} stroke="none" />
        </g>
      );
    case "medal":
      return (
        <g fill={fill}>
          <path d="M36 25 H45 L50 39 L41 39 Z M64 25 H55 L50 39 L59 39 Z" />
          <circle cx="50" cy="54" r="15" />
          <path fill="#161820" d="M50 45 L52.5 51 L58.5 51.8 L54 55.8 L55.2 61.5 L50 58.6 L44.8 61.5 L46 55.8 L41.5 51.8 L47.5 51 Z" />
        </g>
      );
    case "infinity":
      return (
        <path
          fill="none"
          stroke={fill}
          strokeWidth="5.2"
          strokeLinecap="round"
          d="M36 40 C30 40 26 44 26 48 C26 53 30 56 36 56 C43 56 47 48 50 48 C53 48 57 40 64 40 C70 40 74 43 74 48 C74 52 70 56 64 56 C57 56 53 48 50 48 C47 48 43 40 36 40 Z"
        />
      );
    case "paw":
      return (
        <g fill={fill}>
          <ellipse cx="50" cy="57" rx="12" ry="10" />
          <circle cx="35" cy="43" r="4.5" />
          <circle cx="44.5" cy="35" r="4.5" />
          <circle cx="55.5" cy="35" r="4.5" />
          <circle cx="65" cy="43" r="4.5" />
        </g>
      );
    case "magnet":
      return (
        <g fill="none" stroke={fill} strokeWidth="6.5" strokeLinecap="butt">
          <path d="M35 33 V50 C35 59 42 66 50 66 C58 66 65 59 65 50 V33" />
          <line x1="31.5" y1="31" x2="38.5" y2="31" strokeWidth="4" stroke="#161820" />
          <line x1="61.5" y1="31" x2="68.5" y2="31" strokeWidth="4" stroke="#161820" />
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
  const [c1, c2, c3] = locked ? ["#4b5563", "#374151", "#1f2937"] : BADGE_METAL_STOPS[metal] ?? BADGE_METAL_STOPS.gold;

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
