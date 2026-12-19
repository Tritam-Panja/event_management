import type { ReactNode } from 'react';

export function Section({
  id,
  title,
  action,
  children,
}: {
  id?: string;
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="py-8 md:py-10 border-b last:border-b-0">
      <div className="mx-auto max-w-7xl px-4">
        {(title || action) && (
          <div className="mb-5 flex items-center justify-between gap-4">
            {title && <h2 className="text-xl font-semibold tracking-tight">{title}</h2>}
            {action}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
