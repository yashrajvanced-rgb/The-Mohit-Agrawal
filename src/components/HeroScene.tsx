/**
 * Restored original Arthovate Purple hero illustration:
 * layered violet/indigo hills, concentric halo rings with soft lighting depth,
 * luminous pale-gold-to-lavender sun disc, distant birds, tapered cypress
 * silhouettes, winding sunlit path, and calm ambient light specks.
 * Strictly decorative — carries no fake click affordances.
 */
export function HeroScene() {
  return (
    <svg
      viewBox="0 0 680 240"
      preserveAspectRatio="xMaxYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="arth-hero-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-sky-a)' }} />
          <stop offset="52%" style={{ stopColor: 'var(--hero-sky-b)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--hero-sky-c)' }} />
        </linearGradient>

        <radialGradient id="arth-sky-glow" cx="76%" cy="44%" r="55%">
          <stop offset="0%" stopColor="#D0C7FF" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#7664D8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0B0A14" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="arth-sun-core" cx="46%" cy="42%" r="58%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-sun-a)' }} />
          <stop offset="68%" style={{ stopColor: 'var(--hero-sun-b)' }} />
          <stop offset="100%" stopColor="#A99AF5" />
        </radialGradient>

        <linearGradient id="arth-hill-far" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-hill-far)' }} stopOpacity="0.62" />
          <stop offset="100%" style={{ stopColor: 'var(--hero-hill-mid)' }} stopOpacity="0.82" />
        </linearGradient>

        <linearGradient id="arth-hill-mid" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-hill-far)' }} stopOpacity="0.46" />
          <stop offset="100%" style={{ stopColor: 'var(--hero-hill-mid)' }} stopOpacity="0.92" />
        </linearGradient>

        <linearGradient id="arth-hill-front" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-hill-front-a)' }} stopOpacity="0.96" />
          <stop offset="58%" style={{ stopColor: 'var(--hero-hill-front-b)' }} stopOpacity="0.96" />
          <stop offset="100%" style={{ stopColor: 'var(--hero-hill-mid)' }} stopOpacity="0.98" />
        </linearGradient>

        <linearGradient id="arth-path" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: 'var(--hero-path-a)' }} stopOpacity="0.90" />
          <stop offset="100%" style={{ stopColor: 'var(--hero-path-b)' }} stopOpacity="0.62" />
        </linearGradient>

        <linearGradient id="arth-left-scrim" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0B0A14" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#0B0A14" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0B0A14" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sky base + soft atmospheric glow */}
      <rect width="680" height="240" fill="url(#arth-hero-bg)" />
      <rect width="680" height="240" fill="url(#arth-sky-glow)" />

      {/* Concentric halo rings with subtle breathing */}
      <g className="hero-halo-pulse">
        <circle cx="515" cy="104" r="118" fill="#A99AF5" fillOpacity="0.06" />
        <circle cx="515" cy="104" r="88" fill="#D0C7FF" fillOpacity="0.09" />
        <circle cx="515" cy="104" r="62" fill="#F5F2FF" fillOpacity="0.11" />
      </g>

      {/* Luminous sun/moon disc */}
      <circle cx="515" cy="104" r="42" fill="url(#arth-sun-core)" />

      {/* Distant birds */}
      <g stroke="#F5F2FF" strokeWidth="2.1" strokeLinecap="round" fill="none" strokeOpacity="0.82">
        <path d="M558 54 Q564 47 570 54 Q576 47 582 54" />
        <path d="M578 70 Q583 64 588 70 Q593 64 598 70" strokeWidth="1.8" strokeOpacity="0.68" />
      </g>

      {/* Far layered hill */}
      <path
        d="M148 240 C260 162, 386 116, 520 148 C594 166, 642 150, 680 130 L680 240 Z"
        fill="url(#arth-hill-far)"
      />

      {/* Middle hill */}
      <path
        d="M268 240 C368 148, 468 126, 560 166 C615 190, 650 184, 680 168 L680 240 Z"
        fill="url(#arth-hill-mid)"
      />

      {/* Soft lavender rim highlight along middle ridge */}
      <path
        d="M352 186 C436 138, 514 136, 588 178"
        fill="none"
        stroke="#D0C7FF"
        strokeWidth="1.6"
        strokeOpacity="0.30"
      />

      {/* Stylized tapered cypress silhouettes on ridge */}
      <g>
        <line x1="600" y1="168" x2="600" y2="208" stroke="#120E28" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="600" cy="176" rx="8.5" ry="20" fill="#181236" />
        <ellipse cx="598.5" cy="174" rx="4" ry="15" fill="#463791" fillOpacity="0.65" />

        <line x1="628" y1="184" x2="628" y2="216" stroke="#120E28" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="628" cy="189" rx="7" ry="16" fill="#151030" />
        <ellipse cx="626.8" cy="187" rx="3" ry="12" fill="#463791" fillOpacity="0.58" />
      </g>

      {/* Foreground layered hill */}
      <path
        d="M0 240 L0 198 C126 184, 256 216, 386 184 C476 162, 568 182, 680 212 L680 240 Z"
        fill="url(#arth-hill-front)"
      />

      {/* Winding sunlit path */}
      <path
        d="M492 240 C512 222, 540 206, 566 196 C550 208, 542 224, 554 240 Z"
        fill="url(#arth-path)"
      />

      {/* Soft ambient lavender light specks */}
      <g fill="#F5F2FF">
        <circle className="hero-spark-drift" cx="430" cy="48" r="1.8" />
        <circle className="hero-spark-drift" style={{ animationDelay: '1.6s' }} cx="645" cy="42" r="2.1" />
        <circle className="hero-spark-drift" style={{ animationDelay: '3.1s' }} cx="388" cy="94" r="1.4" />
        <circle className="hero-spark-drift" style={{ animationDelay: '2.2s' }} cx="462" cy="134" r="1.3" />
      </g>

      {/* Subtle left-side scrim so foreground typography stays crisp */}
      <rect width="680" height="240" fill="url(#arth-left-scrim)" />
    </svg>
  );
}
