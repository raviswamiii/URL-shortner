import type { IconProps } from "./icons";

/** Icons the admin panel needs beyond the shared set in icons.tsx (same stroke style). */
function AdminIcon({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </AdminIcon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </AdminIcon>
  );
}

export function InboxIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </AdminIcon>
  );
}

export function ActivityIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </AdminIcon>
  );
}

export function BanIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m4.9 4.9 14.2 14.2" />
    </AdminIcon>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <AdminIcon {...props}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4M12 17h.01" />
    </AdminIcon>
  );
}
