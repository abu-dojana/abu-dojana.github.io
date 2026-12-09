import type { JSX } from 'preact';

interface IconProps {
  size?: number;
  class?: string;
}

function Svg({
  size = 16,
  class: className,
  children,
}: IconProps & { children: JSX.Element | JSX.Element[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}><path d="M10 4v12M4 10h12" /></Svg>
);
export const TrashIcon = (p: IconProps) => (
  <Svg {...p}><path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M6 5.5l.7 10.2a1.3 1.3 0 0 0 1.3 1.3h4a1.3 1.3 0 0 0 1.3-1.3L14 5.5" /></Svg>
);
export const UpIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 12 5-5 5 5" /></Svg>
);
export const DownIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 8 5 5 5-5" /></Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}><rect x="7" y="7" width="9" height="9" rx="1.5" /><path d="M4 13V5a1.5 1.5 0 0 1 1.5-1.5H13" /></Svg>
);
export const UploadIcon = (p: IconProps) => (
  <Svg {...p}><path d="M10 13V4M6.5 7.5 10 4l3.5 3.5M4 14.5v1A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-1" /></Svg>
);
export const ImageIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="4" width="14" height="12" rx="1.8" /><circle cx="7.2" cy="8.2" r="1.2" /><path d="m17 13-3.5-3.5-5.5 5.5" /></Svg>
);
export const FileIcon = (p: IconProps) => (
  <Svg {...p}><path d="M5.5 3h6l3.5 3.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M11.5 3v3.5H15" /></Svg>
);
export const AwardIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10" cy="8" r="4.5" /><path d="M7.5 11.8 6.5 17l3.5-1.8L13.5 17l-1-5.2" /></Svg>
);
export const TextIcon = (p: IconProps) => (
  <Svg {...p}><path d="M4 5.5h12M4 10h9M4 14.5h11" /></Svg>
);
export const GridIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1" /><rect x="11" y="3.5" width="5.5" height="5.5" rx="1" /><rect x="3.5" y="11" width="5.5" height="5.5" rx="1" /><rect x="11" y="11" width="5.5" height="5.5" rx="1" /></Svg>
);
export const ListIcon = (p: IconProps) => (
  <Svg {...p}><path d="M7 5.5h9M7 10h9M7 14.5h9" /><circle cx="4" cy="5.5" r=".9" fill="currentColor" /><circle cx="4" cy="10" r=".9" fill="currentColor" /><circle cx="4" cy="14.5" r=".9" fill="currentColor" /></Svg>
);
export const LinkIcon = (p: IconProps) => (
  <Svg {...p}><path d="M8.5 11.5 11.5 8.5M7 9l-1.5 1.5a2.8 2.8 0 0 0 4 4L11 13M13 11l1.5-1.5a2.8 2.8 0 0 0-4-4L9 7" /></Svg>
);
export const VideoIcon = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="5" width="14" height="10" rx="1.8" /><path d="m8.5 8 4 2-4 2V8Z" fill="currentColor" /></Svg>
);
export const SparkleIcon = (p: IconProps) => (
  <Svg {...p}><path d="M10 3v14M3 10h14M5.5 5.5l9 9M14.5 5.5l-9 9" /></Svg>
);
export const EyeIcon = (p: IconProps) => (
  <Svg {...p}><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2.2" /></Svg>
);
export const SaveIcon = (p: IconProps) => (
  <Svg {...p}><path d="M4.5 3.5h9l2 2v10a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z" /><path d="M7 3.5v4h5v-4M7 16.5v-4h6v4" /></Svg>
);
export const CloudIcon = (p: IconProps) => (
  <Svg {...p}><path d="M6.2 15.5h8a3.3 3.3 0 0 0 .5-6.5A4.6 4.6 0 0 0 5.9 7.8a3.2 3.2 0 0 0 .3 7.7Z" /></Svg>
);
export const MenuIcon = (p: IconProps) => (
  <Svg {...p}><path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" /></Svg>
);
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10" cy="10" r="2.6" /><path d="M10 3.2v1.6M10 15.2v1.6M3.2 10h1.6M15.2 10h1.6M5.2 5.2l1.1 1.1M13.7 13.7l1.1 1.1M14.8 5.2l-1.1 1.1M6.3 13.7l-1.1 1.1" /></Svg>
);
export const FolderIcon = (p: IconProps) => (
  <Svg {...p}><path d="M3 5.5a1.5 1.5 0 0 1 1.5-1.5H8l1.6 1.8h5.9A1.5 1.5 0 0 1 17 7.3v7.2a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5v-9Z" /></Svg>
);
export const GripIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="7.5" cy="5.5" r=".9" fill="currentColor" /><circle cx="12.5" cy="5.5" r=".9" fill="currentColor" /><circle cx="7.5" cy="10" r=".9" fill="currentColor" /><circle cx="12.5" cy="10" r=".9" fill="currentColor" /><circle cx="7.5" cy="14.5" r=".9" fill="currentColor" /><circle cx="12.5" cy="14.5" r=".9" fill="currentColor" /></Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 5 10 10M15 5 5 15" /></Svg>
);
export const SearchIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="9" cy="9" r="5" /><path d="m13 13 3.5 3.5" /></Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}><path d="m4.5 10.5 3.5 3.5 7.5-8" /></Svg>
);
export const ExternalIcon = (p: IconProps) => (
  <Svg {...p}><path d="M11 4h5v5M16 4l-7 7M8.5 5.5H5a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 5 16.5h8a1.5 1.5 0 0 0 1.5-1.5v-3.5" /></Svg>
);
