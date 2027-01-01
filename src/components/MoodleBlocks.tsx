import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Course, CourseMaterial, CourseMaterialType, CourseTopic, Quiz } from '../types/academic';
import { sortQuizzesChronological } from '../utils/quizParser';
import { formatCourseDisplayName } from '../utils/uehGrading';
import { useAppLanguage } from '../utils/i18n';
import {
  MoodleGradesTableIcon,
  MoodleHomeIcon,
  MoodleNavigationBlockIcon,
} from './MoodleIcons';

export function MoodleActivityIcon({
  type,
  className = 'w-5 h-5',
}: {
  type: CourseMaterialType | 'quiz';
  className?: string;
}) {
  const uid = useId();

  if (type === 'announcement' || type === 'note') {
    const blueId = `${uid}-fb`;
    const greenId = `${uid}-fg`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={blueId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B8E5FF" />
            <stop offset="100%" stopColor="#469CD9" />
          </linearGradient>
          <linearGradient id={greenId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#CEF05B" />
            <stop offset="100%" stopColor="#7AB800" />
          </linearGradient>
        </defs>
        {/* Back 3D light-blue speech bubble */}
        <path
          d="M3.1 4.2h13a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H8l-3.1 2.7v-2.7H3.1a1 1 0 0 1-1-1V5.2a1 1 0 0 1 1-1z"
          fill="#2E75AD"
        />
        <path
          d="M2.4 3.4h13a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H7.3l-3.1 2.7v-2.7H2.4a1 1 0 0 1-1-1V4.4a1 1 0 0 1 1-1z"
          fill={`url(#${blueId})`}
          stroke="#317BB3"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
        <line x1="4.1" y1="6.3" x2="13.7" y2="6.3" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round" />
        <line x1="4.1" y1="9.3" x2="12.1" y2="9.3" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round" />
        {/* Front 3D lime-green speech bubble */}
        <path
          d="M9.6 9.3h12.5a1 1 0 0 1 1 1v7.2a1 1 0 0 1-1 1h-1.8v2.6l-3-2.6H9.6a1 1 0 0 1-1-1v-7.2a1 1 0 0 1 1-1z"
          fill="rgba(76,120,5,0.34)"
        />
        <path
          d="M8.9 8.4h12.5a1 1 0 0 1 1 1v7.2a1 1 0 0 1-1 1h-1.8v2.6l-3-2.6H8.9a1 1 0 0 1-1-1V9.4a1 1 0 0 1 1-1z"
          fill={`url(#${greenId})`}
          stroke="#568205"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
        <line x1="10.7" y1="11.4" x2="19.5" y2="11.4" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="10.7" y1="14.2" x2="18.1" y2="14.2" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'quiz') {
    const pageId = `${uid}-qp`;
    const tickId = `${uid}-qt`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={pageId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="70%" stopColor="#E6F0FA" />
            <stop offset="100%" stopColor="#C4D8EE" />
          </linearGradient>
          <linearGradient id={tickId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF9757" />
            <stop offset="55%" stopColor="#F26522" />
            <stop offset="100%" stopColor="#BE3E06" />
          </linearGradient>
        </defs>
        <path d="M5.6 3.5h9.5l4.2 4.2V22H5.6z" fill="rgba(59,95,135,0.22)" />
        <path
          d="M4.3 2.3h9.8l4.3 4.3v14.8H4.3V2.3z"
          fill={`url(#${pageId})`}
          stroke="#628BB5"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
        <path d="M14.1 2.3v4.3h4.3" fill="#BBD3EC" stroke="#628BB5" strokeWidth="1.05" strokeLinejoin="round" />
        <line x1="6.8" y1="9" x2="12.6" y2="9" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="6.8" y1="12" x2="11.8" y2="12" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="6.8" y1="15" x2="10.2" y2="15" stroke="#9BB6D1" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M5.6 14.3L8.3 12l3.2 4.2L20.5 5.4l2 1.7-11.1 13.7z" fill="#9B2E02" opacity="0.32" />
        <path
          d="M5 13.4L7.8 11.1l3.3 4.3L20.2 4.5l2.1 1.7-11.3 13.8z"
          fill={`url(#${tickId})`}
          stroke="#B33703"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (type === 'folder') {
    const backId = `${uid}-flb`;
    const frontId = `${uid}-flf`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={backId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8CC1F0" />
            <stop offset="100%" stopColor="#4F89C6" />
          </linearGradient>
          <linearGradient id={frontId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#CFE9FF" />
            <stop offset="55%" stopColor="#94C5F2" />
            <stop offset="100%" stopColor="#5D9AD4" />
          </linearGradient>
        </defs>
        <ellipse cx="12" cy="20.8" rx="9" ry="1.2" fill="rgba(45,85,130,0.22)" />
        <path
          d="M2.5 5a1 1 0 0 1 1-1h5.6l1.7 2H20.5a1 1 0 0 1 1 1v11.8a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1V5z"
          fill={`url(#${backId})`}
          stroke="#3E74AE"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
        <rect x="4.5" y="7" width="15" height="2.2" fill="#FFFFFF" stroke="#78A8D6" strokeWidth="0.6" />
        <path
          d="M1.8 9h20.4l-1.3 10a0.9 0.9 0 0 1-0.9 0.8H4a0.9 0.9 0 0 1-0.9-0.8L1.8 9z"
          fill={`url(#${frontId})`}
          stroke="#3E74AE"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
        <line x1="2.8" y1="10" x2="21.2" y2="10" stroke="#F0F8FF" strokeWidth="1" />
      </svg>
    );
  }
  if (type === 'link') {
    const pageId = `${uid}-up`;
    const globeId = `${uid}-ug`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={pageId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#C8DDF2" />
          </linearGradient>
          <radialGradient id={globeId} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#9CD8FF" />
            <stop offset="48%" stopColor="#358BDB" />
            <stop offset="100%" stopColor="#144E8C" />
          </radialGradient>
        </defs>
        <path d="M8.5 3.5h8.7l4.3 4.3V22H8.5z" fill="rgba(59,95,135,0.22)" />
        <path
          d="M7.3 2.3h9.2l4.4 4.4v14.8H7.3V2.3z"
          fill={`url(#${pageId})`}
          stroke="#5F8DBB"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
        <path d="M16.5 2.3v4.4h4.4" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
        <line x1="9.8" y1="9" x2="17.8" y2="9" stroke="#9BB6D1" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="12" y1="12" x2="18.2" y2="12" stroke="#9BB6D1" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="13.5" y1="15" x2="18.2" y2="15" stroke="#9BB6D1" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="8.6" cy="16.8" r="5.6" fill="rgba(16,58,105,0.28)" />
        <circle cx="8" cy="16" r="5.6" fill={`url(#${globeId})`} stroke="#17518F" strokeWidth="1.05" />
        <path
          d="M4.6 13.5c1.1-.7 2.4-.5 2.8.3.4.9-.5 1.7-1.4 2.1-.6.3-.5 1.3-1.2 1.6-.8-.9-1.1-2.8-.2-4z"
          fill="#9CE0A1"
          opacity="0.92"
        />
        <path
          d="M8.8 12.2c1.2-.3 2.5.4 3.1 1.6.3.7-.3 1.7-1.1 1.8-.9.1-1.3-.8-1.9-1.3-.6-.5-.9-1.9-.1-2.1z"
          fill="#A9E6AD"
          opacity="0.9"
        />
        <path
          d="M7.6 17.1c1-.4 2.2.1 2.7 1 .3.6-.3 1.7-1.4 2-1.1.3-2-.3-2.1-1.2-.1-.8.2-1.5.8-1.8z"
          fill="#8FD895"
          opacity="0.9"
        />
        <ellipse cx="6.2" cy="13.4" rx="1.6" ry="0.9" transform="rotate(-25 6.2 13.4)" fill="#FFFFFF" opacity="0.45" />
      </svg>
    );
  }
  if (type === 'word') {
    const badgeId = `${uid}-wb`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={badgeId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3B82C4" />
            <stop offset="100%" stopColor="#14457A" />
          </linearGradient>
        </defs>
        <path d="M7 3.5h8.5l4.5 4.5V22H7z" fill="rgba(59,95,135,0.2)" />
        <path d="M5.8 2.3h9l4.6 4.6v14.6H5.8V2.3z" fill="#F8FBFE" stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
        <path d="M14.8 2.3v4.6h4.6" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
        <rect x="2.6" y="8.8" width="12" height="10" rx="1" fill="rgba(16,45,82,0.3)" />
        <rect x="1.8" y="7.8" width="12" height="10" rx="1" fill={`url(#${badgeId})`} stroke="#123C6B" strokeWidth="0.9" />
        <text x="7.8" y="15.3" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="bold" fontFamily="sans-serif">
          W
        </text>
      </svg>
    );
  }
  if (type === 'excel') {
    const badgeId = `${uid}-xb`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={badgeId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#339B5E" />
            <stop offset="100%" stopColor="#155732" />
          </linearGradient>
        </defs>
        <path d="M7 3.5h8.5l4.5 4.5V22H7z" fill="rgba(59,95,135,0.2)" />
        <path d="M5.8 2.3h9l4.6 4.6v14.6H5.8V2.3z" fill="#F8FBFE" stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
        <path d="M14.8 2.3v4.6h4.6" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
        <rect x="2.6" y="8.8" width="12" height="10" rx="1" fill="rgba(15,65,38,0.3)" />
        <rect x="1.8" y="7.8" width="12" height="10" rx="1" fill={`url(#${badgeId})`} stroke="#134C2C" strokeWidth="0.9" />
        <text x="7.8" y="15.3" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="bold" fontFamily="sans-serif">
          X
        </text>
      </svg>
    );
  }
  if (type === 'ppt') {
    const badgeId = `${uid}-pb`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={badgeId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F26F45" />
            <stop offset="100%" stopColor="#B33214" />
          </linearGradient>
        </defs>
        <path d="M7 3.5h8.5l4.5 4.5V22H7z" fill="rgba(59,95,135,0.2)" />
        <path d="M5.8 2.3h9l4.6 4.6v14.6H5.8V2.3z" fill="#F8FBFE" stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
        <path d="M14.8 2.3v4.6h4.6" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
        <rect x="2.6" y="8.8" width="12" height="10" rx="1" fill="rgba(120,30,10,0.3)" />
        <rect x="1.8" y="7.8" width="12" height="10" rx="1" fill={`url(#${badgeId})`} stroke="#9E2B10" strokeWidth="0.9" />
        <text x="7.8" y="15.3" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="bold" fontFamily="sans-serif">
          P
        </text>
      </svg>
    );
  }
  if (type === 'pdf') {
    const badgeId = `${uid}-rb`;
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={badgeId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F44336" />
            <stop offset="100%" stopColor="#B71C1C" />
          </linearGradient>
        </defs>
        <path d="M6.2 3.5h9l4.5 4.5V22H6.2z" fill="rgba(59,95,135,0.2)" />
        <path d="M5 2.3h9.5l4.6 4.6v14.6H5V2.3z" fill="#F8FBFE" stroke="#5F8DBB" strokeWidth="1.15" strokeLinejoin="round" />
        <path d="M14.5 2.3v4.6h4.6" fill="#BBD3EC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
        <rect x="3.2" y="11.8" width="15" height="7" rx="1" fill="rgba(130,20,20,0.3)" />
        <rect x="2.6" y="10.8" width="15" height="7" rx="1" fill={`url(#${badgeId})`} stroke="#991B1B" strokeWidth="0.85" />
        <text x="10.1" y="16.1" textAnchor="middle" fill="#FFFFFF" fontSize="5.5" fontWeight="bold" fontFamily="sans-serif">
          PDF
        </text>
      </svg>
    );
  }
  const fileId = `${uid}-fp`;
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={fileId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BBD7F2" />
        </linearGradient>
      </defs>
      <path d="M6.2 3.5h9l4.5 4.5V22H6.2z" fill="rgba(59,95,135,0.22)" />
      <path
        d="M5 2.3h9.5l4.6 4.6v14.6H5V2.3z"
        fill={`url(#${fileId})`}
        stroke="#5F8DBB"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path d="M14.5 2.3v4.6h4.6" fill="#E6F1FC" stroke="#5F8DBB" strokeWidth="1.05" strokeLinejoin="round" />
      <line x1="8" y1="10.5" x2="16" y2="10.5" stroke="#7CA0C4" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="8" y1="14" x2="16" y2="14" stroke="#7CA0C4" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="8" y1="17.5" x2="13" y2="17.5" stroke="#7CA0C4" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const MOODLE_PALETTES = [
  { bg: '#C69C2B', accent: '#D8B44B' }, // Warm ochre/gold (like UEH LMS screenshot)
  { bg: '#6761B8', accent: '#7D78CB' }, // Moodle indigo/violet
  { bg: '#DF5D8C', accent: '#EC7AA3' }, // Moodle rose/pink
  { bg: '#009E87', accent: '#1CB69E' }, // Moodle emerald/teal
  { bg: '#005F69', accent: '#0D7883' }, // UEH deep teal
  { bg: '#B5B8BC', accent: '#CACCCF' }, // Moodle silver/slate
];

export function MoodleCourseBannerPattern({
  seed,
  toneIndex,
  heightClass = 'h-[108px]',
  children,
}: {
  seed: string;
  toneIndex?: number;
  heightClass?: string;
  children?: React.ReactNode;
}) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const rawUid = useId().replace(/:/g, '');
  const idx = toneIndex !== undefined ? toneIndex % MOODLE_PALETTES.length : hash % MOODLE_PALETTES.length;
  const patternType = hash % 4;
  const palette = MOODLE_PALETTES[idx];
  const patternId = `moodle-pat-${hash}-${patternType}-${rawUid}`;

  return (
    <div
      className={`relative ${heightClass} overflow-hidden flex flex-col justify-between p-3`}
      style={{ backgroundColor: palette.bg }}
    >
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          {patternType === 0 && (
            <pattern id={patternId} width="64" height="64" patternUnits="userSpaceOnUse">
              <circle cx="32" cy="32" r="24" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="7" />
              <circle cx="0" cy="0" r="14" fill="none" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="5" />
              <circle cx="64" cy="64" r="14" fill="none" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="5" />
            </pattern>
          )}
          {patternType === 1 && (
            <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
              <rect x="4" y="4" width="40" height="40" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="6" />
              <rect x="16" y="16" width="16" height="16" fill="#FFFFFF" fillOpacity="0.10" />
            </pattern>
          )}
          {patternType === 2 && (
            <pattern id={patternId} width="56" height="48" patternUnits="userSpaceOnUse">
              <polygon
                points="28,2 54,46 2,46"
                fill="#FFFFFF"
                fillOpacity="0.09"
                stroke="#FFFFFF"
                strokeOpacity="0.14"
                strokeWidth="2"
              />
              <polygon points="0,2 26,46 -26,46" fill="#FFFFFF" fillOpacity="0.07" />
              <polygon points="56,2 82,46 30,46" fill="#FFFFFF" fillOpacity="0.07" />
            </pattern>
          )}
          {patternType === 3 && (
            <pattern id={patternId} width="60" height="52" patternUnits="userSpaceOnUse">
              <polygon
                points="30,2 56,17 56,35 30,50 4,35 4,17"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.15"
                strokeWidth="3"
              />
              <circle cx="30" cy="26" r="8" fill="#FFFFFF" fillOpacity="0.10" />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Bottom subtle legibility band matching Moodle course card footer */}
      <div
        className="absolute inset-x-0 bottom-0 h-14 pointer-events-none"
        style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.28), rgba(0,0,0,0))' }}
        aria-hidden="true"
      />

      {children}
    </div>
  );
}

export function MoodleAsteriskIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} block shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="butt"
      aria-hidden="true"
    >
      <line x1="12" y1="4.8" x2="12" y2="19.2" />
      <line x1="5.76" y1="8.4" x2="18.24" y2="15.6" />
      <line x1="5.76" y1="15.6" x2="18.24" y2="8.4" />
    </svg>
  );
}

export function MoodleBlockHeader({
  title,
  glyph = '*',
  iconBg = '#F26522',
  icon,
  moodleIcon,
  right,
  asH1 = false,
}: {
  title: string;
  glyph?: string;
  iconBg?: string;
  icon?: React.ReactNode;
  moodleIcon?: React.ReactNode;
  right?: React.ReactNode;
  asH1?: boolean;
}) {
  const renderedIcon = icon ?? (glyph === '*' ? <MoodleAsteriskIcon /> : glyph);

  return (
    <div className="px-3.5 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        {moodleIcon ? (
          <span className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
            {moodleIcon}
          </span>
        ) : (
          <span
            className="w-7 h-7 rounded-[4px] text-white font-semibold flex items-center justify-center text-sm leading-none shrink-0"
            style={{ backgroundColor: iconBg }}
            aria-hidden="true"
          >
            {renderedIcon}
          </span>
        )}
        {asH1 ? (
          <h1 className="text-[15px] font-bold text-[#333333] dark:text-slate-100 truncate">{title}</h1>
        ) : (
          <h2 className="text-[14px] sm:text-[15px] font-bold text-[#333333] dark:text-slate-100 truncate">
            {title}
          </h2>
        )}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2 shrink-0">{right}</div>}
    </div>
  );
}

export function MoodleNavigationBlock({
  courses,
  quizzes,
  courseTopics = [],
  courseMaterials = [],
  activeQuizId,
  activeCourseId,
  activeCourseSubView,
  activeCourseSection,
  onGoDashboard,
  onOpenCourses,
  onOpenCourse,
  onOpenCourseGrades,
  onSelectCourseSection,
  onSelectQuiz,
  onOpenSchedule,
  onOpenMaterials,
  onOpenLecturers,
  onOpenFriends,
  onOpenSettings,
}: {
  courses: Course[];
  quizzes: Quiz[];
  courseTopics?: CourseTopic[];
  courseMaterials?: CourseMaterial[];
  activeQuizId?: string | null;
  activeCourseId?: string | null;
  activeCourseSubView?: 'lms' | 'grades';
  activeCourseSection?: string | null;
  onGoDashboard: () => void;
  onOpenCourses?: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades?: (courseId: string) => void;
  onSelectCourseSection?: (courseId: string, sectionName: string) => void;
  onSelectQuiz: (quizId: string) => void;
  onOpenSchedule?: () => void;
  onOpenMaterials?: () => void;
  onOpenLecturers?: () => void;
  onOpenFriends?: () => void;
  onOpenSettings?: () => void;
}) {
  const { tr } = useAppLanguage();
  const [coursesExpanded, setCoursesExpanded] = useState(true);
  const [pagesExpanded, setPagesExpanded] = useState(false);
  const [expandedCourseIds, setExpandedCourseIds] = useState<Record<string, boolean>>({});
  const [expandedTopicKeys, setExpandedTopicKeys] = useState<Record<string, boolean>>({});

  const toggleCourse = (cid: string) => {
    setExpandedCourseIds((prev) => ({ ...prev, [cid]: !prev[cid] }));
  };

  const toggleTopic = (key: string) => {
    setExpandedTopicKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <aside className="lg:col-span-3 bg-[#F5F5F5] dark:bg-slate-900 rounded-[1.5px] overflow-hidden shadow-[2px_2px_0_rgba(0,0,0,0.08)] dark:shadow-[2px_2px_0_rgba(0,0,0,0.35)]">
      <MoodleBlockHeader
        title={tr('Điều hướng', 'Navigation')}
        moodleIcon={<MoodleNavigationBlockIcon className="w-7 h-7" />}
      />

      <div className="p-3.5 text-[12px] text-[#333333] space-y-1.5 leading-snug">
        <button
          type="button"
          onClick={onGoDashboard}
          className="block text-left font-normal hover:text-[#005F69] transition-colors cursor-pointer"
        >
          {tr('Bảng Điều khiển', 'Dashboard')}
        </button>

        <button
          type="button"
          onClick={onOpenCourses || onGoDashboard}
          className="flex items-center gap-1.5 text-left hover:text-[#005F69] transition-colors cursor-pointer"
        >
          <MoodleHomeIcon className="w-3.5 h-3.5" />
          <span>{tr('Trang chủ hệ thống', 'Site home')}</span>
        </button>

        <div>
          <button
            type="button"
            onClick={() => setPagesExpanded((v) => !v)}
            className="flex items-center gap-1 text-left font-normal hover:text-[#005F69] transition-colors cursor-pointer"
          >
            {pagesExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#777777] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#777777] shrink-0" />
            )}
            <span>{tr('Các trang của hệ thống', 'Site pages')}</span>
          </button>

          {pagesExpanded && (
            <div className="pl-4 mt-1 space-y-1">
              {onOpenSchedule && (
                <button
                  type="button"
                  onClick={onOpenSchedule}
                  className="block text-left text-[11.5px] text-[#555555] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Lịch ôn thi', 'Exam Schedule')}
                </button>
              )}
              {onOpenMaterials && (
                <button
                  type="button"
                  onClick={onOpenMaterials}
                  className="block text-left text-[11.5px] text-[#555555] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Trung tâm Tài liệu', 'Document Center')}
                </button>
              )}
              {onOpenLecturers && (
                <button
                  type="button"
                  onClick={onOpenLecturers}
                  className="block text-left text-[11.5px] text-[#555555] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Danh sách Giảng viên', 'Lecturers')}
                </button>
              )}
              {onOpenFriends && (
                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="block text-left text-[11.5px] text-[#555555] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Bạn bè', 'Friends')}
                </button>
              )}
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="block text-left text-[11.5px] text-[#555555] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Quy chế điểm UEH', 'UEH Grading Rules')}
                </button>
              )}
            </div>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setCoursesExpanded((v) => !v)}
            className="flex items-center gap-1 text-left font-normal hover:text-[#005F69] transition-colors cursor-pointer"
          >
            {coursesExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#777777] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#777777] shrink-0" />
            )}
            <span>{tr('Các khoá học của tôi', 'My courses')}</span>
          </button>

          {coursesExpanded && (
            <div className="pl-3.5 mt-1 space-y-1">
              {courses.length === 0 ? (
                <div className="text-[11px] text-[#888888] pl-2">{tr('Chưa có học phần', 'No courses yet')}</div>
              ) : (
                courses.map((c) => {
                  const courseQuizzes = sortQuizzesChronological(
                    quizzes.filter((q) => q.Course_ID === c.Course_ID)
                  );
                  const cMaterials = courseMaterials
                    .filter((m) => m.Course_ID === c.Course_ID)
                    .sort((a, b) => {
                      if (a.Order_Index !== b.Order_Index) return a.Order_Index - b.Order_Index;
                      return (a.Created_At || '').localeCompare(b.Created_At || '');
                    });
                  const cTopics = courseTopics
                    .filter((t) => t.Course_ID === c.Course_ID)
                    .sort((a, b) => a.Order_Index - b.Order_Index);

                  const topicTitles: string[] = [];
                  const seenTopics = new Set<string>(['Chung']);
                  cTopics.forEach((t) => {
                    const name = t.Title.trim();
                    if (name && !seenTopics.has(name)) {
                      seenTopics.add(name);
                      topicTitles.push(name);
                    }
                  });
                  const implicitWithTime: { name: string; createdAt: string }[] = [];
                  cMaterials.forEach((m) => {
                    const name = (m.Topic_Name || '').trim();
                    if (name && !seenTopics.has(name)) {
                      const existing = implicitWithTime.find((x) => x.name === name);
                      const t = m.Created_At || '';
                      if (!existing) implicitWithTime.push({ name, createdAt: t });
                      else if (t && (!existing.createdAt || t < existing.createdAt)) existing.createdAt = t;
                    }
                  });
                  courseQuizzes.forEach((q) => {
                    const name = (q.Section_Name || '').trim();
                    if (name && !seenTopics.has(name)) {
                      const existing = implicitWithTime.find((x) => x.name === name);
                      const t = q.Created_At || '';
                      if (!existing) implicitWithTime.push({ name, createdAt: t });
                      else if (t && (!existing.createdAt || t < existing.createdAt)) existing.createdAt = t;
                    }
                  });
                  implicitWithTime
                    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                    .forEach((it) => {
                      seenTopics.add(it.name);
                      topicTitles.push(it.name);
                    });

                  const activeQuizObj = activeQuizId
                    ? courseQuizzes.find((q) => q.Quiz_ID === activeQuizId)
                    : undefined;
                  const isActiveCourse = c.Course_ID === activeCourseId || Boolean(activeQuizObj);
                  const isOpen = expandedCourseIds[c.Course_ID] ?? isActiveCourse;

                  return (
                    <div key={c.Course_ID}>
                      <div className="flex items-start gap-1">
                        <button
                          type="button"
                          onClick={() => toggleCourse(c.Course_ID)}
                          className="mt-0.5 text-[#777777] hover:text-[#005F69] dark:hover:text-teal-300 shrink-0 transition-colors cursor-pointer"
                          aria-label={isOpen ? tr('Thu gọn học phần', 'Collapse course') : tr('Mở rộng học phần', 'Expand course')}
                        >
                          {isOpen ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCourse(c.Course_ID)}
                          className={`text-left w-full break-words hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer ${
                            isActiveCourse ? 'font-bold text-[#333333] dark:text-teal-300' : ''
                          }`}
                        >
                          {formatCourseDisplayName(c)}
                        </button>
                      </div>

                      {isOpen && (
                        <div className="pl-3.5 mt-1 space-y-1 border-l border-[#DDDDDD] dark:border-slate-700 ml-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCourseGrades ? onOpenCourseGrades(c.Course_ID) : onOpenCourse(c.Course_ID)
                            }
                            className={`flex items-center gap-1.5 text-left text-[11.5px] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer ${
                              c.Course_ID === activeCourseId && activeCourseSubView === 'grades'
                                ? 'font-bold text-[#F26522]'
                                : 'text-[#444444] dark:text-slate-300'
                            }`}
                          >
                            <MoodleGradesTableIcon className="w-3.5 h-3.5" />
                            <span>{tr('Điểm số', 'Grades')}</span>
                          </button>

                          {['Chung', ...topicTitles].map((sectionName) => {
                            const secKey = `${c.Course_ID}::${sectionName}`;
                            const secQuizzes = courseQuizzes.filter(
                              (q) => (q.Section_Name || 'Chung').trim() === sectionName
                            );
                            const secMaterials = cMaterials.filter(
                              (m) => (m.Topic_Name || 'Chung').trim() === sectionName
                            );
                            const secCombined = [
                              ...secMaterials.map((m) => ({
                                kind: 'material' as const,
                                key: `m:${m.Material_ID}`,
                                order:
                                  typeof m.Order_Index === 'number' && Number.isFinite(m.Order_Index)
                                    ? m.Order_Index
                                    : undefined,
                                createdAt: m.Created_At || '',
                                material: m,
                              })),
                              ...secQuizzes.map((q) => ({
                                kind: 'quiz' as const,
                                key: `q:${q.Quiz_ID}`,
                                order:
                                  typeof q.Order_Index === 'number' && Number.isFinite(q.Order_Index)
                                    ? q.Order_Index
                                    : undefined,
                                createdAt: q.Created_At || '',
                                quiz: q,
                              })),
                            ];
                            const orderSet = new Set<number>();
                            let allDistinct = secCombined.length > 1;
                            for (const item of secCombined) {
                              if (item.order === undefined || orderSet.has(item.order)) {
                                allDistinct = false;
                                break;
                              }
                              orderSet.add(item.order);
                            }
                            secCombined.sort((a, b) => {
                              if (allDistinct) return (a.order as number) - (b.order as number);
                              const cmp = a.createdAt.localeCompare(b.createdAt);
                              if (cmp !== 0) return cmp;
                              return (a.order ?? 999999) - (b.order ?? 999999);
                            });

                            const hasChildren = secCombined.length > 0;
                            const containsActiveQuiz = Boolean(
                              activeQuizObj && (activeQuizObj.Section_Name || 'Chung').trim() === sectionName
                            );
                            const isTopicOpen =
                              expandedTopicKeys[secKey] ??
                              (containsActiveQuiz ||
                                (c.Course_ID === activeCourseId && activeCourseSection === sectionName));

                            return (
                              <div key={secKey}>
                                <div className="flex items-start gap-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleTopic(secKey)}
                                    className="mt-0.5 text-[#777777] hover:text-[#005F69] dark:hover:text-teal-300 shrink-0 transition-colors cursor-pointer"
                                    aria-label={isTopicOpen ? tr('Thu gọn chủ đề', 'Collapse topic') : tr('Mở rộng chủ đề', 'Expand topic')}
                                  >
                                    {isTopicOpen && hasChildren ? (
                                      <ChevronDown className="w-3 h-3" />
                                    ) : (
                                      <ChevronRight className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onSelectCourseSection) {
                                        onSelectCourseSection(c.Course_ID, sectionName);
                                      } else {
                                        onOpenCourse(c.Course_ID);
                                      }
                                      if (hasChildren && !isTopicOpen) {
                                        toggleTopic(secKey);
                                      }
                                    }}
                                    className="text-left text-[11.5px] text-[#333333] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 break-words transition-colors cursor-pointer"
                                  >
                                    {sectionName === 'Chung' ? tr('Chung', 'General') : sectionName}
                                  </button>
                                </div>

                                {isTopicOpen && hasChildren && (
                                  <div className="pl-3.5 mt-1 space-y-1">
                                    {secCombined.map((entry) =>
                                      entry.kind === 'quiz' ? (
                                        <button
                                          key={entry.key}
                                          type="button"
                                          onClick={() => onSelectQuiz(entry.quiz.Quiz_ID)}
                                          className={`flex items-start gap-1.5 text-left text-[11px] break-words w-full hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer ${
                                            entry.quiz.Quiz_ID === activeQuizId
                                              ? 'font-bold text-[#333333] dark:text-white'
                                              : 'text-[#444444] dark:text-slate-300'
                                          }`}
                                        >
                                          <MoodleActivityIcon type="quiz" className="w-3.5 h-3.5 mt-0.5" />
                                          <span className="break-words">{entry.quiz.Title}</span>
                                        </button>
                                      ) : (
                                        <button
                                          key={entry.key}
                                          type="button"
                                          onClick={() => {
                                            if (onSelectCourseSection) {
                                              onSelectCourseSection(c.Course_ID, sectionName);
                                            } else {
                                              onOpenCourse(c.Course_ID);
                                            }
                                          }}
                                          className="flex items-start gap-1.5 text-left text-[11px] text-[#444444] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 break-words w-full transition-colors cursor-pointer"
                                        >
                                          <MoodleActivityIcon
                                            type={entry.material.Material_Type}
                                            className="w-3.5 h-3.5 mt-0.5"
                                          />
                                          <span className="break-words">{entry.material.Title}</span>
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export interface MoodleDropdownOption<T extends string> {
  value: T;
  label: string;
  triggerLabel?: string;
}

export function MoodleDropdown<T extends string>({
  value,
  options,
  onChange,
  icon,
  ariaLabel,
  align = 'left',
  menuMinWidthClass = 'min-w-[145px]',
  buttonPaddingClass = 'px-3 py-1.5',
  triggerClassName = '',
}: {
  value: T;
  options: MoodleDropdownOption<T>[];
  onChange: (val: T) => void;
  icon?: React.ReactNode;
  ariaLabel: string;
  align?: 'left' | 'right';
  menuMinWidthClass?: string;
  buttonPaddingClass?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeOpt = options.find((o) => o.value === value) || options[0];
  const displayLabel = activeOpt ? activeOpt.triggerLabel ?? activeOpt.label : '';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`inline-flex items-center justify-center gap-1.5 ${buttonPaddingClass} rounded-[1.5px] ${
          open ? 'bg-[#6DA500]' : 'bg-[#7AB800]'
        } hover:bg-[#6DA500] text-white text-[13px] font-normal whitespace-nowrap select-none transition-colors cursor-pointer ${triggerClassName}`}
      >
        {icon && <span className="shrink-0 flex items-center text-white">{icon}</span>}
        <span className="truncate max-w-[230px]">{displayLabel}</span>
        <span
          className="ml-0.5 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[4px] border-l-transparent border-r-transparent border-t-white shrink-0"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } top-full mt-1 ${menuMinWidthClass} bg-white dark:bg-slate-900 border border-[#D4D4D4] dark:border-slate-700 rounded-[1.5px] shadow-[0_3px_10px_rgba(0,0,0,0.12)] py-1.5 z-40`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left px-4 py-1.5 rounded-[1.5px] text-[13px] whitespace-nowrap block transition-colors cursor-pointer bg-transparent ${
                  isSelected
                    ? 'text-[#005F69] dark:text-teal-300 font-semibold hover:text-[#F26522] dark:hover:text-orange-400'
                    : 'text-[#333333] dark:text-slate-200 font-normal hover:text-[#005F69] dark:hover:text-teal-300'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

