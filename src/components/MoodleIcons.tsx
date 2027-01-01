import { useId } from 'react';

interface IconProps {
  className?: string;
}

export function MoodleBookIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cov`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#AEEB46" />
          <stop offset="55%" stopColor="#7AB800" />
          <stop offset="100%" stopColor="#4F8204" />
        </linearGradient>
        <linearGradient id={`${uid}-sp`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4B5563" />
          <stop offset="100%" stopColor="#1F2937" />
        </linearGradient>
      </defs>
      {/* 3D drop shadow & bottom page thickness */}
      <ellipse cx="12.5" cy="21.5" rx="7.5" ry="1.3" fill="rgba(0,0,0,0.16)" />
      <path d="M5 19.6h13.5l1.3-1.4v2.3l-1.5 1.2H5.4z" fill="#E5E7EB" stroke="#477A05" strokeWidth="0.9" strokeLinejoin="round" />
      {/* 3D right thickness bevel */}
      <path d="M18.2 3.2l1.6 1.3v14.8l-1.6-1.1z" fill="#3B6603" stroke="#2F5203" strokeWidth="0.85" strokeLinejoin="round" />
      {/* Front cover with 3D sheen */}
      <rect x="4.5" y="2.4" width="13.8" height="17.6" rx="1.1" fill={`url(#${uid}-cov)`} stroke="#3B6A04" strokeWidth="1" />
      <rect x="4.5" y="2.4" width="3.5" height="17.6" rx="0.6" fill={`url(#${uid}-sp)`} />
      <line x1="8.2" y1="3.1" x2="8.2" y2="19.3" stroke="#D9F99D" strokeWidth="0.7" opacity="0.75" />
      {/* 3D raised bookmark & title lines */}
      <rect x="10.4" y="4.2" width="3.6" height="7" rx="0.5" fill="#FFFFFF" stroke="#457806" strokeWidth="0.6" />
      <line x1="10.2" y1="14.6" x2="16.2" y2="14.6" stroke="#ECFCCB" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="10.2" y1="17" x2="14.8" y2="17" stroke="#ECFCCB" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function MoodleLessonTreeIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#EFF8FF" />
          <stop offset="100%" stopColor="#8CC3F2" />
        </linearGradient>
      </defs>
      {/* 3D connectors */}
      <path d="M12 8.8V12M6.5 12H17.5M6.5 12V15M17.5 12V15" stroke="#3D77B5" strokeWidth="1.5" strokeLinecap="round" />
      {/* Top 3D node */}
      <rect x="7" y="4.2" width="10" height="5.4" rx="1" fill="#3C75B0" />
      <rect x="7" y="2.6" width="10" height="5.6" rx="1" fill={`url(#${uid}-top)`} stroke="#3B74B0" strokeWidth="1.05" />
      <line x1="8.2" y1="3.6" x2="15.8" y2="3.6" stroke="#FFFFFF" strokeWidth="0.8" />
      {/* Left 3D node */}
      <rect x="2" y="16.4" width="9" height="5.2" rx="1" fill="#3C75B0" />
      <rect x="2" y="14.8" width="9" height="5.4" rx="1" fill={`url(#${uid}-top)`} stroke="#3B74B0" strokeWidth="1.05" />
      <line x1="3.2" y1="15.8" x2="9.8" y2="15.8" stroke="#FFFFFF" strokeWidth="0.8" />
      {/* Right 3D node */}
      <rect x="13" y="16.4" width="9" height="5.2" rx="1" fill="#3C75B0" />
      <rect x="13" y="14.8" width="9" height="5.4" rx="1" fill={`url(#${uid}-top)`} stroke="#3B74B0" strokeWidth="1.05" />
      <line x1="14.2" y1="15.8" x2="20.8" y2="15.8" stroke="#FFFFFF" strokeWidth="0.8" />
    </svg>
  );
}

export function MoodleNavigationOrangeIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-on`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFA56B" />
          <stop offset="55%" stopColor="#F26522" />
          <stop offset="100%" stopColor="#CF490D" />
        </linearGradient>
      </defs>
      {/* 3D extruded orange hierarchy tree for Navigation block */}
      <path d="M12 8.8V12M6.5 12H17.5M6.5 12V15M17.5 12V15" stroke="#B83E0A" strokeWidth="1.6" strokeLinecap="round" />
      {/* Top 3D orange node */}
      <rect x="7" y="4.3" width="10" height="5.3" rx="1" fill="#A63607" />
      <rect x="7" y="2.6" width="10" height="5.6" rx="1" fill={`url(#${uid}-on)`} stroke="#A63607" strokeWidth="1" />
      <line x1="8.2" y1="3.6" x2="15.8" y2="3.6" stroke="#FFD6BA" strokeWidth="0.85" />
      {/* Bottom-left 3D orange node */}
      <rect x="2" y="16.5" width="9" height="5.1" rx="1" fill="#A63607" />
      <rect x="2" y="14.8" width="9" height="5.4" rx="1" fill={`url(#${uid}-on)`} stroke="#A63607" strokeWidth="1" />
      <line x1="3.2" y1="15.8" x2="9.8" y2="15.8" stroke="#FFD6BA" strokeWidth="0.85" />
      {/* Bottom-right 3D orange node */}
      <rect x="13" y="16.5" width="9" height="5.1" rx="1" fill="#A63607" />
      <rect x="13" y="14.8" width="9" height="5.4" rx="1" fill={`url(#${uid}-on)`} stroke="#A63607" strokeWidth="1" />
      <line x1="14.2" y1="15.8" x2="20.8" y2="15.8" stroke="#FFD6BA" strokeWidth="0.85" />
    </svg>
  );
}

export function MoodleQuizCheckIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-qp`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#E6F0FA" />
          <stop offset="100%" stopColor="#C4D8EE" />
        </linearGradient>
        <linearGradient id={`${uid}-qt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF9757" />
          <stop offset="55%" stopColor="#F26522" />
          <stop offset="100%" stopColor="#BE3E06" />
        </linearGradient>
      </defs>
      {/* 3D page shadow offset */}
      <path d="M5.6 3.5h9.5l4.2 4.2V22h-13.7z" fill="rgba(59,95,135,0.22)" />
      {/* 3D curled sheet */}
      <path
        d="M4.3 2.3h9.8l4.3 4.3v14.8H4.3V2.3z"
        fill={`url(#${uid}-qp)`}
        stroke="#628BB5"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path d="M14.1 2.3v4.3h4.3" fill="#BBD3EC" stroke="#628BB5" strokeWidth="1.05" strokeLinejoin="round" />
      <line x1="6.8" y1="9" x2="12.6" y2="9" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="6.8" y1="12" x2="11.8" y2="12" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="6.8" y1="15" x2="10.2" y2="15" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
      {/* 3D extruded orange checkmark + bevel */}
      <path
        d="M5.6 14.3L8.3 12l3.2 4.2L20.5 5.4l2 1.7-11.1 13.7z"
        fill="#9B2E02"
        opacity="0.35"
      />
      <path
        d="M5 13.4L7.8 11.1l3.3 4.3L20.2 4.5l2.1 1.7-11.3 13.8z"
        fill={`url(#${uid}-qt)`}
        stroke="#B33703"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MoodleAssignmentIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-p`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#C8DDF2" />
        </linearGradient>
        <linearGradient id={`${uid}-h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FAD0A5" />
          <stop offset="60%" stopColor="#EA9D5D" />
          <stop offset="100%" stopColor="#BD6E2F" />
        </linearGradient>
      </defs>
      {/* 3D stacked page shadow */}
      <path d="M8.5 3.4h7.8l4 4V17.5H8.5z" fill="rgba(59,95,135,0.22)" />
      <path d="M7.3 2.2h8.2l4.1 4.1v10.9H7.3V2.2z" fill={`url(#${uid}-p)`} stroke="#5B89B8" strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M15.5 2.2v4.1h4.1" fill="#B5D1EC" stroke="#5B89B8" strokeWidth="1.05" strokeLinejoin="round" />
      <line x1="9.8" y1="8.6" x2="17" y2="8.6" stroke="#8FB2D4" strokeWidth="1.15" strokeLinecap="round" />
      <line x1="9.8" y1="11.4" x2="16" y2="11.4" stroke="#8FB2D4" strokeWidth="1.15" strokeLinecap="round" />
      {/* 3D shaded hand */}
      <path
        d="M3.2 15l5-1.5c1.3-.3 2.5.4 3.4 1.1l5.3-.2c1.2 0 1.8.8 1.5 1.7-.3.9-1.4 1.5-2.8 1.7l-5.7.9c-1.5.2-3-.2-4.4-.9l-2.3-1.1V15z"
        fill={`url(#${uid}-h)`}
        stroke="#94511D"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MoodleUploadFileIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-fp`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#B8D5F0" />
        </linearGradient>
        <linearGradient id={`${uid}-ar`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#65C9FF" />
          <stop offset="55%" stopColor="#1E82E0" />
          <stop offset="100%" stopColor="#0F4E94" />
        </linearGradient>
      </defs>
      {/* 3D shadow behind file */}
      <path d="M6.2 3.5h9l4.5 4.5v14.5H6.2z" fill="rgba(45,85,130,0.22)" />
      <path d="M4.8 2.3h9.5l4.6 4.6v14.6H4.8V2.3z" fill={`url(#${uid}-fp)`} stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M14.3 2.3v4.6h4.6" fill="#E3F0FC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
      {/* 3D extruded upward blue arrow */}
      <path d="M12.6 9.8l4.2 4.3h-2.5v4.7h-3.4v-4.7H8.4z" fill="rgba(12,56,110,0.3)" />
      <path
        d="M11.8 8.9l4.4 4.4h-2.6v4.8h-3.6v-4.8H7.4l4.4-4.4z"
        fill={`url(#${uid}-ar)`}
        stroke="#0F4B8C"
        strokeWidth="0.95"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MoodleDatabaseIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-db`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94CCF9" />
          <stop offset="32%" stopColor="#E4F3FF" />
          <stop offset="68%" stopColor="#6BB0EE" />
          <stop offset="100%" stopColor="#3B79B8" />
        </linearGradient>
      </defs>
      {/* Ground 3D shadow */}
      <ellipse cx="12" cy="21" rx="7.6" ry="1.5" fill="rgba(26,64,108,0.22)" />
      {/* 3 glossy 3D cylindrical platters */}
      <path d="M4.5 15.1v3.6c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-3.6" fill={`url(#${uid}-db)`} stroke="#366EA8" strokeWidth="1.05" />
      <ellipse cx="12" cy="15.1" rx="7.5" ry="2.4" fill="#B5DBFA" stroke="#366EA8" strokeWidth="1.05" />
      <path d="M4.5 10v3.6c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V10" fill={`url(#${uid}-db)`} stroke="#366EA8" strokeWidth="1.05" />
      <ellipse cx="12" cy="10" rx="7.5" ry="2.4" fill="#C9E5FD" stroke="#366EA8" strokeWidth="1.05" />
      <path d="M4.5 5v3.5c0 1.4 3.4 2.4 7.5 2.4s7.5-1 7.5-2.4V5" fill={`url(#${uid}-db)`} stroke="#366EA8" strokeWidth="1.05" />
      <ellipse cx="12" cy="5" rx="7.5" ry="2.4" fill="#EBF6FF" stroke="#366EA8" strokeWidth="1.05" />
    </svg>
  );
}

export function MoodleScormPackageIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE675" />
          <stop offset="100%" stopColor="#E19F10" />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF2A6" />
          <stop offset="100%" stopColor="#F5BF33" />
        </linearGradient>
      </defs>
      {/* 3D Isometric SCORM parcel box */}
      <ellipse cx="12.5" cy="21" rx="8.2" ry="1.4" fill="rgba(140,95,5,0.22)" />
      {/* Top 3D lid face */}
      <polygon points="12,2.8 21,6.4 12,10 3,6.4" fill={`url(#${uid}-top)`} stroke="#AD7306" strokeWidth="1.05" strokeLinejoin="round" />
      {/* Left front 3D face */}
      <polygon points="3,6.4 12,10 12,20.4 3,16.8" fill={`url(#${uid}-front)`} stroke="#AD7306" strokeWidth="1.05" strokeLinejoin="round" />
      {/* Right shaded 3D face */}
      <polygon points="21,6.4 12,10 12,20.4 21,16.8" fill="#CC890A" stroke="#9C6505" strokeWidth="1.05" strokeLinejoin="round" />
      {/* 3D tape strap across lid & front */}
      <polygon points="10.1,3.5 13.9,5 17.5,7.8 14.3,9.1" fill="#DA7D19" opacity="0.88" />
      <polygon points="6.2,7.7 9,8.8 9,13.5 6.2,12.4" fill="#DA7D19" stroke="#9A550A" strokeWidth="0.7" />
    </svg>
  );
}

export function MoodleSurveyChartIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      {/* 3D extruded chart bars with side bevels */}
      {/* Yellow 3D bar */}
      <polygon points="7.5,11 9.1,9.7 9.1,18.7 7.5,20" fill="#B8860B" />
      <polygon points="3,11 4.6,9.7 9.1,9.7 7.5,11" fill="#FFE784" />
      <rect x="3" y="11" width="4.5" height="9" fill="#F8C630" stroke="#A67808" strokeWidth="0.95" />
      {/* Green 3D bar */}
      <polygon points="13.8,4.2 15.4,2.9 15.4,18.7 13.8,20" fill="#528208" />
      <polygon points="9.3,4.2 10.9,2.9 15.4,2.9 13.8,4.2" fill="#C4EE68" />
      <rect x="9.3" y="4.2" width="4.5" height="15.8" fill="#89C924" stroke="#4D7807" strokeWidth="0.95" />
      {/* Blue 3D bar */}
      <polygon points="20.1,7.6 21.7,6.3 21.7,18.7 20.1,20" fill="#2C659E" />
      <polygon points="15.6,7.6 17.2,6.3 21.7,6.3 20.1,7.6" fill="#AED8FD" />
      <rect x="15.6" y="7.6" width="4.5" height="12.4" fill="#63ADEF" stroke="#2D66A0" strokeWidth="0.95" />
      <line x1="1.8" y1="20.3" x2="22.4" y2="20.3" stroke="#53667A" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function MoodleChatIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B8E2FF" />
          <stop offset="100%" stopColor="#3B8CD4" />
        </linearGradient>
        <linearGradient id={`${uid}-cy`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFEA7D" />
          <stop offset="100%" stopColor="#E69E0D" />
        </linearGradient>
      </defs>
      {/* Back 3D blue bubble */}
      <path d="M3.4 4.8h12.2a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H8L4.8 16.6v-2.8H3.4a1.2 1.2 0 0 1-1.2-1.2V6a1.2 1.2 0 0 1 1.2-1.2z" fill="#2A6CA5" />
      <path
        d="M2.8 4h12.2a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H7.4L4.2 15.8V13H2.8a1.2 1.2 0 0 1-1.2-1.2V5.2A1.2 1.2 0 0 1 2.8 4z"
        fill={`url(#${uid}-cb)`}
        stroke="#2C6EA8"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      {/* Front 3D yellow bubble */}
      <path d="M9 10h12.5a1.2 1.2 0 0 1 1.2 1.2V18a1.2 1.2 0 0 1-1.2 1.2h-1.6V22l-3.1-2.8H9a1.2 1.2 0 0 1-1.2-1.2v-6.8A1.2 1.2 0 0 1 9 10z" fill="#A66E04" opacity="0.4" />
      <path
        d="M8.3 9h12.5a1.2 1.2 0 0 1 1.2 1.2V17a1.2 1.2 0 0 1-1.2 1.2h-1.6V21l-3.1-2.8H8.3a1.2 1.2 0 0 1-1.2-1.2v-6.8A1.2 1.2 0 0 1 8.3 9z"
        fill={`url(#${uid}-cy)`}
        stroke="#B07406"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      <circle cx="11.3" cy="13.6" r="1.05" fill="#FFFFFF" />
      <circle cx="14.5" cy="13.6" r="1.05" fill="#FFFFFF" />
      <circle cx="17.7" cy="13.6" r="1.05" fill="#FFFFFF" />
    </svg>
  );
}

export function MoodleFeedbackIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-mg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFA262" />
          <stop offset="55%" stopColor="#F26522" />
          <stop offset="100%" stopColor="#B83E09" />
        </linearGradient>
      </defs>
      <path d="M6.4 13l1.4 5.6h2.5l-1.3-5.6" fill="#D45012" stroke="#9B3204" strokeWidth="1" strokeLinejoin="round" />
      <path
        d="M4.2 10.2h3.4l8.8-4.8v11.2l-8.8-4.6H4.2a1 1 0 0 1-1-1v0.2a1 1 0 0 1 1-1z"
        fill="#F8FAFC"
        stroke="#C5470D"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path d="M16.4 5.4l2.7-1.3v13.8l-2.7-1.3V5.4z" fill={`url(#${uid}-mg)`} stroke="#A83706" strokeWidth="1.05" strokeLinejoin="round" />
      <ellipse cx="19.1" cy="11" rx="1.1" ry="6.7" fill="#FFD1B3" stroke="#A83706" strokeWidth="0.9" />
      <path d="M3.1 9.3h4.5v3.8H3.1a0.8 0.8 0 0 1-.8-.8v-2.2a0.8 0.8 0 0 1 .8-.8z" fill={`url(#${uid}-mg)`} stroke="#A83706" strokeWidth="1" />
    </svg>
  );
}

export function MoodleCalendarIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ct`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF8E4D" />
          <stop offset="100%" stopColor="#D6490C" />
        </linearGradient>
      </defs>
      {/* 3D thickness edge */}
      <rect x="3.4" y="5.4" width="18" height="16.8" rx="1.2" fill="#46729E" />
      <rect x="2.8" y="4.2" width="18" height="17" rx="1.2" fill="#FFFFFF" stroke="#4D7BA8" strokeWidth="1.1" />
      <path d="M2.8 5.4A1.2 1.2 0 0 1 4 4.2h15.6A1.2 1.2 0 0 1 20.8 5.4V9H2.8V5.4z" fill={`url(#${uid}-ct)`} stroke="#B83B07" strokeWidth="1.05" />
      <line x1="7.3" y1="2.3" x2="7.3" y2="5.6" stroke="#365D85" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="16.3" y1="2.3" x2="16.3" y2="5.6" stroke="#365D85" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="5.3" y="11" width="3.5" height="3" rx="0.4" fill="#A9D2F5" />
      <rect x="10.1" y="11" width="3.5" height="3" rx="0.4" fill="#F26522" />
      <rect x="14.9" y="11" width="3.5" height="3" rx="0.4" fill="#A9D2F5" />
      <rect x="5.3" y="15.4" width="3.5" height="3" rx="0.4" fill="#A9D2F5" />
      <rect x="10.1" y="15.4" width="3.5" height="3" rx="0.4" fill="#A9D2F5" />
      <rect x="14.9" y="15.4" width="3.5" height="3" rx="0.4" fill="#7AB800" />
    </svg>
  );
}

export function MoodleGlossaryIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-gp`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#D3E4F5" />
        </linearGradient>
        <linearGradient id={`${uid}-gb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#77BCFA" />
          <stop offset="100%" stopColor="#2F72B8" />
        </linearGradient>
      </defs>
      <path d="M6.4 3.5h9l4.2 4.2V22H6.4z" fill="rgba(59,95,135,0.22)" />
      <path d="M5.3 2.4h9.5l4.3 4.3v14.8H5.3V2.4z" fill={`url(#${uid}-gp)`} stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M14.8 2.4v4.3h4.3" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
      {/* 3D Aa ribbon badge */}
      <rect x="2.7" y="8.8" width="13.8" height="8.6" rx="1" fill="#1F568F" />
      <rect x="2.5" y="7.8" width="13.8" height="8.6" rx="1" fill={`url(#${uid}-gb)`} stroke="#28639E" strokeWidth="0.95" />
      <text x="9.4" y="14.3" textAnchor="middle" fill="#FFFFFF" fontSize="7.2" fontWeight="bold" fontFamily="sans-serif">
        Aa
      </text>
      <line x1="7.5" y1="18.8" x2="16.5" y2="18.8" stroke="#92B2D4" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function MoodleLabelIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-lb`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFEB7D" />
          <stop offset="60%" stopColor="#FAC722" />
          <stop offset="100%" stopColor="#CA8C04" />
        </linearGradient>
      </defs>
      <path d="M4.2 12.6l8.8-8.8h7.5v7.5l-8.8 8.8a1.2 1.2 0 0 1-1.7 0l-5.8-5.8a1.2 1.2 0 0 1 0-1.7z" fill="rgba(165,112,6,0.28)" />
      <path
        d="M3.3 11.6l8.8-8.8h7.6v7.6l-8.8 8.8a1.2 1.2 0 0 1-1.7 0l-5.9-5.9a1.2 1.2 0 0 1 0-1.7z"
        fill={`url(#${uid}-lb)`}
        stroke="#B37D05"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <circle cx="16.3" cy="6.6" r="1.5" fill="#FFFFFF" stroke="#B37D05" strokeWidth="1" />
      <line x1="7.6" y1="12" x2="12.6" y2="7" stroke="#A87003" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function MoodleEditSettingsIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ep`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CCE0F4" />
        </linearGradient>
        <linearGradient id={`${uid}-pn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFB561" />
          <stop offset="55%" stopColor="#F26522" />
          <stop offset="100%" stopColor="#B83E09" />
        </linearGradient>
      </defs>
      <path d="M5.5 4.4h10.5l3.5 3.5V21H5.5z" fill="rgba(59,95,135,0.22)" />
      <path d="M4.3 3.2h11l3.6 3.6v13.7H4.3V3.2z" fill={`url(#${uid}-ep)`} stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M15.3 3.2v3.6h3.6" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
      <line x1="6.8" y1="8.4" x2="13.5" y2="8.4" stroke="#92B2D4" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="6.8" y1="11.8" x2="11.5" y2="11.8" stroke="#92B2D4" strokeWidth="1.2" strokeLinecap="round" />
      {/* 3D pencil overlay */}
      <path
        d="M10.8 17.6l8-8 2.5 2.5-8 8-3.2.7.7-3.2z"
        fill={`url(#${uid}-pn)`}
        stroke="#9B3204"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M17.3 11.1l2.5 2.5" stroke="#9B3204" strokeWidth="1" />
    </svg>
  );
}

/** 2D crisp home icon inheriting text color (`currentColor`) for Navigation block "Trang chủ hệ thống" */
export function MoodleHomeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-5.5h4V21h4a1 1 0 0 0 1-1V9.5" />
    </svg>
  );
}

export function MoodleGradesTableIcon({ className = 'w-4 h-4' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-gh`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A6DC3B" />
          <stop offset="100%" stopColor="#6BA309" />
        </linearGradient>
      </defs>
      <rect x="3.5" y="4.3" width="18" height="17" rx="1" fill="rgba(59,95,135,0.22)" />
      <rect x="2.8" y="3.3" width="18" height="17" rx="1" fill="#FFFFFF" stroke="#5384B8" strokeWidth="1.15" />
      <rect x="2.8" y="3.3" width="18" height="4.8" fill={`url(#${uid}-gh)`} stroke="#4C7806" strokeWidth="1.05" />
      <line x1="8.8" y1="8.1" x2="8.8" y2="20.3" stroke="#9CC0E2" strokeWidth="1.1" />
      <line x1="14.8" y1="8.1" x2="14.8" y2="20.3" stroke="#9CC0E2" strokeWidth="1.1" />
      <line x1="2.8" y1="12.3" x2="20.8" y2="12.3" stroke="#9CC0E2" strokeWidth="1.1" />
      <line x1="2.8" y1="16.3" x2="20.8" y2="16.3" stroke="#9CC0E2" strokeWidth="1.1" />
    </svg>
  );
}

export function MoodleParticipantsIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-oh`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFD29D" />
          <stop offset="65%" stopColor="#F27622" />
          <stop offset="100%" stopColor="#B84408" />
        </radialGradient>
        <radialGradient id={`${uid}-bh`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#C7E6FF" />
          <stop offset="65%" stopColor="#58A8EB" />
          <stop offset="100%" stopColor="#2668A6" />
        </radialGradient>
      </defs>
      {/* Back 3D orange person */}
      <circle cx="15.5" cy="7.4" r="3.1" fill={`url(#${uid}-oh)`} stroke="#A84507" strokeWidth="1" />
      <path d="M11 19c0-3 2-5.1 4.5-5.1S20 16 20 19H11z" fill={`url(#${uid}-oh)`} stroke="#A84507" strokeWidth="1" strokeLinejoin="round" />
      {/* Front 3D blue person */}
      <circle cx="9" cy="8.1" r="3.5" fill={`url(#${uid}-bh)`} stroke="#2864A0" strokeWidth="1.05" />
      <path d="M3.3 20.1c0-3.5 2.5-5.8 5.7-5.8s5.7 2.3 5.7 5.8H3.3z" fill={`url(#${uid}-bh)`} stroke="#2864A0" strokeWidth="1.05" strokeLinejoin="round" />
    </svg>
  );
}

/* ============================================================================
 * UEH MOODLE HEADER BLOCK BADGE ICONS (matched to reference screenshots)
 * ============================================================================ */

function Moodle3DBlockBadge({
  className = 'w-7 h-7',
  midColor,
  children,
}: {
  className?: string;
  topColor?: string;
  midColor: string;
  bottomColor?: string;
  lipColor?: string;
  borderColor?: string;
  children: React.ReactNode;
}) {
  return (
    <svg viewBox="0 0 28 28" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      {/* Clean rounded-square UEH Moodle tile */}
      <rect x="1" y="1" width="26" height="26" rx="3.2" fill={midColor} />
      {/* Crisp white foreground glyph */}
      <g fill="#FFFFFF" stroke="#FFFFFF">
        {children}
      </g>
    </svg>
  );
}

/** Orange Starburst / Asterisk Block Icon ("Tổng quan về khóa học") */
export function MoodleOverviewAsteriskBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#FF661A">
      <g strokeWidth="0">
        <rect x="12.6" y="6.6" width="2.8" height="14.8" />
        <rect x="12.6" y="6.6" width="2.8" height="14.8" transform="rotate(60 14 14)" />
        <rect x="12.6" y="6.6" width="2.8" height="14.8" transform="rotate(120 14 14)" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Orange Hierarchy Tree Block Icon ("Điều hướng") */
export function MoodleNavigationBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#EC5514">
      <g strokeWidth="0">
        {/* Top node */}
        <rect x="9.6" y="5.8" width="8.8" height="4.4" rx="0.4" />
        {/* Stem & crossbar to 3 bottom nodes */}
        <rect x="13.3" y="10.2" width="1.4" height="3.1" />
        <rect x="6.9" y="12.5" width="14.2" height="1.4" />
        <rect x="6.9" y="13.8" width="1.4" height="2.8" />
        <rect x="13.3" y="13.8" width="1.4" height="2.8" />
        <rect x="19.7" y="13.8" width="1.4" height="2.8" />
        {/* Three bottom nodes */}
        <rect x="5.1" y="16.4" width="5" height="4.4" rx="0.4" />
        <rect x="11.5" y="16.4" width="5" height="4.4" rx="0.4" />
        <rect x="17.9" y="16.4" width="5" height="4.4" rx="0.4" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Blue Calendar Block Icon ("Lịch", "Lịch ôn thi", "Lịch thi") */
export function MoodleCalendarBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#0085CA">
      <g strokeWidth="0">
        {/* Top calendar binding tabs */}
        <rect x="8.8" y="4.9" width="2" height="2.3" rx="0.5" />
        <rect x="17.2" y="4.9" width="2" height="2.3" rx="0.5" />
        {/* Solid header + crisp frame around interior */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M6.8 6.8h14.4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6.8a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zm0.7 4.2v9h13v-9h-13z"
        />
        {/* 3x2 date grid inside (matches UEH Moodle Calendar icon) */}
        <rect x="9.1" y="12.5" width="2.4" height="2.2" rx="0.2" />
        <rect x="12.8" y="12.5" width="2.4" height="2.2" rx="0.2" />
        <rect x="16.5" y="12.5" width="2.4" height="2.2" rx="0.2" />
        <rect x="9.1" y="16" width="2.4" height="2.2" rx="0.2" />
        <rect x="12.8" y="16" width="2.4" height="2.2" rx="0.2" />
        <rect x="16.5" y="16" width="2.4" height="2.2" rx="0.2" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Golden-Yellow Monitor Block Icon ("Các khoá học của tôi") */
export function MoodleMyCoursesBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#FFCB00">
      <g strokeWidth="0">
        {/* Monitor bezel with open inner screen */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M6.5 6.8h15a1 1 0 0 1 1 1v8.7a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7.8a1 1 0 0 1 1-1zm1.8 1.9v6h11.4v-6H8.3z"
        />
        {/* Neck & stand base */}
        <rect x="12.4" y="17.4" width="3.2" height="1.9" />
        <path d="M9.7 19.2h8.6c0.5 0 0.9 0.4 0.9 0.9v0.7H8.8v-0.7c0-0.5 0.4-0.9 0.9-0.9z" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Magenta 3-Gears Block Icon ("Khu vực quản trị" / Course Studio) */
export function MoodleAdminBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  const buildGearPath = (cx: number, cy: number, outerR: number, innerR: number, holeR: number) => {
    const teeth = 8;
    const pts: string[] = [];
    for (let i = 0; i < teeth; i++) {
      const a0 = (i * 2 * Math.PI) / teeth;
      const a1 = a0 + (Math.PI * 0.22) / teeth * 2;
      const a2 = a0 + (Math.PI * 0.48) / teeth * 2;
      const a3 = a0 + (Math.PI * 0.72) / teeth * 2;
      const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
      pts.push(i === 0 ? `M${p(innerR, a0)}` : `L${p(innerR, a0)}`);
      pts.push(`L${p(outerR, a1)}`);
      pts.push(`L${p(outerR, a2)}`);
      pts.push(`L${p(innerR, a3)}`);
    }
    pts.push('Z');
    pts.push(
      `M${(cx + holeR).toFixed(2)},${cy.toFixed(2)} A${holeR},${holeR} 0 1,0 ${(cx - holeR).toFixed(2)},${cy.toFixed(2)} A${holeR},${holeR} 0 1,0 ${(cx + holeR).toFixed(2)},${cy.toFixed(2)} Z`
    );
    return pts.join(' ');
  };

  return (
    <Moodle3DBlockBadge className={className} midColor="#B2007B">
      <g strokeWidth="0" fillRule="evenodd" clipRule="evenodd">
        <path d={buildGearPath(10.6, 14, 5.9, 4.3, 1.9)} />
        <path d={buildGearPath(19.2, 8.9, 3.8, 2.7, 1.1)} />
        <path d={buildGearPath(19.1, 18.4, 3.8, 2.7, 1.1)} />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Teal Quiz-Check Block Icon ("Thi trực tuyến", "Bảng câu hỏi") */
export function MoodleQuizBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#006E7A">
      <g strokeWidth="0">
        <path d="M8.4 6h7.2l4 4v11.4H8.4V6zm2 2v11.4h7.2v-7.6h-3.4V8h-3.8z" />
        <path d="M10.6 14.3l1.6-1.5 1.8 1.8 4.4-4.6 1.5 1.4-5.9 6.2-3.4-3.3z" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Chart Block Icon ("GPA Thực tế & Mục tiêu") */
export function MoodleChartBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#00897B">
      <g strokeWidth="0">
        <rect x="6.6" y="13.2" width="3.4" height="6.8" rx="0.3" />
        <rect x="12.3" y="7.2" width="3.4" height="12.8" rx="0.3" />
        <rect x="18" y="10.2" width="3.4" height="9.8" rx="0.3" />
        <rect x="5.5" y="20" width="17" height="1.4" rx="0.3" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Coral-Red Deadline Block Icon ("Deadline sắp tới") */
export function MoodleDeadlineBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#D63B2C">
      <g strokeWidth="0">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M14 6.4a7.6 7.6 0 1 0 0 15.2 7.6 7.6 0 0 0 0-15.2zm0 2.1a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z"
        />
        <path d="M13.1 10h1.8v3.7l2.7 1.6-0.9 1.5-3.6-2.1V10z" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Lime-Green Priority Block Icon ("Ưu tiên Học tập") */
export function MoodlePriorityBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#78B41E">
      <path
        strokeWidth="0"
        d="M14 6.2l2.3 4.8 5.2 0.7-3.8 3.6 0.9 5.2-4.6-2.5-4.6 2.5 0.9-5.2-3.8-3.6 5.2-0.7L14 6.2z"
      />
    </Moodle3DBlockBadge>
  );
}

/** Blue Folder Block Icon ("Trung tâm Quản lý Tài liệu") */
export function MoodleFolderBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#1A79CA">
      <path
        strokeWidth="0"
        d="M6 8.2a1 1 0 0 1 1-1h4.5l1.5 1.8h8a1 1 0 0 1 1 1v9.8a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8.2z"
      />
    </Moodle3DBlockBadge>
  );
}

/** Teal/Blue Participants Block Icon ("Giảng viên và Kinh nghiệm học phần") */
export function MoodleLecturersBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#126D9E">
      <g strokeWidth="0">
        <circle cx="11.2" cy="10" r="2.7" />
        <path d="M5.8 20.2c0-2.7 2.2-4.6 5.4-4.6s5.4 1.9 5.4 4.6H5.8z" />
        <circle cx="17.8" cy="10.8" r="2.1" />
        <path d="M16.2 20.2c0.6-1.4 0.3-3.1-0.6-4.1 0.6-0.2 1.3-0.3 2-0.3 2.5 0 4.4 1.6 4.4 4.4h-5.8z" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Teal Chat Block Icon ("Bạn bè theo MSSV") */
export function MoodleFriendsBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#007C70">
      <g strokeWidth="0">
        <path d="M6.4 7.6h10.2a1 1 0 0 1 1 1v5.4a1 1 0 0 1-1 1H11l-2.6 2.3V15H6.4a1 1 0 0 1-1-1V8.6a1 1 0 0 1 1-1z" />
        <path d="M13 11.6h8.2a1 1 0 0 1 1 1v4.6a1 1 0 0 1-1 1h-1.4v2.1l-2.4-2.1H13a1 1 0 0 1-1-1v-4.6a1 1 0 0 1 1-1z" opacity="0.88" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/** Indigo/Purple Rules Book Block Icon ("Quy chế điểm UEH") */
export function MoodleRulesBlockIcon({ className = 'w-7 h-7' }: IconProps) {
  return (
    <Moodle3DBlockBadge className={className} midColor="#5B3BB8">
      <g strokeWidth="0">
        <path d="M6 8c2.5-0.8 5.2-0.4 7.3 1v10.6c-2.1-1.2-4.8-1.5-7.3-0.7V8z" />
        <path d="M22 8c-2.5-0.8-5.2-0.4-7.3 1v10.6c2.1-1.2 4.8-1.5 7.3-0.7V8z" />
      </g>
    </Moodle3DBlockBadge>
  );
}

/* ============================================================================
 * SYSTEM INLINE ACTION ICONS (Study session add & Calendar add)
 * ============================================================================ */

export function MoodleStudyAddIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-sp`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#E6F0FA" />
          <stop offset="100%" stopColor="#C1D6EC" />
        </linearGradient>
        <radialGradient id={`${uid}-sb`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFB07A" />
          <stop offset="48%" stopColor="#F26522" />
          <stop offset="100%" stopColor="#B83E06" />
        </radialGradient>
      </defs>
      {/* 3D document thickness shadow */}
      <path d="M5.4 3.4h9l3.9 3.9v14.2H5.4z" fill="rgba(53,88,125,0.22)" />
      {/* 3D curled document sheet */}
      <path
        d="M4.1 2.2h9.4l4.1 4.1v14.4H4.1V2.2z"
        fill={`url(#${uid}-sp)`}
        stroke="#5986B4"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Corner fold */}
      <path
        d="M13.5 2.2v4.1h4.1"
        fill="#BDD4EC"
        stroke="#5986B4"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      <line x1="6.8" y1="8.8" x2="12.2" y2="8.8" stroke="#8FB2D4" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="6.8" y1="12" x2="14.2" y2="12" stroke="#8FB2D4" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="6.8" y1="15.2" x2="11.2" y2="15.2" stroke="#8FB2D4" strokeWidth="1.25" strokeLinecap="round" />
      {/* 3D glossy orange + orb with drop shadow & specular rim */}
      <circle cx="17.5" cy="17.6" r="5" fill="rgba(140,46,4,0.28)" />
      <circle cx="17" cy="17" r="5" fill={`url(#${uid}-sb)`} stroke="#B33A05" strokeWidth="0.9" />
      <ellipse cx="15.6" cy="14.3" rx="2.1" ry="0.95" transform="rotate(-20 15.6 14.3)" fill="#FFFFFF" opacity="0.35" />
      <path d="M17 14.5v5M14.5 17h5" stroke="#FFFFFF" strokeWidth="1.85" strokeLinecap="round" />
    </svg>
  );
}

export function MoodleCalendarAddIcon({ className = 'w-6 h-6' }: IconProps) {
  const uid = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#EDF4FC" />
          <stop offset="100%" stopColor="#CBDCEF" />
        </linearGradient>
        <linearGradient id={`${uid}-ch`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#48B2F0" />
          <stop offset="55%" stopColor="#0085CA" />
          <stop offset="100%" stopColor="#005E94" />
        </linearGradient>
        <radialGradient id={`${uid}-cg`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#C9F06B" />
          <stop offset="50%" stopColor="#7AB800" />
          <stop offset="100%" stopColor="#4D7804" />
        </radialGradient>
      </defs>
      {/* 3D calendar base shadow & bottom extrusion */}
      <rect x="3.5" y="5" width="16.4" height="15.2" rx="1.3" fill="rgba(45,82,120,0.22)" />
      {/* Calendar page body */}
      <rect
        x="2.6"
        y="4"
        width="16.4"
        height="15.4"
        rx="1.2"
        fill={`url(#${uid}-cb)`}
        stroke="#4D7BA8"
        strokeWidth="1.15"
      />
      {/* 3D glossy blue header */}
      <path
        d="M2.6 5.2A1.2 1.2 0 0 1 3.8 4h14a1.2 1.2 0 0 1 1.2 1.2v3.6H2.6V5.2z"
        fill={`url(#${uid}-ch)`}
        stroke="#006199"
        strokeWidth="0.9"
      />
      <line x1="3.6" y1="5" x2="18" y2="5" stroke="#B0E2FF" strokeWidth="0.7" opacity="0.7" />
      {/* 3D binding rings */}
      <rect x="5.9" y="1.9" width="2" height="3.8" rx="0.9" fill="#3B628A" stroke="#244261" strokeWidth="0.6" />
      <rect x="13.9" y="1.9" width="2" height="3.8" rx="0.9" fill="#3B628A" stroke="#244261" strokeWidth="0.6" />
      {/* Shaded 3D date blocks */}
      <rect x="4.9" y="10.4" width="3.1" height="2.4" rx="0.4" fill="#99C7EE" stroke="#76ABD9" strokeWidth="0.4" />
      <rect x="9.2" y="10.4" width="3.1" height="2.4" rx="0.4" fill="#F26522" stroke="#C5480D" strokeWidth="0.4" />
      <rect x="4.9" y="14.2" width="3.1" height="2.4" rx="0.4" fill="#99C7EE" stroke="#76ABD9" strokeWidth="0.4" />
      <rect x="9.2" y="14.2" width="3.1" height="2.4" rx="0.4" fill="#99C7EE" stroke="#76ABD9" strokeWidth="0.4" />
      {/* 3D glossy lime-green + orb */}
      <circle cx="17.7" cy="17.8" r="5" fill="rgba(56,96,4,0.28)" />
      <circle cx="17.2" cy="17.2" r="5" fill={`url(#${uid}-cg)`} stroke="#4C7804" strokeWidth="0.9" />
      <ellipse cx="15.8" cy="14.5" rx="2.1" ry="0.95" transform="rotate(-20 15.8 14.5)" fill="#FFFFFF" opacity="0.35" />
      <path d="M17.2 14.7v5M14.7 17.2h5" stroke="#FFFFFF" strokeWidth="1.85" strokeLinecap="round" />
    </svg>
  );
}

