import type { CSSProperties } from 'react';
import { hueOf, initialOf } from './format';

/** A person's initial in a ring of their own colour (the same everywhere in the hall). */
export function PersonBadge({
  name,
  personKey,
  size = 'md',
}: {
  name: string;
  personKey: string;
  size?: 'sm' | 'md' | 'xl';
}) {
  return (
    <span
      className={`person-badge pb-${size}`}
      style={{ '--hue': hueOf(personKey) } as CSSProperties}
      aria-hidden="true"
    >
      {initialOf(name)}
    </span>
  );
}
