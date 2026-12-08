// Shared outline icons: fixed geometry keeps navigation aligned across fonts and platforms.
const icons = {
  eye: (
    <>
      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M3 3l18 18M10 6.2c.6-.1 1.3-.2 2-.2 6.4 0 10 6 10 6a16 16 0 0 1-3.7 3.8M6 7.8A16 16 0 0 0 2 12s3.6 6 10 6c1.4 0 2.7-.3 3.8-.7" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="7" height="18" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18" />
    </>
  ),
  registrations: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h3" />
    </>
  ),
  organization: (
    <>
      <circle cx="12" cy="6" r="3" />
      <path d="M6 21v-3a6 6 0 0 1 12 0v3M5 7a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M2 21v-3a4 4 0 0 1 3-4m17 7v-3a4 4 0 0 0-3-4" />
    </>
  ),
  room: <path d="M3 21h18M5 21V3h14v18M9 7h1m4 0h1m-6 4h1m4 0h1m-5 10v-6h4v6" />,
  reservation: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18m-12 5 2 2 4-4" />
    </>
  ),
  attendance: <path d="m3 6 2 2 3-4m3 2h10M3 14l2 2 3-4m3 2h10M3 21h5m3 0h10" />,
  users: (
    <>
      <circle cx="9" cy="7" r="4" />
      <path d="M2 21v-2a7 7 0 0 1 14 0v2m0-18a4 4 0 0 1 0 8m3 4a6 6 0 0 1 3 4v2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </>
  ),
};

export default function Icon({ name }) {
  return (
    <svg
      className="icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {icons[name] || icons.overview}
    </svg>
  );
}
