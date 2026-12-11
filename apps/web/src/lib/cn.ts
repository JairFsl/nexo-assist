import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'badge',
            'tag',
            'caption',
            'note',
            'label',
            'ui',
            'body',
            'title',
            'brand',
            'display-sm',
            'display',
            'display-lg',
          ],
        },
      ],
      shadow: [{ shadow: ['input', 'control', 'bubble', 'raised', 'card', 'cta'] }],
    },
  },
})

/** Joins conditional class names and resolves Tailwind conflicts, aware of the custom type scale. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
