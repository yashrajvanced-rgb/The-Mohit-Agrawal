interface TaaraMarkProps {
  size?: number;
  className?: string;
}

export function TaaraMark({ size = 24, className = '' }: TaaraMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 3C16.8 10.2 21.8 15.2 29 16C21.8 16.8 16.8 21.8 16 29C15.2 21.8 10.2 16.8 3 16C10.2 15.2 15.2 10.2 16 3Z"
        fill="var(--primary)"
      />
      <circle cx="24.5" cy="7.5" r="2.1" fill="var(--accent)" />
    </svg>
  );
}
