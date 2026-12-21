import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Menu, Search } from 'lucide-react';
import {
  formatINR,
  publicSearchResponseSchema,
  type PublicCategory,
  type PublicSearchResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useCustomer } from '@/features/customer/useCustomer';
import { PUBLIC_COPY } from '@/features/public/content';

interface SuggestionOption {
  label: string;
  sublabel: string;
  to: string;
}

export function PublicHeader({ navCategories }: { navCategories: PublicCategory[] }) {
  const navigate = useNavigate();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { customer, logout } = useCustomer();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data: searchResult } = useQuery<PublicSearchResponse>({
    queryKey: ['public', 'search', debouncedQuery],
    enabled: debouncedQuery.length >= 2,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const data = await apiFetch<PublicSearchResponse>(
        `/api/public/search?q=${encodeURIComponent(debouncedQuery)}`,
        { signal },
      );
      return publicSearchResponseSchema.parse(data);
    },
  });

  const options = useMemo<SuggestionOption[]>(() => {
    if (!searchResult) return [];
    const catOpts: SuggestionOption[] = searchResult.categories.map((c) => ({
      label: c.name,
      sublabel: 'Category',
      to: `/experiences/${c.slug}`,
    }));
    const expOpts: SuggestionOption[] = searchResult.experiences.map((e) => ({
      label: e.title,
      sublabel: formatINR(e.basePricePaise),
      to: `/experience/${e.slug}`,
    }));
    return [...catOpts, ...expOpts];
  }, [searchResult]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && activeIndex === -1 && searchInput.trim().length >= 2) {
      e.preventDefault();
      setSuggestionsOpen(false);
      navigate(`/search?q=${encodeURIComponent(searchInput.trim())}`);
      return;
    }

    if (!suggestionsOpen || options.length === 0) {
      if (e.key === 'Escape') setSuggestionsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && options[activeIndex]) {
      e.preventDefault();
      const chosen = options[activeIndex];
      setSuggestionsOpen(false);
      setActiveIndex(-1);
      navigate(chosen.to);
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveIndex(-1);
    }
  };

  const primaryNav = navCategories.slice(0, 5);
  const moreNav = navCategories.slice(5);

  return (
    <header className="border-b bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                  <Menu className="h-4 w-4" />
                </Button>
              }
            />
            <SheetContent side="left" className="w-72 overflow-y-auto">
              <SheetHeader className="mb-4">
                <SheetTitle>{PUBLIC_COPY.brandName}</SheetTitle>
              </SheetHeader>
              <Accordion className="w-full">
                {navCategories.map((cat) => (
                  <AccordionItem key={cat.id} value={cat.id}>
                    <AccordionTrigger>{cat.name}</AccordionTrigger>
                    <AccordionContent>
                      <ul className="space-y-2 pl-2 text-sm">
                        <li>
                          <Link
                            to={`/experiences/${cat.slug}`}
                            className="block py-1 font-medium"
                            onClick={() => setMobileOpen(false)}
                          >
                            All {cat.name}
                          </Link>
                        </li>
                        {cat.children.map((child) => (
                          <li key={child.id}>
                            <Link
                              to={`/experiences/${child.slug}`}
                              className="block py-1 text-muted-foreground"
                              onClick={() => setMobileOpen(false)}
                            >
                              {child.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
              <div className="mt-6 space-y-2 border-t pt-4 text-sm">
                <Link
                  to="/help"
                  className="block py-1"
                  onClick={() => setMobileOpen(false)}
                >
                  Help
                </Link>
                {customer ? (
                  <>
                    <Link
                      to="/account/profile"
                      className="block py-1 font-medium"
                      onClick={() => setMobileOpen(false)}
                    >
                      My Account
                    </Link>
                    <Link
                      to="/account/addresses"
                      className="block py-1"
                      onClick={() => setMobileOpen(false)}
                    >
                      Saved Addresses
                    </Link>
                    <Link
                      to="/account/bookings"
                      className="block py-1"
                      onClick={() => setMobileOpen(false)}
                    >
                      My Bookings
                    </Link>
                    <button
                      type="button"
                      className="block py-1 text-left text-destructive"
                      onClick={() => {
                        setMobileOpen(false);
                        void logout();
                      }}
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    className="block py-1 font-medium"
                    onClick={() => setMobileOpen(false)}
                  >
                    Login
                  </Link>
                )}
              </div>
            </SheetContent>
          </Sheet>

          <Link to="/" className="text-base font-semibold tracking-tight">
            {PUBLIC_COPY.brandName}
          </Link>
          <Badge variant="secondary">{PUBLIC_COPY.cityBadge}</Badge>
        </div>

        <div ref={containerRef} className="relative order-3 w-full md:order-2 md:max-w-md md:flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              role="combobox"
              aria-label="Search experiences and categories"
              aria-expanded={suggestionsOpen && debouncedQuery.length >= 2}
              aria-controls={listboxId}
              aria-autocomplete="list"
              placeholder="Search birthdays, candlelight dinners..."
              className="pl-8"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSuggestionsOpen(true);
                setActiveIndex(-1);
              }}
              onFocus={() => setSuggestionsOpen(true)}
              onKeyDown={handleKeyDown}
            />
          </div>

          {suggestionsOpen && debouncedQuery.length >= 2 && (
            <ul
              id={listboxId}
              role="listbox"
              className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover p-1 text-sm shadow-md"
            >
              {options.length === 0 ? (
                <li className="px-3 py-2 text-muted-foreground">No matching results</li>
              ) : (
                options.map((opt, idx) => (
                  <li
                    key={`${opt.to}-${idx}`}
                    role="option"
                    aria-selected={idx === activeIndex}
                  >
                    <Link
                      to={opt.to}
                      onClick={() => setSuggestionsOpen(false)}
                      className={`flex items-center justify-between rounded px-3 py-2 ${
                        idx === activeIndex ? 'bg-muted' : 'hover:bg-muted'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-xs text-muted-foreground">{opt.sublabel}</span>
                    </Link>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        <div className="order-2 flex items-center gap-2 md:order-3">
          <Link to="/help">
            <Button variant="ghost" size="sm">
              Help
            </Button>
          </Link>
          {customer ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm">
                    {customer.name ? customer.name.split(' ')[0] : 'Account'}
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => navigate('/account/profile')}>
                  My Account
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/account/addresses')}>
                  Saved Addresses
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/account/bookings')}>
                  My Bookings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void logout()}>Logout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link to="/login">
              <Button variant="outline" size="sm">
                Login
              </Button>
            </Link>
          )}
        </div>
      </div>

      <nav aria-label="Main categories" className="hidden border-t md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-5 px-4 py-2 text-sm">
          {primaryNav.map((cat) => (
            <div key={cat.id} className="flex items-center gap-2">
              <Link to={`/experiences/${cat.slug}`} className="font-medium hover:underline">
                {cat.name}
              </Link>
              {cat.children.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  (
                  {cat.children.slice(0, 3).map((child, i) => (
                    <span key={child.id}>
                      {i > 0 && ', '}
                      <Link to={`/experiences/${child.slug}`} className="hover:underline">
                        {child.name}
                      </Link>
                    </span>
                  ))}
                  )
                </span>
              )}
            </div>
          ))}

          {moreNav.length > 0 && (
            <div className="relative">
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className="font-medium hover:underline"
              >
                More
              </button>
              {moreOpen && (
                <ul className="absolute left-0 top-full z-40 mt-1 w-52 rounded-md border bg-popover p-1 shadow-md">
                  {moreNav.map((cat) => (
                    <li key={cat.id}>
                      <Link
                        to={`/experiences/${cat.slug}`}
                        onClick={() => setMoreOpen(false)}
                        className="block rounded px-3 py-1.5 text-sm hover:bg-muted"
                      >
                        {cat.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
