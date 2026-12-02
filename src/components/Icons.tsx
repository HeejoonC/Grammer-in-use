import type { ReactNode } from 'react'

function Svg({ children, size = 24, fill = false }: { children: ReactNode; size?: number; fill?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

type P = { size?: number }

export const IconPlay = ({ size }: P) => (
  <Svg size={size} fill>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </Svg>
)
export const IconPause = ({ size }: P) => (
  <Svg size={size} fill>
    <rect x="6" y="5" width="4.5" height="14" rx="1.2" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
  </Svg>
)
export const IconStop = ({ size }: P) => (
  <Svg size={size} fill>
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </Svg>
)
export const IconNext = ({ size }: P) => (
  <Svg size={size} fill>
    <path d="M5 6.2v11.6a.8.8 0 0 0 1.24.67L15 12.67v5.13a1.2 1.2 0 0 0 2.4 0V6.2a1.2 1.2 0 0 0-2.4 0v5.13L6.24 5.53A.8.8 0 0 0 5 6.2z" />
  </Svg>
)
export const IconPrev = ({ size }: P) => (
  <Svg size={size} fill>
    <path d="M19 6.2v11.6a.8.8 0 0 1-1.24.67L9 12.67v5.13a1.2 1.2 0 0 1-2.4 0V6.2a1.2 1.2 0 0 1 2.4 0v5.13l8.76-5.8A.8.8 0 0 1 19 6.2z" />
  </Svg>
)
export const IconBack = ({ size }: P) => (
  <Svg size={size}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)
export const IconChevron = ({ size }: P) => (
  <Svg size={size}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
)
export const IconGear = ({ size }: P) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
  </Svg>
)
export const IconSliders = ({ size }: P) => (
  <Svg size={size}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </Svg>
)
export const IconStar = ({ size, on }: P & { on?: boolean }) => (
  <svg
    width={size ?? 24}
    height={size ?? 24}
    viewBox="0 0 24 24"
    fill={on ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3.6l2.6 5.27 5.82.85-4.21 4.1.99 5.8L12 16.88 6.8 19.62l.99-5.8-4.21-4.1 5.82-.85L12 3.6z" />
  </svg>
)
export const IconPlus = ({ size }: P) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const IconClose = ({ size }: P) => (
  <Svg size={size}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)
export const IconSpeaker = ({ size }: P) => (
  <Svg size={size}>
    <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" fill="currentColor" stroke="none" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
)
export const IconUp = ({ size }: P) => (
  <Svg size={size}>
    <path d="M6 14l6-6 6 6" />
  </Svg>
)
export const IconDown = ({ size }: P) => (
  <Svg size={size}>
    <path d="M6 10l6 6 6-6" />
  </Svg>
)
export const IconTrash = ({ size }: P) => (
  <Svg size={size}>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" />
  </Svg>
)
