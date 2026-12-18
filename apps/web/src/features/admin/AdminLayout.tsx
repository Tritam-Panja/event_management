import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, LogOut } from 'lucide-react';
import { hasPermission, PERMISSIONS, type Permission, type Role } from '@celebration/shared';
import { useAuth } from '@/features/auth/AuthProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

interface NavItem {
  to: string;
  label: string;
  permission: Permission;
  end?: boolean;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { to: '/admin', label: 'Bookings', permission: PERMISSIONS.BOOKINGS_READ, end: true },
  { to: '/admin/catalogue', label: 'Experiences', permission: PERMISSIONS.CATALOGUE_EDIT_TEXT },
  { to: '/admin/categories', label: 'Categories', permission: PERMISSIONS.CATALOGUE_EDIT_TEXT },
  { to: '/admin/addons', label: 'Add-ons', permission: PERMISSIONS.CATALOGUE_EDIT_TEXT },
  { to: '/admin/pricing', label: 'Pricing', permission: PERMISSIONS.CATALOGUE_EDIT_PRICE },
  { to: '/admin/slots', label: 'Slots', permission: PERMISSIONS.SLOTS_MANAGE },
  { to: '/admin/coupons', label: 'Coupons', permission: PERMISSIONS.COUPONS_MANAGE },
  { to: '/admin/refunds', label: 'Refunds', permission: PERMISSIONS.REFUNDS_CREATE },
  { to: '/admin/reviews', label: 'Reviews', permission: PERMISSIONS.REVIEWS_MODERATE },
  { to: '/admin/leads', label: 'Leads', permission: PERMISSIONS.LEADS_MANAGE },
  {
    to: '/admin/service-areas',
    label: 'Service Areas',
    permission: PERMISSIONS.SERVICE_AREAS_MANAGE,
  },
  { to: '/admin/settings', label: 'Settings', permission: PERMISSIONS.SETTINGS_MANAGE },
  { to: '/admin/staff', label: 'Staff', permission: PERMISSIONS.STAFF_MANAGE },
  { to: '/admin/audit', label: 'Audit Logs', permission: PERMISSIONS.AUDIT_READ },
];

function SidebarLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const visibleItems = ADMIN_NAV_ITEMS.filter((item) => hasPermission(role, item.permission));

  return (
    <nav className="space-y-1">
      {visibleItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role: Role = user?.role ?? 'GUEST';

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-muted/20">
      <aside className="hidden w-60 shrink-0 border-r bg-background p-4 md:block">
        <div className="mb-6 px-3 text-base font-semibold">Celebration Admin</div>
        <SidebarLinks role={role} />
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-background px-4 md:px-6">
          <div className="flex items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                    <Menu className="h-4 w-4" />
                  </Button>
                }
              />
              <SheetContent side="left" className="w-64">
                <SheetHeader className="mb-4">
                  <SheetTitle>Celebration Admin</SheetTitle>
                </SheetHeader>
                <SidebarLinks role={role} onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <span className="text-sm font-medium md:hidden">Celebration Admin</span>
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="gap-2">
                    <span>{user?.name || user?.email || 'Account'}</span>
                    <Badge variant="secondary">{user?.role}</Badge>
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-xs text-muted-foreground">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void handleLogout()}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="sm" onClick={() => void handleLogout()} className="gap-1.5">
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
