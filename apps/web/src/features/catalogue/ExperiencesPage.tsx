import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { EXPERIENCE_BADGES, formatINR, PERMISSIONS } from '@celebration/shared';
import { RupeeInput } from '@/components/RupeeInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/features/auth/usePermission';
import { catalogueApi, type ExperienceListItem } from './api';

export function ExperiencesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canEditPrice = usePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [badge, setBadge] = useState('');
  const [isActive, setIsActive] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [basePricePaise, setBasePricePaise] = useState<number | null>(199900);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);

  const { data: catData } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => catalogueApi.listCategories(1, 100),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'experiences', page, search, categoryId, badge, isActive],
    queryFn: () =>
      catalogueApi.listExperiences({
        page,
        limit: 20,
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        badge: badge || undefined,
        isActive: isActive || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      catalogueApi.createExperience({
        title: title.trim(),
        shortDescription: shortDescription.trim(),
        description: description.trim(),
        basePricePaise: basePricePaise ?? 0,
        badge: 'NONE',
        locationLabel: 'At your location',
        durationMinutes: Number(durationMinutes) || 60,
        customisationFields: [],
        isFeatured: false,
        isActive: true,
        categoryIds: selectedCategoryIds,
      }),
    onSuccess: (created) => {
      toast.success('Experience created');
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'experiences'] });
      navigate(`/admin/catalogue/${created.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create experience');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (exp: ExperienceListItem) =>
      catalogueApi.updateExperience(exp.id, {
        updatedAt: exp.updatedAt,
        isActive: !exp.isActive,
      }),
    onSuccess: () => {
      toast.success('Experience visibility updated');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'experiences'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    },
  });

  const experiences = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const categories = catData?.items ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Experiences</CardTitle>
          <CardDescription>Search, filter, and edit Mumbai celebration experiences.</CardDescription>
        </div>
        {canEditPrice && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Experience
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Input
            placeholder="Search title or slug..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            value={badge}
            onChange={(e) => {
              setBadge(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Badges</option>
            {EXPERIENCE_BADGES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <select
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            value={isActive}
            onChange={(e) => {
              setIsActive(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Hidden</option>
          </select>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : experiences.length === 0 ? (
          <p className="text-sm text-muted-foreground">No experiences match the current filters.</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Base Price</TableHead>
                  <TableHead>Badge</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {experiences.map((exp) => (
                  <TableRow key={exp.id}>
                    <TableCell>
                      <div className="font-medium">{exp.title}</div>
                      <div className="text-xs text-muted-foreground">{exp.slug}</div>
                    </TableCell>
                    <TableCell>{formatINR(exp.basePricePaise)}</TableCell>
                    <TableCell>
                      {exp.badge !== 'NONE' && <Badge variant="outline">{exp.badge}</Badge>}
                    </TableCell>
                    <TableCell>
                      <Badge variant={exp.isActive ? 'default' : 'secondary'}>
                        {exp.isActive ? 'Active' : 'Hidden'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Link to={`/admin/catalogue/${exp.id}`}>
                        <Button variant="outline" size="sm">
                          Edit
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleActiveMutation.mutate(exp)}
                      >
                        {exp.isActive ? 'Hide' : 'Show'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing page {page} of {totalPages} ({total} total)
              </span>
              <div className="space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Experience</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="exp-title">Title</Label>
              <Input
                id="exp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="exp-short">Short Description</Label>
              <Textarea
                id="exp-short"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="exp-desc">Description (plain text)</Label>
              <Textarea
                id="exp-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="exp-price">Base Price (INR)</Label>
                <RupeeInput
                  id="exp-price"
                  valuePaise={basePricePaise}
                  onChangePaise={setBasePricePaise}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="exp-duration">Duration (mins)</Label>
                <Input
                  id="exp-duration"
                  type="number"
                  min={15}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Categories</Label>
              <div className="max-h-36 overflow-y-auto rounded-md border p-2 space-y-1">
                {categories.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedCategoryIds.includes(cat.id)}
                      onChange={(e) => {
                        setSelectedCategoryIds((prev) =>
                          e.target.checked ? [...prev, cat.id] : prev.filter((id) => id !== cat.id),
                        );
                      }}
                    />
                    {cat.name}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
