'use client'

import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number; className?: string }

function iconStyle(size: number = 24) {
  return { width: size, height: size, flexShrink: 0 } as React.CSSProperties
}

/** Website Design & Build — custom website from structure up */
export function WebsiteDesignIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 9h6M9 12h6M9 15h4" />
      <path d="M12 3v3M12 18v3" />
    </svg>
  )
}

/** Rebuilds & Rescues — fix existing site */
export function RebuildIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      <polyline points="23 7 17 7 17 13" />
      <rect x="3" y="8" width="10" height="10" rx="2" />
      <path d="M7 12h6M7 15h4" />
    </svg>
  )
}

/** Local Business Sites — fixed price template */
export function LocalBusinessIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
      <path d="M12 16v4" />
      <path d="M8 16h8" />
    </svg>
  )
}

/** Category icons for the 10 business types */
export function CafeIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M10 2v2" />
      <path d="M14 2v2" />
      <path d="M16 8a1 1 0 0 1 1 1v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H6a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7a1 1 0 0 1 1-1h1" />
      <ellipse cx="12" cy="5" rx="3" ry="1" />
    </svg>
  )
}

export function RestaurantIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" />
      <path d="M12 6v6l4 2" />
    </svg>
  )
}

export function GymIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z" />
      <path d="M8 12l4 4 6-6" />
    </svg>
  )
}

export function ClinicIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2v20M17 15H7" />
      <path d="M19 5H5a2 2 0 0 0 0 4h14a2 2 0 0 1 0 4H5a2 2 0 0 0 0 4h14" />
    </svg>
  )
}

export function DentistIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 0 0-7 17c1.5 0 3-.5 4-1.5" />
      <path d="M9 12l2 2 4-4" />
      <path d="M12 16v4" />
    </svg>
  )
}

export function SalonIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
      <line x1="12" y1="2" x2="12" y2="4" />
      <line x1="12" y1="17" x2="12" y2="19" />
    </svg>
  )
}

export function BakeryIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2z" />
      <path d="M12 6v6l4 2" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="17" r="3" />
    </svg>
  )
}

export function RealEstateIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
      <path d="M12 16v4" />
      <path d="M8 16h8" />
    </svg>
  )
}

export function InteriorDesignIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M15 3v18" />
      <path d="M3 9h18M3 15h18" />
    </svg>
  )
}

export function YogaStudioIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 0 1 7.07 17.07" />
      <path d="M17 17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4" />
      <path d="M12 14v8" />
      <path d="M8 16h8" />
    </svg>
  )
}

/** Process step icons */
export function StepUnderstandIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M15 12l-4 4-4-4" />
    </svg>
  )
}

export function StepBuildIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="M5 12h14" />
      <path d="M5 6h14" />
      <path d="M5 18h14" />
      <path d="M18 12a6 6 0 0 0-12 0" />
    </svg>
  )
}

export function StepReviewIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  )
}

export function StepLaunchIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
      <path d="M12 15h.01" />
      <path d="M12 12h.01" />
      <path d="M7.5 10.5a2.5 2.5 0 0 1 3-3" />
      <path d="M21 12c.55 0 1.25-.36 1.5-.9a4.5 4.5 0 0 0-5-6c-.73 0-1.31.37-1.5.9" />
      <path d="M18 3a6 6 0 0 1 6 6 3 3 0 0 1-3 3h-3" />
    </svg>
  )
}

/** Feature/CAPABILITY icons */
export function PerformanceIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <polyline points="23 4 17 4 17 10" />
      <path d="M3 20v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  )
}

export function AccessibilityIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12l2 2 4-4" />
    </svg>
  )
}

export function SEOIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  )
}

export function ProductionReactIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 8v8M8 12h8" />
      <path d="M9 9h6M9 12h6M9 15h4" />
    </svg>
  )
}

/** Contact/Enquiry icons */
export function WhatsAppIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.454.13-.606.134-.133.298-.347.446-.52.173-.172.2-.298.3-.498.099-.198.05-.371-.025-.52-.075-.148-.669-1.611-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.373.154.526.077.666-.077.174-.2.448-.546.675-.828.088-.094.207-.22.257-.323.05-.102.065-.157.047-.221-.02-.065-.176-.352-.384-.634l-.14-.166c-.274-.33-.547-.646-.846-.846-.173-.113-.386-.15-.57-.15-.173 0-.359.036-.53.102-.173.066-.359.186-.47.324-.122.123-.226.31-.27.47-.047.15-.068.3-.05.45.02.15.05.336.074.46.03.15.08.274.2.36.27.198.584.245 1.046.102.502-.149 2.207-1.82 2.207-3.804 0-.544-.094-1.133-.253-1.486-.198-.436-.437-.63-.65-.845z" />
    </svg>
  )
}

export function EmailIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  )
}

export function PhoneIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}

export function InstagramIcon({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={iconStyle(size)}
      className={className}
      {...props}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}

/** Map from category name to icon component */
export const categoryIconMap: Record<string, React.ComponentType<IconProps>> = {
  'Café': CafeIcon,
  'Cafe': CafeIcon,
  'Restaurant': RestaurantIcon,
  'Gym': GymIcon,
  'Clinic': ClinicIcon,
  'Dentist': DentistIcon,
  'Salon': SalonIcon,
  'Bakery': BakeryIcon,
  'Real Estate': RealEstateIcon,
  'Interior Design': InteriorDesignIcon,
  'Yoga Studio': YogaStudioIcon,
}

export const serviceIconMap: Record<string, React.ComponentType<IconProps>> = {
  'Website design and build': WebsiteDesignIcon,
  'Rebuilds and rescues': RebuildIcon,
  'Local business sites': LocalBusinessIcon,
}

export const processIconMap: Record<string, React.ComponentType<IconProps>> = {
  'Understand': StepUnderstandIcon,
  'Build': StepBuildIcon,
  'Review': StepReviewIcon,
  'Launch and hand over': StepLaunchIcon,
}