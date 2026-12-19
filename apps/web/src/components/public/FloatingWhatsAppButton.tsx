import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function FloatingWhatsAppButton({ href }: { href: string | null }) {
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="fixed bottom-4 right-4 z-40"
    >
      <Button size="lg" className="gap-2 shadow-md">
        <MessageCircle className="h-4 w-4" />
        <span>WhatsApp</span>
      </Button>
    </a>
  );
}
