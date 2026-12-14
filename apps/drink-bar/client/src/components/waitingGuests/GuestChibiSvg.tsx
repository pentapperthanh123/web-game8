import React from 'react';
import {
  CHIBI_STROKE_WIDTH,
  OUTLINE_COLOR,
  SKIN_COLOR,
  type GuestVisualTier,
} from './guestTierSpecs';

import { GUEST_TIER_STYLES } from './guestTierSpecs';
const ChibiBackViewHair: React.FC<{ styleIdx: number }> = ({ styleIdx }) => {
  switch (styleIdx) {
    case 0:
      // Style 0: Soft rounded bob embracing nape + pastel pink hairclip bow
      return (
        <g>
          <path
            d="M16 34 C14 8, 82 8, 80 34 C82 52, 73 60, 62 60 L34 60 C23 60, 14 52, 16 34 Z"
            fill="#4B3227"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M28 20 Q48 14 68 20"
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <g transform="translate(48, 48)">
            <circle cx="0" cy="0" r="3" fill="#FCE7EE" stroke={OUTLINE_COLOR} strokeWidth="1.8" />
            <path
              d="M0 0 L-8 -5 C-10 -1, -8 4, 0 0 Z"
              fill="#F4A6BE"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
            <path
              d="M0 0 L8 -5 C10 -1, 8 4, 0 0 Z"
              fill="#F4A6BE"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
          </g>
        </g>
      );

    case 1:
      // Style 1: Neat short pixie/undercut with clean tapered nape & textured tips
      return (
        <g>
          <path
            d="M18 32 C16 9, 80 9, 78 32 C79 45, 71 50, 61 50 L35 50 C25 50, 17 45, 18 32 Z"
            fill="#3B2820"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M36 50 L40 55 L44 50 L48 56 L52 50 L56 55 L60 50"
            fill="#3B2820"
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M28 20 Q48 15 68 20"
            fill="none"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );

    case 2:
      // Style 2: Cute twin buns with pastel yellow scrunchies & vertical part
      return (
        <g>
          <circle
            cx="18"
            cy="13"
            r="11.5"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="78"
            cy="13"
            r="11.5"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <ellipse
            cx="20"
            cy="20"
            rx="7.5"
            ry="4"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
          <ellipse
            cx="76"
            cy="20"
            rx="7.5"
            ry="4"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
          <path
            d="M17 32 C17 9, 79 9, 79 32 C79 49, 70 54, 48 54 C26 54, 17 49, 17 32 Z"
            fill="#5C3D2E"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <line
            x1="48"
            y1="20"
            x2="48"
            y2="50"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M24 24 Q32 18 42 22"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M54 22 Q64 18 72 24"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );

    case 3:
      // Style 3: Strawberry-cream beret + wavy hair fringe peeking beneath
      return (
        <g>
          <path
            d="M18 28 C15 40, 18 54, 28 54 C38 54, 40 48, 48 48 C56 48, 58 54, 68 54 C78 54, 81 40, 78 28"
            fill="#4A3528"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <ellipse
            cx="48"
            cy="16"
            rx="30"
            ry="13"
            fill="#FCE7EE"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <rect x="47" y="2" width="3" height="4.5" rx="1.5" fill="#3B2820" />
          <rect
            x="25"
            y="21"
            width="46"
            height="6.5"
            rx="3.25"
            fill="#F4A6BE"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
          />
        </g>
      );

    case 4:
      // Style 4: High flowing ponytail + pastel scrunchie
      return (
        <g>
          <ellipse
            cx="48"
            cy="30"
            rx="32"
            ry="27"
            fill="#3D261C"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <path
            d="M60 16 C82 10, 94 34, 79 51 C71 43, 69 31, 60 24 Z"
            fill="#3D261C"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M69 20 C79 24, 82 34, 78 43"
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle
            cx="60"
            cy="18"
            r="6"
            fill="#F7C6D7"
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
          <path
            d="M54 16 L50 12 C48 14, 50 18, 54 18 Z"
            fill="#F4A6BE"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.8"
          />
        </g>
      );

    case 5:
    default:
      // Style 5: Soft wavy shoulder-length hair flowing over back + mint headband
      return (
        <g>
          <path
            d="M16 28 C13 8, 83 8, 80 28 C84 46, 82 66, 73 66 C65 66, 62 58, 48 58 C34 58, 31 66, 23 66 C14 66, 12 46, 16 28 Z"
            fill="#52372A"
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
            strokeLinejoin="round"
          />
          <path
            d="M30 36 Q34 50 28 62"
            fill="none"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M66 36 Q62 50 68 62"
            fill="none"
            stroke="rgba(59, 40, 32, 0.4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M21 17 C31 7, 65 7, 75 17"
            fill="none"
            stroke="#7FC8D9"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M21 17 C31 7, 65 7, 75 17"
            fill="none"
            stroke={OUTLINE_COLOR}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      );
  }
};

const RaisedCheeringArm: React.FC<{
  shirtColor: string;
  shoulderX: number;
  handX: number;
}> = ({ shirtColor, shoulderX, handX }) => (
  <g>
    <line
      x1={shoulderX}
      y1="62"
      x2={handX}
      y2="41"
      stroke={OUTLINE_COLOR}
      strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
      strokeLinecap="round"
    />
    <line
      x1={shoulderX}
      y1="62"
      x2={handX}
      y2="41"
      stroke={shirtColor}
      strokeWidth="10"
      strokeLinecap="round"
    />
    <circle cx={handX} cy="41" r="4.3" fill={SKIN_COLOR} stroke={OUTLINE_COLOR} strokeWidth="2.1" />
  </g>
);

const GuestRankCape: React.FC<{ tier: GuestVisualTier }> = ({ tier }) => {
  if (tier === 'TOP_1') {
    return (
      <g>
        <path
          d="M27 59 Q48 64 69 59 L73 79 Q48 85 23 79 Z"
          fill="#D93B58"
          stroke={OUTLINE_COLOR}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M25 75 Q48 81 71 75"
          fill="none"
          stroke="#FFD24A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M35 59 Q48 64 61 59"
          fill="none"
          stroke="#FFD24A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (tier === 'TOP_2') {
    return (
      <g>
        <path
          d="M28 59 Q48 63 68 59 L71 77 Q48 82 25 77 Z"
          fill="#5B8EC9"
          stroke={OUTLINE_COLOR}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M27 73 Q48 78 69 73"
          fill="none"
          stroke="#DCEBFA"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (tier === 'TOP_3') {
    return (
      <path
        d="M33 58 Q48 64 63 58 L61 68 Q48 72 35 68 Z"
        fill="#D97E3E"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    );
  }
  return null;
};

const GuestRankHeadpiece: React.FC<{ tier: GuestVisualTier }> = ({ tier }) => {
  if (tier === 'TOP_1') {
    return (
      <g>
        <path
          d="M36 9 L39 0 L44 5 L48 -2 L52 5 L57 0 L60 9 Z"
          fill="#FFD24A"
          stroke={OUTLINE_COLOR}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="5.5" r="2.1" fill="#E84A6F" stroke={OUTLINE_COLOR} strokeWidth="1.2" />
      </g>
    );
  }
  if (tier === 'TOP_2') {
    return (
      <g>
        <path
          d="M38 9 L41 2 L45 6 L48 0 L51 6 L55 2 L58 9 Z"
          fill="#D4E6F8"
          stroke={OUTLINE_COLOR}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="6" r="1.8" fill="#5B8EC9" stroke={OUTLINE_COLOR} strokeWidth="1.1" />
      </g>
    );
  }
  if (tier === 'TOP_3') {
    return (
      <path
        d="M48 -1 L50.2 3.2 L54.8 3.8 L51.4 6.8 L52.2 11.2 L48 9 L43.8 11.2 L44.6 6.8 L41.2 3.8 L45.8 3.2 Z"
        fill="#E5985E"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    );
  }
  if (tier === 'VIP') {
    return (
      <path
        d="M27 11 L28.5 7.5 L30 11 L33.5 12.5 L30 14 L28.5 17.5 L27 14 L23.5 12.5 Z"
        fill="#FFD24A"
        stroke={OUTLINE_COLOR}
        strokeWidth="1.5"
      />
    );
  }
  return null;
};

export const StandingChibiSvg: React.FC<{
  shirtColor: string;
  bottomColor: string;
  styleIdx: number;
  tier: GuestVisualTier;
  isSignature: boolean;
  isHappy?: boolean;
  isPartyCheering?: boolean;
  isReaching?: boolean;
  holdingCupColor?: string;
  hasMultiCupTray?: boolean;
}> = ({
  shirtColor,
  bottomColor,
  styleIdx,
  tier,
  isSignature,
  isHappy = false,
  isPartyCheering = false,
  isReaching = false,
  holdingCupColor,
  hasMultiCupTray = false,
}) => {
  const tierSpec = GUEST_TIER_STYLES[tier];
  return (
    <svg
      viewBox="0 0 96 104"
      className="w-[122px] h-[132px] overflow-visible shrink-0"
      aria-hidden="true"
    >
      {/* Floor shadow beneath feet */}
      <ellipse cx="48" cy="98" rx="27" ry="5.5" fill="rgba(59, 40, 32, 0.22)" />

      {/* Tier floor rug: plain shadow for normal guests; gold/bronze/silver/royal for VIP & Top 1-2-3 */}
      {tierSpec.outerHaloStroke && (
        <ellipse
          cx="48"
          cy="98"
          rx={tierSpec.rugRx + 4}
          ry={tierSpec.rugRy + 1.8}
          fill="none"
          stroke={tierSpec.outerHaloStroke}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      )}
      {tierSpec.rugFill && tierSpec.rugStroke && (
        <ellipse
          cx="48"
          cy="98"
          rx={tierSpec.rugRx}
          ry={tierSpec.rugRy}
          fill={tierSpec.rugFill}
          stroke={tierSpec.rugStroke}
          strokeWidth="1.8"
        />
      )}

      {/* Sneaker heels from behind (soft rounded counter + heel pull tabs) */}
      <rect
        x="35"
        y="82"
        width="10"
        height="12"
        rx="4"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect
        x="51"
        y="82"
        width="10"
        height="12"
        rx="4"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <ellipse
        cx="40"
        cy="94"
        rx="8"
        ry="4.5"
        fill="#FFF9FA"
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect x="38.5" y="89" width="3" height="4" rx="1.5" fill={OUTLINE_COLOR} />
      <ellipse
        cx="56"
        cy="94"
        rx="8"
        ry="4.5"
        fill="#FFF9FA"
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />
      <rect x="54.5" y="89" width="3" height="4" rx="1.5" fill={OUTLINE_COLOR} />

      {/* Skirt / shorts viewed from behind */}
      <path
        d="M26 76 L70 76 L72 87 L24 87 Z"
        fill={bottomColor}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
        strokeLinejoin="round"
      />
      <path
        d="M32 79 Q36 83 40 79"
        fill="none"
        stroke="rgba(59, 40, 32, 0.3)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M56 79 Q60 83 64 79"
        fill="none"
        stroke="rgba(59, 40, 32, 0.3)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Pastel shirt torso viewed from back (width ~50px, rounded shoulders) */}
      <rect
        x="23"
        y="58"
        width="50"
        height="20"
        rx="9"
        fill={shirtColor}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />

      {/* Back neckline collar seam & subtle spine crease */}
      <path
        d="M36 58 Q48 62 60 58"
        fill="none"
        stroke={OUTLINE_COLOR}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="48"
        y1="62"
        x2="48"
        y2="76"
        stroke="rgba(59, 40, 32, 0.18)"
        strokeWidth="1.5"
      />

      {/* Royal cape / collar trim for Top 1-2-3 */}
      <GuestRankCape tier={tier} />

      {/* Snug short nape / neck connecting head and shirt */}
      <rect
        x="41"
        y="51"
        width="14"
        height="9"
        rx="3"
        fill={SKIN_COLOR}
        stroke={OUTLINE_COLOR}
        strokeWidth={CHIBI_STROKE_WIDTH}
      />

      {/* Left arm: raised cheerfully during party/dance, else angled forward towards bar counter */}
      {isPartyCheering && !holdingCupColor && !isReaching ? (
        <RaisedCheeringArm shirtColor={shirtColor} shoulderX={25} handX={12} />
      ) : (
        <>
          <rect
            x="15"
            y="60"
            width="10"
            height="19"
            rx="5"
            transform="rotate(12 20 62)"
            fill={shirtColor}
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="18"
            cy="78"
            r="4.2"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </>
      )}

      {/* Right arm: reaching eagerly before handoff, OR holding finished iced drink cup directly from shoulder to wrist */}
      {holdingCupColor ? (
        <g>
          {/* Sleeve connected seamlessly from right shoulder (65, 62) to wrist (79, 46) */}
          <line
            x1="65"
            y1="62"
            x2="79"
            y2="46"
            stroke={OUTLINE_COLOR}
            strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
            strokeLinecap="round"
          />
          <line
            x1="65"
            y1="62"
            x2="79"
            y2="46"
            stroke={shirtColor}
            strokeWidth="10"
            strokeLinecap="round"
          />
          {/* Finished Iced Drink Cup (or twin-cup tray for multi-cup batch handoff) centered cleanly inside customer's hand grip */}
          <g transform="translate(71, 24)">
            {hasMultiCupTray && (
              <g transform="translate(8, -2) scale(0.86)">
                <line
                  x1="11"
                  y1="11"
                  x2="9"
                  y2="1.5"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M4 13 L18 13 L16 32 L6 32 Z"
                  fill="#F7C95B"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
                <path
                  d="M4.5 12.5 A 6.5 6.5 0 0 1 17.5 12.5 Z"
                  fill="#FFFDF9"
                  fillOpacity="0.9"
                  stroke={OUTLINE_COLOR}
                  strokeWidth="1.8"
                />
              </g>
            )}
            {/* Angled straw */}
            <line
              x1="11"
              y1="11"
              x2="9"
              y2="1.5"
              stroke={OUTLINE_COLOR}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <line
              x1="11"
              y1="11"
              x2="9"
              y2="1.5"
              stroke={holdingCupColor}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Tapered clear drink cup body filled with recipe color */}
            <path
              d="M4 13 L18 13 L16 32 L6 32 Z"
              fill={holdingCupColor}
              stroke={OUTLINE_COLOR}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Creamy foam cap layer at top */}
            <path
              d="M4.6 13.5 L17.4 13.5 L17.1 16.8 L4.9 16.8 Z"
              fill="#FFF9F2"
            />
            {/* Subtle glass shine */}
            <line
              x1="7"
              y1="16"
              x2="8"
              y2="29"
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Dome lid & rim */}
            <path
              d="M4.5 12.5 A 6.5 6.5 0 0 1 17.5 12.5 Z"
              fill="#FFFDF9"
              fillOpacity="0.88"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.8"
            />
            <rect
              x="3.5"
              y="11.5"
              width="15"
              height="2.4"
              rx="1.2"
              fill="#FFFDF9"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.6"
            />
          </g>
          {/* Customer hand gripping side of cup at exact arm endpoint (79, 46) */}
          <circle
            cx="79"
            cy="46"
            r="4.4"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.1"
          />
        </g>
      ) : isReaching ? (
        <g>
          {/* Right arm reaching up toward counter rim while barista pushes drink forward */}
          <line
            x1="65"
            y1="62"
            x2="75"
            y2="49"
            stroke={OUTLINE_COLOR}
            strokeWidth={10 + CHIBI_STROKE_WIDTH * 2}
            strokeLinecap="round"
          />
          <line
            x1="65"
            y1="62"
            x2="75"
            y2="49"
            stroke={shirtColor}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <circle
            cx="75"
            cy="49"
            r="4.3"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </g>
      ) : isPartyCheering ? (
        <RaisedCheeringArm shirtColor={shirtColor} shoulderX={71} handX={84} />
      ) : (
        <g>
          <rect
            x="71"
            y="60"
            width="10"
            height="19"
            rx="5"
            transform="rotate(-12 76 62)"
            fill={shirtColor}
            stroke={OUTLINE_COLOR}
            strokeWidth={CHIBI_STROKE_WIDTH}
          />
          <circle
            cx="78"
            cy="78"
            r="4.2"
            fill={SKIN_COLOR}
            stroke={OUTLINE_COLOR}
            strokeWidth="2.2"
          />
        </g>
      )}

      {/* Head & Back-View Hairstyle (Facing towards bar counter) */}
      <ChibiBackViewHair styleIdx={styleIdx} />
      <GuestRankHeadpiece tier={tier} />

      {/* Celebration floating sparkles & hearts when happy / pickup */}
      {isHappy && (
        <g className="animate-pulse">
          {/* Heart on left */}
          <path
            d="M20 22 C17 18, 12 21, 15 25 L20 29 L25 25 C28 21, 23 18, 20 22 Z"
            fill="#F48BA3"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.6"
          />
          {/* Star sparkle on right */}
          <path
            d="M78 17 L80 13 L82 17 L86 19 L82 21 L80 25 L78 21 L74 19 Z"
            fill="#F7C95B"
            stroke={OUTLINE_COLOR}
            strokeWidth="1.6"
          />
          {/* Happy sipping music note & extra gold sparkle on Signature cups */}
          {holdingCupColor && (
            <text
              x="12"
              y="13"
              fontSize="11"
              fontWeight="900"
              fill="#E84A6F"
              stroke="#FFFDF9"
              strokeWidth="0.6"
            >
              ♪
            </text>
          )}
          {isSignature && (
            <path
              d="M48 6 L50 2 L52 6 L56 8 L52 10 L50 14 L48 10 L44 8 Z"
              fill="#FFD24A"
              stroke={OUTLINE_COLOR}
              strokeWidth="1.5"
            />
          )}
        </g>
      )}
    </svg>
  );
};
