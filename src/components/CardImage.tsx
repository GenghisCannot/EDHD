import { useState } from 'react'
import { Layers } from 'lucide-react'

type CardImageProps = {
  src?: string
  alt: string
  className?: string
  loading?: 'lazy' | 'eager'
  compact?: boolean
}

export function CardImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  loading = 'lazy',
  compact = false,
}: CardImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const hasValidSrc = Boolean(src) && failedSrc !== src

  if (!hasValidSrc) {
    return (
      <div
        aria-label={alt}
        className="flex h-full w-full flex-col items-center justify-center bg-[#DFCFAF] p-1.5 text-center text-[#6B5A48]"
      >
        <Layers className={compact ? 'h-3.5 w-3.5 opacity-70' : 'h-5 w-5 opacity-70'} />
        {!compact && alt && (
          <span className="mt-1 line-clamp-2 font-serif text-[11px] font-medium leading-tight text-[#241C14]">
            {alt}
          </span>
        )}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailedSrc(src ?? null)}
      className={className}
    />
  )
}
