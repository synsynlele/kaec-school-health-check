export function SchoolIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 360 180" className="h-auto w-full max-w-[320px]">
      <defs>
        <linearGradient id="entrance-halo" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#34d399" stopOpacity=".35" />
          <stop offset="1" stopColor="#2563eb" stopOpacity=".06" />
        </linearGradient>
        <linearGradient id="entrance-building" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#93c5fd" />
          <stop offset="1" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <path d="M50 153a130 130 0 0 1 260 0Z" fill="url(#entrance-halo)" />
      <path d="M23 155h314" stroke="#6ee7b7" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
      <rect x="72" y="90" width="216" height="64" rx="5" fill="#14315a" stroke="#60a5fa" strokeOpacity=".75" />
      <path d="M134 154V78l46-30 46 30v76Z" fill="url(#entrance-building)" stroke="#bfdbfe" strokeWidth="1.5" />
      <path d="m126 81 54-35 54 35" fill="none" stroke="#bfdbfe" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M180 46V19m0 1c12-7 21 7 34 0v19c-13 7-22-7-34 0" stroke="#dbeafe" strokeWidth="2" fill="none" strokeLinejoin="round" />
      <circle cx="180" cy="83" r="12" fill="#0b1e3c" stroke="#dbeafe" strokeWidth="2" />
      <path d="M180 76v8l5 3" fill="none" stroke="#dbeafe" strokeWidth="2" strokeLinecap="round" />
      <rect x="164" y="117" width="32" height="37" rx="3" fill="#0b1e3c" stroke="#a7f3d0" strokeWidth="2" />
      <path d="M180 119v34" stroke="#a7f3d0" strokeOpacity=".6" />
      {[89, 112, 237, 260].map((x) => <rect key={x} x={x} y="107" width="14" height="23" rx="2" fill="#a7f3d0" opacity=".85" />)}
      {[50, 310].map((x) => (
        <g key={x}><path d={`M${x} 151v-29`} stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" /><circle cx={x} cy="116" r="16" fill="#047857" /><circle cx={x-5} cy="111" r="10" fill="#34d399" /></g>
      ))}
      <path d="M155 161h50m-62 7h74" stroke="#93c5fd" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

