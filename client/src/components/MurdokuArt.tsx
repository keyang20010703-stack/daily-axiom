import React from 'react';

// Bespoke cozy storybook SVG portraits & Victorian manor furniture illustrations for Murdoku Mystery

export const SuspectPortrait: React.FC<{ suspectId: string; size?: number }> = ({
  suspectId,
  size = 44,
}) => {
  const s = size;
  switch (suspectId) {
    case 'finch': // Prof. Finch — Emerald tweed, gold round spectacles, silver hair, bow tie
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#E3F2EC" stroke="#1E7F5C" strokeWidth="3" />
          {/* Tweed shoulders */}
          <path d="M12 58 C14 45 50 45 52 58" fill="#1E7F5C" stroke="#1B2430" strokeWidth="2" />
          {/* Collar & bow tie */}
          <polygon points="27,48 32,53 37,48" fill="#FAF8F3" />
          <polygon points="24,49 32,52 24,55" fill="#B8323B" stroke="#1B2430" strokeWidth="1.2" />
          <polygon points="40,49 32,52 40,55" fill="#B8323B" stroke="#1B2430" strokeWidth="1.2" />
          <circle cx="32" cy="52" r="2.2" fill="#D99B26" />
          {/* Silver wavy hair */}
          <path d="M17 31 C15 16 24 11 32 11 C40 11 49 16 47 31" fill="#CBD5E1" stroke="#1B2430" strokeWidth="2" />
          {/* Face */}
          <circle cx="32" cy="32" r="13.5" fill="#FAD7B8" stroke="#1B2430" strokeWidth="2" />
          {/* Hair tuft */}
          <path d="M20 24 Q26 16 34 19 Q41 16 45 24" fill="#CBD5E1" stroke="#1B2430" strokeWidth="1.8" />
          {/* Round gold glasses */}
          <circle cx="26.5" cy="32" r="4.6" fill="#FFFFFF99" stroke="#C47A1C" strokeWidth="2" />
          <circle cx="37.5" cy="32" r="4.6" fill="#FFFFFF99" stroke="#C47A1C" strokeWidth="2" />
          <line x1="31.1" y1="32" x2="32.9" y2="32" stroke="#C47A1C" strokeWidth="2" />
          <circle cx="26.5" cy="32" r="1.6" fill="#1B2430" />
          <circle cx="37.5" cy="32" r="1.6" fill="#1B2430" />
          {/* Gentle scholarly smile */}
          <path d="M28 39 Q32 42 36 39" stroke="#1B2430" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'sterling': // Lady Sterling — Crimson feathered cloche hat, pearl necklace, regal charm
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#FAE8EA" stroke="#B8323B" strokeWidth="3" />
          {/* Crimson evening coat */}
          <path d="M12 58 C15 45 49 45 52 58" fill="#B8323B" stroke="#1B2430" strokeWidth="2" />
          {/* Pearl necklace */}
          <circle cx="26" cy="49" r="2" fill="#FFFDF8" stroke="#94A3B8" strokeWidth="0.8" />
          <circle cx="30" cy="51" r="2" fill="#FFFDF8" stroke="#94A3B8" strokeWidth="0.8" />
          <circle cx="34" cy="51" r="2" fill="#FFFDF8" stroke="#94A3B8" strokeWidth="0.8" />
          <circle cx="38" cy="49" r="2" fill="#FFFDF8" stroke="#94A3B8" strokeWidth="0.8" />
          {/* Dark bob hair */}
          <path d="M18 35 C17 24 22 18 32 18 C42 18 47 24 46 35 C46 41 42 43 40 42 L24 42 C22 43 18 41 18 35 Z" fill="#2D232E" stroke="#1B2430" strokeWidth="1.8" />
          {/* Face */}
          <circle cx="32" cy="34" r="12" fill="#FCE0C8" stroke="#1B2430" strokeWidth="1.8" />
          {/* Vintage Crimson Hat + Cream Feather */}
          <path d="M15 26 Q32 10 49 26 Q32 30 15 26 Z" fill="#B8323B" stroke="#1B2430" strokeWidth="2" />
          <path d="M19 24 C20 13 44 13 45 24" fill="#9A242C" stroke="#1B2430" strokeWidth="1.8" />
          <path d="M41 21 Q51 11 54 16 Q49 22 42 23 Z" fill="#FEF3C7" stroke="#D99B26" strokeWidth="1.4" />
          {/* Eyes & Smile */}
          <circle cx="27.5" cy="33" r="1.7" fill="#1B2430" />
          <circle cx="36.5" cy="33" r="1.7" fill="#1B2430" />
          <circle cx="24" cy="36.5" r="2" fill="#F472B644" />
          <circle cx="40" cy="36.5" r="2" fill="#F472B644" />
          <path d="M29 39.5 Q32 42 35 39.5" stroke="#B8323B" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'bruno': // Chef Bruno — Tall white chef toque, cheerful handlebar moustache, warm neckerchief
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#FDF3DC" stroke="#C47A1C" strokeWidth="3" />
          {/* Chef jacket */}
          <path d="M12 58 C14 45 50 45 52 58" fill="#FFFFFF" stroke="#1B2430" strokeWidth="2" />
          {/* Amber scarf */}
          <path d="M24 47 Q32 54 40 47 L37 53 L27 53 Z" fill="#C47A1C" stroke="#1B2430" strokeWidth="1.4" />
          {/* Face */}
          <circle cx="32" cy="35" r="12.5" fill="#F5C7A3" stroke="#1B2430" strokeWidth="2" />
          {/* Puffy White Chef Toque */}
          <path d="M20 25 C15 20 18 11 25 12 C27 7 37 7 39 12 C46 11 49 20 44 25 Z" fill="#FFFFFF" stroke="#1B2430" strokeWidth="2" />
          <rect x="21" y="23" width="22" height="5" rx="2" fill="#F1F5F9" stroke="#1B2430" strokeWidth="1.8" />
          {/* Cheerful Eyes & Rosy Cheeks */}
          <circle cx="27" cy="33" r="1.8" fill="#1B2430" />
          <circle cx="37" cy="33" r="1.8" fill="#1B2430" />
          <circle cx="23.5" cy="36" r="2.2" fill="#FB718555" />
          <circle cx="40.5" cy="36" r="2.2" fill="#FB718555" />
          {/* Handlebar Moustache */}
          <path d="M32 37 C29 35 24 39 21 36 C22 41 28 42 32 39 C36 42 42 41 43 36 C40 39 35 35 32 37 Z" fill="#5C3A21" stroke="#1B2430" strokeWidth="1.3" />
        </svg>
      );

    case 'ada': // Curator Ada — Teal beret, auburn bun, tortoiseshell glasses, golden magnifying brooch
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#E4F1F6" stroke="#1A6B8A" strokeWidth="3" />
          {/* Teal coat */}
          <path d="M12 58 C14 45 50 45 52 58" fill="#1A6B8A" stroke="#1B2430" strokeWidth="2" />
          <circle cx="32" cy="52" r="3" fill="#F5C451" stroke="#1B2430" strokeWidth="1.3" />
          {/* Auburn hair + side bun */}
          <circle cx="46" cy="32" r="6" fill="#9A3412" stroke="#1B2430" strokeWidth="1.8" />
          <circle cx="32" cy="33" r="14" fill="#9A3412" stroke="#1B2430" strokeWidth="1.8" />
          {/* Face */}
          <circle cx="32" cy="34" r="12" fill="#FCE0C8" stroke="#1B2430" strokeWidth="1.8" />
          {/* Teal artist beret */}
          <path d="M16 25 C17 14 43 12 48 23 Q32 28 16 25 Z" fill="#1A6B8A" stroke="#1B2430" strokeWidth="2" />
          <line x1="31" y1="15" x2="33" y2="11" stroke="#1B2430" strokeWidth="2.2" strokeLinecap="round" />
          {/* Stylish glasses */}
          <rect x="22" y="30" width="8.5" height="6.5" rx="3" fill="#FFFFFF88" stroke="#451A03" strokeWidth="1.8" />
          <rect x="33.5" y="30" width="8.5" height="6.5" rx="3" fill="#FFFFFF88" stroke="#451A03" strokeWidth="1.8" />
          <line x1="30.5" y1="33" x2="33.5" y2="33" stroke="#451A03" strokeWidth="1.8" />
          <circle cx="26.2" cy="33.2" r="1.5" fill="#1B2430" />
          <circle cx="37.7" cy="33.2" r="1.5" fill="#1B2430" />
          <path d="M29 40.5 Q32 42.8 35 40.5" stroke="#1B2430" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'reed': // Capt. Reed — Plum naval captain cap with gold anchor, neat beard
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#EFEAF6" stroke="#6D4C9E" strokeWidth="3" />
          {/* Naval jacket & gold epaulets */}
          <path d="M12 58 C14 45 50 45 52 58" fill="#4C3575" stroke="#1B2430" strokeWidth="2" />
          <rect x="14" y="48" width="9" height="4" rx="2" fill="#F5C451" stroke="#1B2430" strokeWidth="1.2" />
          <rect x="41" y="48" width="9" height="4" rx="2" fill="#F5C451" stroke="#1B2430" strokeWidth="1.2" />
          {/* Face */}
          <circle cx="32" cy="34" r="12.5" fill="#E8B894" stroke="#1B2430" strokeWidth="2" />
          {/* Sculpted Beard */}
          <path d="M20 35 C20 45 26 48 32 48 C38 48 44 45 44 35 C41 40 37 41 32 41 C27 41 23 40 20 35 Z" fill="#3B2F2F" stroke="#1B2430" strokeWidth="1.5" />
          {/* Peaked Captain Cap */}
          <path d="M17 24 L21 13 L43 13 L47 24 Z" fill="#4C3575" stroke="#1B2430" strokeWidth="2" />
          <path d="M16 24 Q32 29 48 24 L46 27 Q32 31 18 27 Z" fill="#1B2430" />
          <circle cx="32" cy="18.5" r="3.2" fill="#F5C451" />
          {/* Eyes & Smile */}
          <circle cx="27" cy="33" r="1.8" fill="#1B2430" />
          <circle cx="37" cy="33" r="1.8" fill="#1B2430" />
          <path d="M29 38.5 Q32 40.5 35 38.5" stroke="#FAF8F3" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    default: // Dean Miles — Slate waistcoat, golden monocle & chain
      return (
        <svg width={s} height={s} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="30" fill="#E7EEF3" stroke="#2F4858" strokeWidth="3" />
          <path d="M12 58 C14 45 50 45 52 58" fill="#2F4858" stroke="#1B2430" strokeWidth="2" />
          <polygon points="27,48 32,57 37,48" fill="#FAF8F3" />
          <line x1="32" y1="49" x2="32" y2="57" stroke="#C47A1C" strokeWidth="2.4" />
          {/* Neat parted hair */}
          <path d="M18 31 C18 16 25 12 33 12 C42 12 46 18 46 31" fill="#475569" stroke="#1B2430" strokeWidth="2" />
          <circle cx="32" cy="33" r="12.5" fill="#F8D4B4" stroke="#1B2430" strokeWidth="2" />
          <path d="M20 25 Q30 17 44 24" fill="#475569" stroke="#1B2430" strokeWidth="1.6" />
          {/* Eyes + Golden Monocle on right eye */}
          <circle cx="27" cy="32.5" r="1.7" fill="#1B2430" />
          <circle cx="37.5" cy="32.5" r="5" fill="#FEF9C366" stroke="#D99B26" strokeWidth="2" />
          <circle cx="37.5" cy="32.5" r="1.7" fill="#1B2430" />
          <path d="M42.5 34 Q45 43 41 51" stroke="#D99B26" strokeWidth="1.4" strokeDasharray="2 1.5" fill="none" />
          <path d="M28.5 39.5 Q32 41.5 35.5 39.5" stroke="#1B2430" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
};

export const ManorObjectArt: React.FC<{ icon: string; size?: number }> = ({ icon, size = 38 }) => {
  const s = size;
  switch (icon) {
    case 'artifact': // Golden Artifact on Crimson Velvet Pedestal
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="8" y="29" width="32" height="12" rx="4" fill="#9A242C" stroke="#1B2430" strokeWidth="2" />
          <rect x="11" y="26" width="26" height="6" rx="2" fill="#B8323B" stroke="#F5C451" strokeWidth="1.5" />
          <circle cx="24" cy="18" r="10" fill="#FDE047" stroke="#92400E" strokeWidth="2" />
          <polygon points="24,10 26.5,16 32,18 26.5,20 24,26 21.5,20 16,18 21.5,16" fill="#B8323B" />
          <circle cx="11" cy="11" r="2" fill="#F59E0B" />
          <circle cx="38" cy="12" r="1.7" fill="#F59E0B" />
        </svg>
      );

    case 'bookshelf':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="6" y="7" width="36" height="34" rx="3" fill="#7C4A26" stroke="#1B2430" strokeWidth="2" />
          <rect x="10" y="11" width="28" height="11" fill="#3E2514" />
          <rect x="10" y="26" width="28" height="11" fill="#3E2514" />
          {/* Top books */}
          <rect x="11" y="13" width="5" height="9" fill="#B8323B" />
          <rect x="17" y="12" width="5" height="10" fill="#1E7F5C" />
          <rect x="23" y="14" width="6" height="8" fill="#D99B26" />
          <rect x="30" y="12" width="7" height="10" fill="#1A6B8A" />
          {/* Bottom books */}
          <rect x="11" y="27" width="6" height="10" fill="#6D4C9E" />
          <rect x="18" y="29" width="5" height="8" fill="#C47A1C" />
          <rect x="24" y="27" width="6" height="10" fill="#B8323B" />
          <rect x="31" y="28" width="6" height="9" fill="#1E7F5C" />
        </svg>
      );

    case 'fireplace':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="6" y="12" width="36" height="29" rx="3" fill="#9A5B4B" stroke="#1B2430" strokeWidth="2" />
          <rect x="4" y="9" width="40" height="5" rx="2" fill="#5C3A21" stroke="#1B2430" strokeWidth="1.8" />
          <path d="M15 41 L15 24 C15 18 33 18 33 24 L33 41 Z" fill="#1E2430" />
          <path d="M24 23 C28 28 30 33 24 38 C18 33 20 28 24 23 Z" fill="#F97316" />
          <path d="M24 29 C26 32 27 35 24 38 C21 35 22 32 24 29 Z" fill="#FDE047" />
        </svg>
      );

    case 'telescope':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <line x1="23" y1="25" x2="14" y2="41" stroke="#5C3A21" strokeWidth="3" strokeLinecap="round" />
          <line x1="25" y1="25" x2="34" y2="41" stroke="#5C3A21" strokeWidth="3" strokeLinecap="round" />
          <line x1="24" y1="25" x2="24" y2="40" stroke="#7C4A26" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="rotate(-24 24 20)">
            <rect x="10" y="15" width="28" height="8" rx="3" fill="#E5A93C" stroke="#1B2430" strokeWidth="2" />
            <rect x="34" y="13.5" width="6" height="11" rx="2" fill="#38BDF8" stroke="#1B2430" strokeWidth="1.8" />
          </g>
        </svg>
      );

    case 'fountain':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <ellipse cx="24" cy="31" rx="18" ry="10" fill="#CBD5E1" stroke="#1B2430" strokeWidth="2" />
          <ellipse cx="24" cy="30" rx="14" ry="7" fill="#38BDF8" />
          <rect x="21" y="16" width="6" height="14" rx="2" fill="#94A3B8" stroke="#1B2430" strokeWidth="1.6" />
          <path d="M24 16 Q16 9 13 24" stroke="#E0F2FE" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M24 16 Q32 9 35 24" stroke="#E0F2FE" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'globe':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <path d="M16 40 L32 40 M24 34 L24 40" stroke="#7C4A26" strokeWidth="3" strokeLinecap="round" />
          <path d="M14 11 A 14 14 0 1 0 34 31" stroke="#D99B26" strokeWidth="2.6" fill="none" />
          <circle cx="24" cy="21" r="11" fill="#38BDF8" stroke="#1B2430" strokeWidth="2" />
          <path d="M18 17 Q22 14 26 17 Q28 21 23 24 Q19 23 18 17 Z" fill="#1E7F5C" />
          <path d="M28 23 Q31 22 32 26 Q29 29 27 26 Z" fill="#1E7F5C" />
        </svg>
      );

    case 'clock':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="13" y="6" width="22" height="36" rx="4" fill="#6B3E26" stroke="#1B2430" strokeWidth="2" />
          <circle cx="24" cy="17" r="7" fill="#FAF8F3" stroke="#D99B26" strokeWidth="2" />
          <line x1="24" y1="17" x2="24" y2="12.5" stroke="#1B2430" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="24" y1="17" x2="28" y2="18.5" stroke="#B8323B" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="19" y="27" width="10" height="11" rx="2" fill="#29170D" />
          <line x1="24" y1="27" x2="24" y2="34" stroke="#F5C451" strokeWidth="1.6" />
          <circle cx="24" cy="35" r="2.5" fill="#F5C451" />
        </svg>
      );

    case 'cat': // Cozy curled orange tabby sleeping cat on teal cushion!
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <ellipse cx="24" cy="30" rx="17" ry="11" fill="#1A6B8A" stroke="#1B2430" strokeWidth="2" />
          <ellipse cx="24" cy="29" rx="12" ry="8" fill="#F59E0B" stroke="#1B2430" strokeWidth="1.8" />
          <circle cx="17" cy="25" r="6" fill="#F59E0B" stroke="#1B2430" strokeWidth="1.8" />
          <polygon points="12,21 14,15 18,19" fill="#F59E0B" stroke="#1B2430" strokeWidth="1.4" />
          <polygon points="18,19 22,15 22,21" fill="#F59E0B" stroke="#1B2430" strokeWidth="1.4" />
          <path d="M14.5 25 Q16 26.5 17.5 25" stroke="#1B2430" strokeWidth="1.4" fill="none" />
          <path d="M19 25 Q20.5 26.5 22 25" stroke="#1B2430" strokeWidth="1.4" fill="none" />
          <path d="M34 27 Q39 22 35 19" stroke="#D97706" strokeWidth="3" strokeLinecap="round" fill="none" />
          <text x="29" y="14" fill="#1A6B8A" fontSize="9" fontWeight="800" fontFamily="sans-serif">zZ</text>
        </svg>
      );

    case 'plant': // Potted Fern
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <path d="M16 28 L32 28 L29 41 L19 41 Z" fill="#C26D4A" stroke="#1B2430" strokeWidth="2" />
          <rect x="14" y="25" width="20" height="4" rx="1.5" fill="#D97757" stroke="#1B2430" strokeWidth="1.8" />
          <path d="M24 25 C15 22 10 14 14 10 C19 10 22 16 24 25 Z" fill="#1E7F5C" stroke="#1B2430" strokeWidth="1.5" />
          <path d="M24 25 C33 22 38 14 34 10 C29 10 26 16 24 25 Z" fill="#15803D" stroke="#1B2430" strokeWidth="1.5" />
          <path d="M24 25 C20 15 22 7 24 6 C26 7 28 15 24 25 Z" fill="#22C55E" stroke="#1B2430" strokeWidth="1.5" />
        </svg>
      );

    case 'chair': // Sittable classic wooden study chair with cushioned emerald seat!
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          {/* Wooden back frame */}
          <rect x="12" y="6" width="24" height="16" rx="4" fill="#8B5A2B" stroke="#1B2430" strokeWidth="2" />
          <rect x="16" y="10" width="16" height="9" rx="2" fill="#B57B45" stroke="#5C3A21" strokeWidth="1.2" />
          {/* Cushioned seat */}
          <rect x="10" y="21" width="28" height="14" rx="4" fill="#1E7F5C" stroke="#1B2430" strokeWidth="2" />
          <rect x="14" y="24" width="20" height="8" rx="2" fill="#2FA378" />
          {/* Front wooden legs */}
          <rect x="12" y="35" width="4.5" height="7" rx="1.5" fill="#6B3E26" stroke="#1B2430" strokeWidth="1.6" />
          <rect x="31.5" y="35" width="4.5" height="7" rx="1.5" fill="#6B3E26" stroke="#1B2430" strokeWidth="1.6" />
        </svg>
      );

    case 'sofa': // Sittable plush Victorian two-seat sofa with rolled arms & tufted cushions!
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          {/* Tufted velvet backrest */}
          <rect x="8" y="9" width="32" height="17" rx="6" fill="#882436" stroke="#1B2430" strokeWidth="2" />
          <circle cx="17" cy="17" r="1.6" fill="#5E1523" />
          <circle cx="24" cy="17" r="1.6" fill="#5E1523" />
          <circle cx="31" cy="17" r="1.6" fill="#5E1523" />
          {/* Two seat cushions */}
          <rect x="10" y="24" width="14" height="12" rx="3" fill="#B8323B" stroke="#1B2430" strokeWidth="1.8" />
          <rect x="24" y="24" width="14" height="12" rx="3" fill="#B8323B" stroke="#1B2430" strokeWidth="1.8" />
          {/* Rolled armrests */}
          <rect x="4" y="18" width="7.5" height="18" rx="3.5" fill="#6F1B2B" stroke="#1B2430" strokeWidth="1.8" />
          <rect x="36.5" y="18" width="7.5" height="18" rx="3.5" fill="#6F1B2B" stroke="#1B2430" strokeWidth="1.8" />
          {/* Short turned wooden feet */}
          <rect x="9" y="36" width="4" height="5" rx="1.2" fill="#5C3A21" stroke="#1B2430" strokeWidth="1.4" />
          <rect x="35" y="36" width="4" height="5" rx="1.2" fill="#5C3A21" stroke="#1B2430" strokeWidth="1.4" />
        </svg>
      );

    case 'vase': // Elegant blue-and-white porcelain vase on wooden stand with sprigs!
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          {/* Botanical sprigs peeking from rim */}
          <path d="M24 13 C20 8 15 7 15 4 C19 4 22 7 24 12 Z" fill="#1E7F5C" stroke="#1B2430" strokeWidth="1.2" />
          <path d="M24 13 C28 8 33 7 33 4 C29 4 26 7 24 12 Z" fill="#2FA378" stroke="#1B2430" strokeWidth="1.2" />
          <circle cx="24" cy="7" r="2.6" fill="#F5C451" stroke="#92400E" strokeWidth="1.1" />
          {/* Vase rim & neck */}
          <rect x="18" y="11" width="12" height="4" rx="2" fill="#E0F2FE" stroke="#1B2430" strokeWidth="1.8" />
          <path d="M20 15 L28 15 L30 20 L18 20 Z" fill="#F8FAFC" stroke="#1B2430" strokeWidth="1.8" />
          {/* Porcelain belly with cobalt motif */}
          <path d="M18 20 C12 24 12 34 18 37 L30 37 C36 34 36 24 30 20 Z" fill="#F8FAFC" stroke="#1B2430" strokeWidth="2" />
          <path d="M14.8 27 Q24 31 33.2 27" stroke="#1D4ED8" strokeWidth="2.2" fill="none" />
          <circle cx="24" cy="25" r="2.3" fill="#2563EB" />
          <circle cx="18.5" cy="31.5" r="1.5" fill="#2563EB" />
          <circle cx="29.5" cy="31.5" r="1.5" fill="#2563EB" />
          {/* Wooden display base */}
          <rect x="15" y="37" width="18" height="4.5" rx="2" fill="#6B3E26" stroke="#1B2430" strokeWidth="1.8" />
        </svg>
      );

    case 'armchair':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="11" y="10" width="26" height="22" rx="6" fill="#9A242C" stroke="#1B2430" strokeWidth="2" />
          <rect x="13" y="23" width="22" height="14" rx="4" fill="#B8323B" stroke="#1B2430" strokeWidth="2" />
          <rect x="7" y="19" width="7" height="18" rx="3" fill="#7F1D1D" stroke="#1B2430" strokeWidth="1.8" />
          <rect x="34" y="19" width="7" height="18" rx="3" fill="#7F1D1D" stroke="#1B2430" strokeWidth="1.8" />
        </svg>
      );

    case 'table':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="15" fill="#C68B59" stroke="#1B2430" strokeWidth="2" />
          <circle cx="24" cy="24" r="11" fill="#D8A474" stroke="#8C5832" strokeWidth="1.2" />
          <circle cx="21" cy="22" r="4.5" fill="#FAF8F3" stroke="#1A6B8A" strokeWidth="1.5" />
          <circle cx="30" cy="27" r="3" fill="#FAF8F3" stroke="#B8323B" strokeWidth="1.4" />
        </svg>
      );

    case 'lamp':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="18" r="14" fill="rgba(253, 224, 71, 0.28)" />
          <line x1="24" y1="22" x2="24" y2="39" stroke="#B45309" strokeWidth="3" />
          <ellipse cx="24" cy="40" rx="8" ry="3" fill="#D99B26" stroke="#1B2430" strokeWidth="1.6" />
          <path d="M14 23 L18 11 L30 11 L34 23 Z" fill="#FDE68A" stroke="#1B2430" strokeWidth="2" />
        </svg>
      );

    case 'rug': // Walkable ornate Persian rug!
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" fill="none">
          <rect x="6" y="10" width="36" height="28" rx="3" fill="#9A242C44" stroke="#9A242C" strokeWidth="1.8" strokeDasharray="3 2" />
          <rect x="11" y="14" width="26" height="20" fill="#D99B2633" stroke="#B45309" strokeWidth="1.2" />
          <polygon points="24,16 32,24 24,32 16,24" fill="#B8323B55" stroke="#9A242C" strokeWidth="1.2" />
        </svg>
      );

    default:
      return null;
  }
};

export function getRoomFloorStyle(floor: string | undefined, bg: string): React.CSSProperties {
  if (floor === 'wood') {
    return {
      backgroundColor: bg,
      backgroundImage: 'repeating-linear-gradient(0deg, rgba(124,74,38,0.08) 0px, rgba(124,74,38,0.08) 1px, transparent 1px, transparent 14px)',
    };
  }
  if (floor === 'botanical' || floor === 'marble') {
    return {
      backgroundColor: bg,
      backgroundImage:
        'linear-gradient(45deg, rgba(22,29,43,0.04) 25%, transparent 25%), linear-gradient(-45deg, rgba(22,29,43,0.04) 25%, transparent 25%)',
      backgroundSize: '20px 20px',
    };
  }
  if (floor === 'starlight') {
    return {
      backgroundColor: bg,
      backgroundImage: 'radial-gradient(rgba(26,107,138,0.12) 1.2px, transparent 1.2px)',
      backgroundSize: '14px 14px',
    };
  }
  return {
    backgroundColor: bg,
    backgroundImage: 'repeating-linear-gradient(90deg, rgba(139,92,46,0.06) 0px, rgba(139,92,46,0.06) 1px, transparent 1px, transparent 16px)',
  };
}
