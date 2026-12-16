interface BeeMascotProps {
  size?: number
}

/**
 * TidyNest's bumblebee companion — friendly hand-drawn SVG mascot.
 */
export function BeeMascot({ size = 96 }: BeeMascotProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="TidyNest bumblebee companion"
      className="drop-shadow-sm"
    >
      {/* ground shadow */}
      <ellipse cx="60" cy="110" rx="26" ry="4" fill="#292B27" opacity="0.08" />

      {/* wings */}
      <ellipse cx="40" cy="52" rx="13" ry="20" fill="#FFFFFF" opacity="0.85" transform="rotate(-24 40 52)" />
      <ellipse cx="80" cy="52" rx="13" ry="20" fill="#FFFFFF" opacity="0.85" transform="rotate(24 80 52)" />

      {/* antennae */}
      <path d="M52 30 Q48 20 42 18" stroke="#3A3733" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M68 30 Q72 20 78 18" stroke="#3A3733" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="42" cy="17" r="3" fill="#B9A7A5" />
      <circle cx="78" cy="17" r="3" fill="#B9A7A5" />

      {/* head */}
      <circle cx="60" cy="36" r="15" fill="#F7C94B" />

      {/* eyes */}
      <circle cx="54" cy="34" r="2.6" fill="#292B27" />
      <circle cx="66" cy="34" r="2.6" fill="#292B27" />
      <circle cx="54.9" cy="33.1" r="0.9" fill="#FFFFFF" />
      <circle cx="66.9" cy="33.1" r="0.9" fill="#FFFFFF" />

      {/* smile */}
      <path d="M55 41 Q60 45 65 41" stroke="#292B27" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* blush cheeks */}
      <ellipse cx="47" cy="40" rx="4" ry="2.4" fill="#E8AFA5" opacity="0.8" />
      <ellipse cx="73" cy="40" rx="4" ry="2.4" fill="#E8AFA5" opacity="0.8" />

      {/* body */}
      <ellipse cx="60" cy="72" rx="27" ry="31" fill="#F7C94B" />

      {/* stripes */}
      <path d="M34 58 Q60 50 86 58 L86 70 Q60 62 34 70 Z" fill="#3A3733" />
      <path d="M31 82 Q60 74 89 82 L89 93 Q60 85 31 93 Z" fill="#3A3733" />

      {/* stinger hint */}
      <path d="M60 103 L56 110 L64 110 Z" fill="#3A3733" />

      {/* tiny leaf on head */}
      <path d="M60 22 Q66 14 74 16 Q70 24 60 22 Z" fill="#A8BDA8" />
    </svg>
  )
}
