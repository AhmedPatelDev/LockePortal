'use client';

function IconSvg({ className = 'h-4 w-4', children, filled = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function PlusIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </IconSvg>
  );
}

export function CloseIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </IconSvg>
  );
}

export function ChevronUpIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="m18 15-6-6-6 6" />
    </IconSvg>
  );
}

export function ChevronDownIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="m6 9 6 6 6-6" />
    </IconSvg>
  );
}

export function RefreshIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </IconSvg>
  );
}

export function SlidersIcon({ className }) {
  return (
    <IconSvg className={className}>
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </IconSvg>
  );
}

export function PencilIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </IconSvg>
  );
}

export function GripIcon({ className }) {
  return (
    <IconSvg className={className}>
      <circle cx="9" cy="6" r="1" />
      <circle cx="15" cy="6" r="1" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="9" cy="18" r="1" />
      <circle cx="15" cy="18" r="1" />
    </IconSvg>
  );
}

export function ExternalLinkIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </IconSvg>
  );
}

export function BookmarkIcon({ className, filled = false }) {
  return (
    <IconSvg className={className} filled={filled}>
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </IconSvg>
  );
}

export function RssIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M4 11a9 9 0 0 1 9 9" />
      <path d="M4 4a16 16 0 0 1 16 16" />
      <circle cx="5" cy="19" r="1" />
    </IconSvg>
  );
}

export function GridIcon({ className }) {
  return (
    <IconSvg className={className}>
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </IconSvg>
  );
}

export function CpuIcon({ className }) {
  return (
    <IconSvg className={className}>
      <rect width="16" height="16" x="4" y="4" rx="2" />
      <rect width="6" height="6" x="9" y="9" rx="1" />
      <path d="M15 2v2" />
      <path d="M15 20v2" />
      <path d="M2 15h2" />
      <path d="M2 9h2" />
      <path d="M20 15h2" />
      <path d="M20 9h2" />
      <path d="M9 2v2" />
      <path d="M9 20v2" />
    </IconSvg>
  );
}

export function ActivityIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </IconSvg>
  );
}

export function SparklesIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    </IconSvg>
  );
}

export function ArrowLeftIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </IconSvg>
  );
}

export function ArrowRightIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </IconSvg>
  );
}

export function ArrowUpIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </IconSvg>
  );
}

export function ArrowDownIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </IconSvg>
  );
}

export function CheckIcon({ className }) {
  return (
    <IconSvg className={className}>
      <path d="M20 6 9 17l-5-5" />
    </IconSvg>
  );
}
