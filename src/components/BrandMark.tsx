interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-8 w-8' }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="128" height="128" rx="28" fill="#121316" />
      <rect x="26" y="26" width="35" height="35" rx="9" fill="#2A2D35" />
      <rect x="67" y="26" width="35" height="35" rx="9" fill="#F5F5F7" />
      <rect x="26" y="67" width="35" height="35" rx="9" fill="#2A2D35" />
      <rect x="67" y="67" width="35" height="35" rx="9" fill="#2A2D35" />
    </svg>
  );
}
