import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { AuthUser } from '@celebration/shared';
import { CustomerLoginForm } from './CustomerLoginForm';

interface CustomerLoginModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (user: AuthUser) => void;
}

export function CustomerLoginModal({ open, onOpenChange, onSuccess }: CustomerLoginModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Customer Verification</DialogTitle>
        </DialogHeader>
        <CustomerLoginForm
          onSuccess={(user) => {
            onOpenChange(false);
            onSuccess(user);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
