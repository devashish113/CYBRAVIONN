import React, { useRef, useState, useCallback, MouseEvent } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { cyberAudio } from '../utils/cyberAudio';

interface Ripple {
  id: number;
  x: number;
  y: number;
}

export type PolygonGlowColor = 'blue' | 'orange' | 'purple' | 'cyan';

export interface PolygonHexCardProps {
  title: string;
  tag: string;
  subtitle?: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  image?: string;
  standards?: string[];
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  isDarkMode?: boolean;
  glowColor?: PolygonGlowColor;
}

export const PolygonHexCard: React.FC<PolygonHexCardProps> = ({
  title,
  tag,
  subtitle,
  desc,
  icon: Icon,
  image: _image,
  standards,
  actionLabel = 'Explore Capabilities',
  onAction,
  className = '',
  isDarkMode = true,
  glowColor = 'blue',
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const lastRippleTime = useRef<number>(0);

  // Thematic brand color palettes strictly harmonized with Cybravions design system
  const themePalette = {
    blue: {
      borderDarkHover: 'hover:border-blue-500/70',
      borderLightHover: 'hover:border-blue-500/70',
      shadowDarkHover: 'hover:shadow-[0_16px_36px_rgba(59,130,246,0.22)]',
      shadowLightHover: 'hover:shadow-[0_16px_32px_rgba(37,99,235,0.14)]',
      chamberDark: 'bg-blue-500/20 border-blue-500/40 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.3)]',
      chamberLight: 'bg-blue-50 border-blue-200 text-blue-600 shadow-sm',
      tagDark: 'border-blue-500/40 bg-blue-500/15 text-blue-300 shadow-[0_0_10px_rgba(59,130,246,0.2)]',
      tagLight: 'border-blue-300 bg-blue-50 text-blue-700',
      titleHoverDark: 'group-hover:text-blue-400',
      titleHoverLight: 'group-hover:text-blue-600',
      subtitleDark: 'text-sky-400',
      subtitleLight: 'text-blue-600',
      btnDark: 'bg-blue-600/20 hover:bg-gradient-to-r hover:from-blue-600 hover:to-indigo-600 text-blue-300 hover:text-white border-blue-500/40 hover:border-blue-400/50 hover:shadow-[0_0_18px_rgba(59,130,246,0.5)]',
      btnLight: 'bg-slate-100 hover:bg-gradient-to-r hover:from-blue-600 hover:to-indigo-600 text-slate-800 hover:text-white border-slate-300 hover:border-blue-500 hover:shadow-md hover:shadow-blue-500/30',
      dotColor: 'bg-blue-400',
      glowRing: 'ring-blue-500/30',
      rippleDark: 'radial-gradient(circle, rgba(59,130,246,0.30) 0%, rgba(59,130,246,0.06) 45%, transparent 70%)',
      rippleLight: 'radial-gradient(circle, rgba(37,99,235,0.20) 0%, rgba(37,99,235,0.04) 45%, transparent 70%)',
      cursorGlareDark: 'radial-gradient(circle, rgba(59,130,246,0.14) 0%, transparent 65%)',
      cursorGlareLight: 'radial-gradient(circle, rgba(37,99,235,0.08) 0%, transparent 65%)',
    },
    orange: {
      borderDarkHover: 'hover:border-orange-500/70',
      borderLightHover: 'hover:border-orange-500/70',
      shadowDarkHover: 'hover:shadow-[0_16px_36px_rgba(249,115,22,0.22)]',
      shadowLightHover: 'hover:shadow-[0_16px_32px_rgba(234,88,12,0.14)]',
      chamberDark: 'bg-orange-500/20 border-orange-500/40 text-orange-400 shadow-[0_0_15px_rgba(249,115,22,0.3)]',
      chamberLight: 'bg-orange-50 border-orange-200 text-orange-600 shadow-sm',
      tagDark: 'border-orange-500/40 bg-orange-500/15 text-orange-300 shadow-[0_0_10px_rgba(249,115,22,0.2)]',
      tagLight: 'border-orange-300 bg-orange-50 text-orange-700',
      titleHoverDark: 'group-hover:text-orange-400',
      titleHoverLight: 'group-hover:text-orange-600',
      subtitleDark: 'text-orange-400',
      subtitleLight: 'text-orange-600',
      btnDark: 'bg-orange-600/20 hover:bg-gradient-to-r hover:from-orange-500 hover:to-amber-600 text-orange-300 hover:text-white border-orange-500/40 hover:border-orange-400/50 hover:shadow-[0_0_18px_rgba(249,115,22,0.5)]',
      btnLight: 'bg-slate-100 hover:bg-gradient-to-r hover:from-orange-500 hover:to-amber-600 text-slate-800 hover:text-white border-slate-300 hover:border-orange-500 hover:shadow-md hover:shadow-orange-500/30',
      dotColor: 'bg-orange-400',
      glowRing: 'ring-orange-500/30',
      rippleDark: 'radial-gradient(circle, rgba(249,115,22,0.30) 0%, rgba(249,115,22,0.06) 45%, transparent 70%)',
      rippleLight: 'radial-gradient(circle, rgba(234,88,12,0.20) 0%, rgba(234,88,12,0.04) 45%, transparent 70%)',
      cursorGlareDark: 'radial-gradient(circle, rgba(249,115,22,0.14) 0%, transparent 65%)',
      cursorGlareLight: 'radial-gradient(circle, rgba(234,88,12,0.08) 0%, transparent 65%)',
    },
    purple: {
      borderDarkHover: 'hover:border-purple-500/70',
      borderLightHover: 'hover:border-purple-500/70',
      shadowDarkHover: 'hover:shadow-[0_16px_36px_rgba(139,92,246,0.22)]',
      shadowLightHover: 'hover:shadow-[0_16px_32px_rgba(124,58,237,0.14)]',
      chamberDark: 'bg-purple-500/20 border-purple-500/40 text-purple-400 shadow-[0_0_15px_rgba(139,92,246,0.3)]',
      chamberLight: 'bg-purple-50 border-purple-200 text-purple-600 shadow-sm',
      tagDark: 'border-purple-500/40 bg-purple-500/15 text-purple-300 shadow-[0_0_10px_rgba(139,92,246,0.2)]',
      tagLight: 'border-purple-300 bg-purple-50 text-purple-700',
      titleHoverDark: 'group-hover:text-purple-400',
      titleHoverLight: 'group-hover:text-purple-600',
      subtitleDark: 'text-purple-400',
      subtitleLight: 'text-purple-600',
      btnDark: 'bg-purple-600/20 hover:bg-gradient-to-r hover:from-purple-600 hover:to-indigo-600 text-purple-300 hover:text-white border-purple-500/40 hover:border-purple-400/50 hover:shadow-[0_0_18px_rgba(139,92,246,0.5)]',
      btnLight: 'bg-slate-100 hover:bg-gradient-to-r hover:from-purple-600 hover:to-indigo-600 text-slate-800 hover:text-white border-slate-300 hover:border-purple-500 hover:shadow-md hover:shadow-purple-500/30',
      dotColor: 'bg-purple-400',
      glowRing: 'ring-purple-500/30',
      rippleDark: 'radial-gradient(circle, rgba(139,92,246,0.30) 0%, rgba(139,92,246,0.06) 45%, transparent 70%)',
      rippleLight: 'radial-gradient(circle, rgba(124,58,237,0.20) 0%, rgba(124,58,237,0.04) 45%, transparent 70%)',
      cursorGlareDark: 'radial-gradient(circle, rgba(139,92,246,0.14) 0%, transparent 65%)',
      cursorGlareLight: 'radial-gradient(circle, rgba(124,58,237,0.08) 0%, transparent 65%)',
    },
    cyan: {
      borderDarkHover: 'hover:border-cyan-500/70',
      borderLightHover: 'hover:border-cyan-500/70',
      shadowDarkHover: 'hover:shadow-[0_16px_36px_rgba(6,182,212,0.22)]',
      shadowLightHover: 'hover:shadow-[0_16px_32px_rgba(8,145,178,0.14)]',
      chamberDark: 'bg-cyan-500/20 border-cyan-500/40 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]',
      chamberLight: 'bg-cyan-50 border-cyan-200 text-cyan-600 shadow-sm',
      tagDark: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.2)]',
      tagLight: 'border-cyan-300 bg-cyan-50 text-cyan-700',
      titleHoverDark: 'group-hover:text-cyan-400',
      titleHoverLight: 'group-hover:text-cyan-600',
      subtitleDark: 'text-cyan-400',
      subtitleLight: 'text-cyan-600',
      btnDark: 'bg-cyan-600/20 hover:bg-gradient-to-r hover:from-cyan-600 hover:to-blue-600 text-cyan-300 hover:text-white border-cyan-500/40 hover:border-cyan-400/50 hover:shadow-[0_0_18px_rgba(6,182,212,0.5)]',
      btnLight: 'bg-slate-100 hover:bg-gradient-to-r hover:from-cyan-600 hover:to-blue-600 text-slate-800 hover:text-white border-slate-300 hover:border-cyan-500 hover:shadow-md hover:shadow-cyan-500/30',
      dotColor: 'bg-cyan-400',
      glowRing: 'ring-cyan-500/30',
      rippleDark: 'radial-gradient(circle, rgba(6,182,212,0.30) 0%, rgba(6,182,212,0.06) 45%, transparent 70%)',
      rippleLight: 'radial-gradient(circle, rgba(8,145,178,0.20) 0%, rgba(8,145,178,0.04) 45%, transparent 70%)',
      cursorGlareDark: 'radial-gradient(circle, rgba(6,182,212,0.14) 0%, transparent 65%)',
      cursorGlareLight: 'radial-gradient(circle, rgba(8,145,178,0.08) 0%, transparent 65%)',
    },
  };

  const theme = themePalette[glowColor] || themePalette.blue;

  // Smooth, subtle water wave ripple on hover/pointer movement
  const spawnRipple = useCallback((x: number, y: number) => {
    const now = Date.now();
    if (now - lastRippleTime.current < 200) return;
    lastRippleTime.current = now;

    const newRipple: Ripple = { id: now, x, y };
    setRipples((prev) => [...prev.slice(-2), newRipple]);

    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
    }, 1200);
  }, []);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setCoords({ x, y });
    spawnRipple(x, y);
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
    cyberAudio.playHover();
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const handleClick = () => {
    cyberAudio.playClick();
    if (onAction) onAction();
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`${title} - ${actionLabel}`}
      className={`group relative select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-2xl border transition-all duration-300 overflow-hidden flex flex-col justify-between w-full max-w-[380px] h-full p-6 sm:p-7 ${
        isDarkMode
          ? `bg-[#0b1222]/95 hover:bg-[#0f172a] border-slate-800/90 ${theme.borderDarkHover} ${theme.shadowDarkHover} shadow-lg shadow-black/40`
          : `bg-white hover:bg-slate-50 border-slate-200/90 ${theme.borderLightHover} ${theme.shadowLightHover} shadow-sm`
      } hover:-translate-y-1.5 ${className}`}
    >
      {/* Subtle Ambient Cyber Grid Texture */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isDarkMode ? 'opacity-20' : 'opacity-10'
        } bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:20px_20px]`}
      />

      {/* Subtle Ambient Hover Glow */}
      <div
        className="absolute inset-0 transition-opacity duration-500 pointer-events-none"
        style={{
          background: isDarkMode
            ? 'radial-gradient(circle at 50% 20%, rgba(59, 130, 246, 0.18) 0%, transparent 65%)'
            : 'radial-gradient(circle at 50% 20%, rgba(37, 99, 235, 0.08) 0%, transparent 65%)',
          opacity: isHovered ? 1 : 0,
        }}
      />

      {/* ── CARD TOP HEADER: DOMAIN BADGE & ICON CHAMBER ── */}
      <div className="relative z-10 flex items-center justify-between gap-3 mb-5">
        {/* Domain Tag Pill */}
        <span
          className={`text-[10px] font-mono uppercase tracking-[0.18em] font-bold px-3 py-1.5 rounded-full border backdrop-blur-md flex items-center gap-1.5 transition-colors ${
            isDarkMode ? theme.tagDark : theme.tagLight
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${theme.dotColor} animate-pulse`} />
          <span>{tag}</span>
        </span>

        {/* Icon Chamber */}
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center backdrop-blur-md transition-all duration-300 group-hover:scale-110 ${
            isDarkMode ? theme.chamberDark : theme.chamberLight
          }`}
        >
          <Icon size={18} aria-hidden={true} />
        </div>
      </div>

      {/* ── CARD CONTENT BODY ── */}
      <div className="relative z-10 flex flex-col flex-1 justify-between text-left">
        <div>
          {/* Title */}
          <h3
            className={`text-base sm:text-lg font-extrabold uppercase tracking-tight transition-colors duration-200 line-clamp-2 ${
              isDarkMode ? `text-white ${theme.titleHoverDark}` : `text-slate-900 ${theme.titleHoverLight}`
            }`}
          >
            {title}
          </h3>

          {/* Subtitle */}
          {subtitle && (
            <p
              className={`text-xs sm:text-[13px] font-semibold mt-1.5 line-clamp-2 ${
                isDarkMode ? theme.subtitleDark : theme.subtitleLight
              }`}
            >
              {subtitle}
            </p>
          )}

          {/* Description */}
          <p
            className={`text-xs sm:text-[13px] leading-relaxed font-normal mt-3 line-clamp-3 ${
              isDarkMode ? 'text-slate-300/85' : 'text-slate-600'
            }`}
          >
            {desc}
          </p>

          {/* Key Standards / Focus Pills */}
          {standards && standards.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-4">
              {standards.slice(0, 4).map((std) => (
                <span
                  key={std}
                  className={`text-[9.5px] font-mono px-2 py-0.5 rounded-md border font-medium ${
                    isDarkMode
                      ? 'bg-white/[0.04] text-slate-300 border-white/[0.08]'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {std}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── CARD ACTION FOOTER ── */}
        <div
          className={`pt-4 mt-6 border-t flex items-center justify-between transition-colors ${
            isDarkMode ? 'border-white/[0.08]' : 'border-slate-200/80'
          }`}
        >
          <span
            className={`text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
              isDarkMode ? 'text-slate-300 group-hover:text-blue-400' : 'text-slate-700 group-hover:text-blue-600'
            }`}
          >
            {actionLabel}
          </span>

          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 border ${
              isDarkMode ? theme.btnDark : theme.btnLight
            }`}
          >
            <ArrowRight
              size={14}
              className="transform transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Water Surface Waves on Hover */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            className="absolute rounded-full animate-water-wave pointer-events-none"
            style={{
              left: ripple.x,
              top: ripple.y,
              width: 10,
              height: 10,
              transform: 'translate(-50%, -50%)',
              background: isDarkMode ? theme.rippleDark : theme.rippleLight,
              boxShadow: isDarkMode ? '0 0 14px rgba(59,130,246,0.25)' : '0 0 14px rgba(37,99,235,0.15)',
            }}
          />
        ))}

        {/* Interactive cursor light reflection */}
        {isHovered && (
          <div
            className="absolute pointer-events-none transition-opacity duration-300 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${coords.x}px`,
              top: `${coords.y}px`,
              width: '180px',
              height: '180px',
              background: isDarkMode ? theme.cursorGlareDark : theme.cursorGlareLight,
            }}
          />
        )}
      </div>
    </div>
  );
};
