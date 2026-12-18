import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { ImageUploadField } from '@/components/ImageUploadField';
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
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { catalogueApi, type CategoryItem } from './api';

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  const [showOnHome, setShowOnHome] = useState(false);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesWarning(dialogOpen && dirty);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => catalogueApi.listCategories(1, 100),
  });

  const categories = data?.items ?? [];
  const topLevelCategories = categories.filter((c) => c.parentId === null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setParentId('');
    setDescription('');
    setImageUrl(null);
    setIconUrl(null);
    setShowOnHome(false);
    setDirty(false);
    setDialogOpen(true);
  };

  const openEdit = (cat: CategoryItem) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setParentId(cat.parentId ?? '');
    setDescription(cat.description ?? '');
    setImageUrl(cat.imageUrl);
    setIconUrl(cat.iconUrl);
    setShowOnHome(cat.showOnHome);
    setDirty(false);
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        parentId: parentId || null,
        description: description.trim() || null,
        imageUrl,
        iconUrl,
        showOnHome,
      };
      if (editing) {
        return catalogueApi.updateCategory(editing.id, payload);
      }
      return catalogueApi.createCategory(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Category updated' : 'Category created');
      setDirty(false);
      setDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save category');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (cat: CategoryItem) =>
      catalogueApi.updateCategory(cat.id, { isActive: !cat.isActive }),
    onSuccess: () => {
      toast.success('Category visibility updated');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update visibility');
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) => catalogueApi.reorderCategories(orderedIds),
    onSuccess: () => {
      toast.success('Categories reordered');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Reorder failed');
    },
  });

  const moveRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    const copy = [...categories];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    reorderMutation.mutate(copy.map((c) => c.id));
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Categories</CardTitle>
          <CardDescription>
            Manage top-level categories and child filter chips (maximum 2 levels).
          </CardDescription>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          New Category
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">No categories found.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((cat, idx) => (
                <TableRow key={cat.id}>
                  <TableCell className="font-medium">
                    {cat.parentId ? `↳ ${cat.name}` : cat.name}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{cat.slug}</TableCell>
                  <TableCell>{cat.parentId ? 'Child Chip' : 'Top Level'}</TableCell>
                  <TableCell>
                    <Badge variant={cat.isActive ? 'default' : 'secondary'}>
                      {cat.isActive ? 'Active' : 'Hidden'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0 || reorderMutation.isPending}
                      onClick={() => moveRow(idx, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={idx === categories.length - 1 || reorderMutation.isPending}
                      onClick={() => moveRow(idx, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEdit(cat)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActiveMutation.mutate(cat)}
                    >
                      {cat.isActive ? 'Hide' : 'Show'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Category' : 'New Category'}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="cat-name">Name</Label>
              <Input
                id="cat-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cat-slug">Slug (optional on create; explicit edit only)</Label>
              <Input
                id="cat-slug"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setDirty(true);
                }}
                placeholder="birthday-decorations"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cat-parent">Parent Category (optional)</Label>
              <select
                id="cat-parent"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                value={parentId}
                onChange={(e) => {
                  setParentId(e.target.value);
                  setDirty(true);
                }}
              >
                <option value="">None (Top-level)</option>
                {topLevelCategories
                  .filter((c) => c.id !== editing?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cat-desc">Description (plain text)</Label>
              <Textarea
                id="cat-desc"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
              />
            </div>

            <ImageUploadField
              label="Category Image"
              value={imageUrl}
              onUploaded={(res) => {
                setImageUrl(res.url);
                setDirty(true);
              }}
              onClear={() => {
                setImageUrl(null);
                setDirty(true);
              }}
            />

            <ImageUploadField
              label="Category Icon"
              value={iconUrl}
              onUploaded={(res) => {
                setIconUrl(res.thumbUrl);
                setDirty(true);
              }}
              onClear={() => {
                setIconUrl(null);
                setDirty(true);
              }}
            />

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={showOnHome}
                onChange={(e) => {
                  setShowOnHome(e.target.checked);
                  setDirty(true);
                }}
              />
              Show on home page
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
