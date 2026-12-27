import type { ReactNode } from 'react';

interface Props {
  size: number;
  className?: string;
}

const Stroked = ({ size, className, box = 24, width = 2, children }: Props & { box?: number; width?: number; children: ReactNode }) => (
  <svg
    aria-hidden="true"
    className={className}
    width={size}
    height={size}
    viewBox={`0 0 ${box} ${box}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const Filled = ({ size, className, path }: Props & { path: string }) => (
  <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d={path} />
  </svg>
);

export const HistoryIcon = (props: Props) => (
  <Stroked {...props}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />
  </Stroked>
);

export const PlusIcon = (props: Props) => (
  <Stroked {...props}>
    <path d="M12 5v14M5 12h14" />
  </Stroked>
);

export const ChevronIcon = (props: Props) => (
  <Stroked {...props} box={16} width={2.2}>
    <path d="M3 6l5 5 5-5" />
  </Stroked>
);

export const MicIcon = (props: Props) => (
  <Stroked {...props}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Stroked>
);

export const TrashIcon = (props: Props) => (
  <Stroked {...props}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
  </Stroked>
);

export const DownloadIcon = (props: Props) => (
  <Stroked {...props}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </Stroked>
);

export const CheckIcon = (props: Props) => (
  <Stroked {...props}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Stroked>
);

export const PlayIcon = (props: Props) => <Filled {...props} path="M7 4.5v15l12-7.5z" />;

export const StopIcon = (props: Props) => <Filled {...props} path="M6 6h12v12H6z" />;
