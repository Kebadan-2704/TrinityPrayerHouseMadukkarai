interface CountryFlagProps {
  code: 'in' | 'ae' | 'us' | 'gb' | 'ru' | 'kw' | 'ca' | 'au' | 'kr';
  alt: string;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Zero-network inline SVG flags replacing external flagcdn.com requests
 * (eliminates 11 external HTTP/TLS round-trips across Footer and LangPicker).
 */
export default function CountryFlag({
  code,
  alt,
  width = 16,
  height = 11,
  className,
}: CountryFlagProps) {
  const shared = {
    width,
    height,
    viewBox: '0 0 24 16',
    role: 'img' as const,
    'aria-label': alt,
    className,
    style: { borderRadius: 2, flexShrink: 0, display: 'inline-block' as const },
  };

  switch (code) {
    case 'in':
      return (
        <svg {...shared}>
          <rect width="24" height="5.33" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#138808" />
          <circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" strokeWidth="0.9" />
          <circle cx="12" cy="8" r="0.5" fill="#000080" />
        </svg>
      );
    case 'ae':
      return (
        <svg {...shared}>
          <rect x="6" width="18" height="5.33" fill="#00732F" />
          <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
          <rect x="6" y="10.67" width="18" height="5.33" fill="#000000" />
          <rect width="6" height="16" fill="#FF0000" />
        </svg>
      );
    case 'us':
      return (
        <svg {...shared}>
          <rect width="24" height="16" fill="#B22234" />
          <path d="M0 2.3H24M0 4.6H24M0 6.9H24M0 9.2H24M0 11.5H24M0 13.8H24" stroke="#FFFFFF" strokeWidth="1.15" />
          <rect width="10.5" height="8.5" fill="#3C3B6E" />
        </svg>
      );
    case 'gb':
      return (
        <svg {...shared}>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="2.8" />
        </svg>
      );
    case 'ru':
      return (
        <svg {...shared}>
          <rect width="24" height="5.33" fill="#FFFFFF" />
          <rect y="5.33" width="24" height="5.34" fill="#0039A6" />
          <rect y="10.67" width="24" height="5.33" fill="#D52B1E" />
        </svg>
      );
    case 'kw':
      return (
        <svg {...shared}>
          <rect width="24" height="5.33" fill="#007A3D" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#CE1126" />
          <polygon points="0,0 7,5.33 7,10.67 0,16" fill="#000000" />
        </svg>
      );
    case 'ca':
      return (
        <svg {...shared}>
          <rect width="6" height="16" fill="#FF0000" />
          <rect x="6" width="12" height="16" fill="#FFFFFF" />
          <rect x="18" width="6" height="16" fill="#FF0000" />
          <path d="M12 3.2L13.1 6.2L15.6 5.5L14.3 8.1L16 9.3L13.2 9.8L13.4 11.4L12.4 11.2V13H11.6V11.2L10.6 11.4L10.8 9.8L8 9.3L9.7 8.1L8.4 5.5L10.9 6.2Z" fill="#FF0000" />
        </svg>
      );
    case 'au':
      return (
        <svg {...shared}>
          <rect width="24" height="16" fill="#00008B" />
          <path d="M0 0L12 8M12 0L0 8" stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="M0 0L12 8M12 0L0 8" stroke="#FF0000" strokeWidth="0.9" />
          <path d="M6 0V8M0 4H12" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M6 0V8M0 4H12" stroke="#FF0000" strokeWidth="1.4" />
          <circle cx="6" cy="12" r="1.4" fill="#FFFFFF" />
          <circle cx="18" cy="3.2" r="0.8" fill="#FFFFFF" />
          <circle cx="15.2" cy="6.8" r="0.8" fill="#FFFFFF" />
          <circle cx="20.6" cy="6.2" r="0.8" fill="#FFFFFF" />
          <circle cx="18" cy="12.6" r="0.9" fill="#FFFFFF" />
          <circle cx="19.3" cy="9.2" r="0.55" fill="#FFFFFF" />
        </svg>
      );
    case 'kr':
      return (
        <svg {...shared}>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="3.6" fill="#CD2E3A" />
          <path d="M8.4 8a3.6 3.6 0 0 0 7.2 0a1.8 1.8 0 0 1-3.6 0a1.8 1.8 0 0 0-3.6 0Z" fill="#0047A0" />
          <g stroke="#000000" strokeWidth="0.85" strokeLinecap="butt">
            <path d="M4.2 5.1L6.6 2.7M5.0 5.9L7.4 3.5M5.8 6.7L8.2 4.3" />
            <path d="M15.8 11.7L18.2 9.3M16.6 12.5L19.0 10.1M17.4 13.3L19.8 10.9" />
            <path d="M15.8 4.3L18.2 6.7M16.6 3.5L19.0 5.9M17.4 2.7L19.8 5.1" />
            <path d="M4.2 10.9L6.6 13.3M5.0 10.1L7.4 12.5M5.8 9.3L8.2 11.7" />
          </g>
        </svg>
      );
  }
}
