import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  EXPERIENCE_BADGES,
  formatINR,
  PERMISSIONS,
  type ExperienceBadge,
} from '@celebration/shared';
import { ApiClientError, buildApiUrl } from '@/api/client';
import { ImageUploadField } from '@/components/ImageUploadField';
import { RupeeInput } from '@/components/RupeeInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/features/auth/usePermission';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { catalogueApi } from './api';

export function ExperienceEditorPage() {
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const canEditPrice = usePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE);

  const [conflictBanner, setConflictBanner] = useState(false);

  // Details state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [basePricePaise, setBasePricePaise] = useState<number | null>(0);
  const [compareAtPricePaise, setCompareAtPricePaise] = useState<number | null>(null);
  const [badge, setBadge] = useState<ExperienceBadge>('NONE');
  const [locationLabel, setLocationLabel] = useState('At your location');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [minLeadHours, setMinLeadHours] = useState<string>('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [detailsDirty, setDetailsDirty] = useState(false);

  // FAQ quick-add state
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');

  // Package quick-add state
  const [pkgName, setPkgName] = useState('');
  const [pkgPricePaise, setPkgPricePaise] = useState<number | null>(199900);
  const [pkgInclusions, setPkgInclusions] = useState('');

  // Add-ons state
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  useUnsavedChangesWarning(detailsDirty);

  const { data: exp, isLoading } = useQuery({
    queryKey: ['admin', 'experience', id],
    queryFn: () => catalogueApi.getExperience(id),
    enabled: Boolean(id),
  });

  const { data: catData } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => catalogueApi.listCategories(1, 100),
  });

  const { data: addonsData } = useQuery({
    queryKey: ['admin', 'addons'],
    queryFn: () => catalogueApi.listAddons(1, 100),
  });

  useEffect(() => {
    if (!exp) return;
    setTitle(exp.title);
    setSlug(exp.slug);
    setShortDescription(exp.shortDescription);
    setDescription(exp.description);
    setBasePricePaise(exp.basePricePaise);
    setCompareAtPricePaise(exp.compareAtPricePaise);
    setBadge(exp.badge);
    setLocationLabel(exp.locationLabel);
    setDurationMinutes(exp.durationMinutes);
    setMinLeadHours(exp.minLeadHours !== null ? String(exp.minLeadHours) : '');
    setIsFeatured(exp.isFeatured);
    setCategoryIds(exp.categories.map((c) => c.categoryId));
    setSelectedAddonIds(exp.addons.map((a) => a.addonId));
    setDetailsDirty(false);
    setConflictBanner(false);
  }, [exp]);

  const invalidateExp = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'experience', id] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'experiences'] });
  };

  const updateDetailsMutation = useMutation({
    mutationFn: () => {
      if (!exp) throw new Error('Experience not loaded');
      return catalogueApi.updateExperience(exp.id, {
        updatedAt: exp.updatedAt,
        title: title.trim(),
        ...(slug.trim() !== exp.slug ? { slug: slug.trim() } : {}),
        shortDescription: shortDescription.trim(),
        description: description.trim(),
        ...(canEditPrice && basePricePaise !== null ? { basePricePaise } : {}),
        ...(canEditPrice ? { compareAtPricePaise } : {}),
        badge,
        locationLabel: locationLabel.trim(),
        durationMinutes: Number(durationMinutes) || 60,
        minLeadHours: minLeadHours.trim() === '' ? null : Number(minLeadHours),
        isFeatured,
        categoryIds,
      });
    },
    onSuccess: () => {
      toast.success('Experience details saved');
      setDetailsDirty(false);
      invalidateExp();
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictBanner(true);
      }
      toast.error(err instanceof Error ? err.message : 'Failed to save experience');
    },
  });

  const addImageMutation = useMutation({
    mutationFn: (payload: { url: string; thumbUrl: string }) =>
      catalogueApi.addImage(id, { url: payload.url, thumbUrl: payload.thumbUrl }),
    onSuccess: () => {
      toast.success('Image added to experience');
      invalidateExp();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add image'),
  });

  const reorderImagesMutation = useMutation({
    mutationFn: (orderedIds: string[]) => catalogueApi.reorderImages(id, orderedIds),
    onSuccess: () => {
      toast.success('Images reordered');
      invalidateExp();
    },
  });

  const deleteImageMutation = useMutation({
    mutationFn: (imageId: string) => catalogueApi.deleteImage(id, imageId),
    onSuccess: () => {
      toast.success('Image deleted');
      invalidateExp();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to delete image'),
  });

  const createFaqMutation = useMutation({
    mutationFn: () =>
      catalogueApi.createFaq(id, {
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
      }),
    onSuccess: () => {
      toast.success('FAQ added');
      setFaqQuestion('');
      setFaqAnswer('');
      invalidateExp();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add FAQ'),
  });

  const reorderFaqsMutation = useMutation({
    mutationFn: (orderedIds: string[]) => catalogueApi.reorderFaqs(id, orderedIds),
    onSuccess: () => {
      toast.success('FAQs reordered');
      invalidateExp();
    },
  });

  const deleteFaqMutation = useMutation({
    mutationFn: (faqId: string) => catalogueApi.deleteFaq(id, faqId),
    onSuccess: () => {
      toast.success('FAQ deleted');
      invalidateExp();
    },
  });

  const createPackageMutation = useMutation({
    mutationFn: () =>
      catalogueApi.createPackage(id, {
        name: pkgName.trim(),
        pricePaise: pkgPricePaise ?? 0,
        inclusions: pkgInclusions
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success('Package created');
      setPkgName('');
      setPkgInclusions('');
      invalidateExp();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create package'),
  });

  const togglePackageMutation = useMutation({
    mutationFn: (pkg: { id: string; isActive: boolean }) =>
      catalogueApi.updatePackage(id, pkg.id, { isActive: !pkg.isActive }),
    onSuccess: () => {
      toast.success('Package visibility updated');
      invalidateExp();
    },
  });

  const reorderPackagesMutation = useMutation({
    mutationFn: (orderedIds: string[]) => catalogueApi.reorderPackages(id, orderedIds),
    onSuccess: () => {
      toast.success('Packages reordered');
      invalidateExp();
    },
  });

  const syncAddonsMutation = useMutation({
    mutationFn: () => catalogueApi.syncExperienceAddons(id, selectedAddonIds),
    onSuccess: () => {
      toast.success('Experience add-ons updated');
      invalidateExp();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update add-ons'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!exp) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Experience not found</CardTitle>
        </CardHeader>
        <CardContent>
          <Link to="/admin/catalogue">
            <Button variant="outline">Back to Experiences</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const moveItem = <T extends { id: string }>(
    list: T[],
    index: number,
    dir: -1 | 1,
    cb: (ids: string[]) => void,
  ) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const copy = [...list];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    cb(copy.map((x) => x.id));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin/catalogue">
            <Button variant="outline" size="icon" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-semibold">{exp.title}</h1>
            <p className="text-xs text-muted-foreground">
              Base price: {formatINR(exp.basePricePaise)} · Slug: {exp.slug}
            </p>
          </div>
        </div>
        <Badge variant={exp.isActive ? 'default' : 'secondary'}>
          {exp.isActive ? 'Active' : 'Hidden'}
        </Badge>
      </div>

      {conflictBanner && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <span>This was changed by someone else, reload to get the latest version.</span>
          <Button size="sm" variant="outline" onClick={() => invalidateExp()}>
            Reload
          </Button>
        </div>
      )}

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="images">Images ({exp.images.length})</TabsTrigger>
          <TabsTrigger value="faqs">FAQs ({exp.faqs.length})</TabsTrigger>
          <TabsTrigger value="packages">Packages ({exp.packages.length})</TabsTrigger>
          <TabsTrigger value="addons">Add-ons ({exp.addons.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <Card>
            <CardHeader>
              <CardTitle>Experience Details</CardTitle>
              <CardDescription>
                Plain text descriptions only. Slug updates only when explicitly edited.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  updateDetailsMutation.mutate();
                }}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="ed-title">Title</Label>
                    <Input
                      id="ed-title"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setDetailsDirty(true);
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ed-slug">Slug</Label>
                    <Input
                      id="ed-slug"
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value);
                        setDetailsDirty(true);
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ed-short">Short Description</Label>
                  <Textarea
                    id="ed-short"
                    value={shortDescription}
                    onChange={(e) => {
                      setShortDescription(e.target.value);
                      setDetailsDirty(true);
                    }}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ed-desc">Description</Label>
                  <Textarea
                    id="ed-desc"
                    rows={5}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setDetailsDirty(true);
                    }}
                    required
                  />
                </div>

                {canEditPrice && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="ed-base-price">Base Price (INR)</Label>
                      <RupeeInput
                        id="ed-base-price"
                        valuePaise={basePricePaise}
                        onChangePaise={(val) => {
                          setBasePricePaise(val);
                          setDetailsDirty(true);
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ed-compare-price">Compare-at Price (INR, optional)</Label>
                      <RupeeInput
                        id="ed-compare-price"
                        allowEmpty
                        valuePaise={compareAtPricePaise}
                        onChangePaise={(val) => {
                          setCompareAtPricePaise(val);
                          setDetailsDirty(true);
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label htmlFor="ed-badge">Badge</Label>
                    <select
                      id="ed-badge"
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                      value={badge}
                      onChange={(e) => {
                        setBadge(e.target.value as ExperienceBadge);
                        setDetailsDirty(true);
                      }}
                    >
                      {EXPERIENCE_BADGES.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ed-loc">Location Label</Label>
                    <Input
                      id="ed-loc"
                      value={locationLabel}
                      onChange={(e) => {
                        setLocationLabel(e.target.value);
                        setDetailsDirty(true);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ed-dur">Duration (mins)</Label>
                    <Input
                      id="ed-dur"
                      type="number"
                      min={15}
                      value={durationMinutes}
                      onChange={(e) => {
                        setDurationMinutes(Number(e.target.value));
                        setDetailsDirty(true);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ed-lead">Min Lead Hours</Label>
                    <Input
                      id="ed-lead"
                      type="number"
                      min={0}
                      value={minLeadHours}
                      onChange={(e) => {
                        setMinLeadHours(e.target.value);
                        setDetailsDirty(true);
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Categories</Label>
                  <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-3">
                    {(catData?.items ?? []).map((cat) => (
                      <label key={cat.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={categoryIds.includes(cat.id)}
                          onChange={(e) => {
                            setCategoryIds((prev) =>
                              e.target.checked
                                ? [...prev, cat.id]
                                : prev.filter((cId) => cId !== cat.id),
                            );
                            setDetailsDirty(true);
                          }}
                        />
                        {cat.name}
                      </label>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => {
                      setIsFeatured(e.target.checked);
                      setDetailsDirty(true);
                    }}
                  />
                  Featured on home page
                </label>

                <Button type="submit" disabled={updateDetailsMutation.isPending}>
                  {updateDetailsMutation.isPending ? 'Saving...' : 'Save Details'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="images">
          <Card>
            <CardHeader>
              <CardTitle>Images</CardTitle>
              <CardDescription>
                Upload JPEG, PNG, or WebP (max 10 MB). Automatically converted to WebP main + thumb.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ImageUploadField
                label="Upload New Image"
                value={null}
                onUploaded={(res) => addImageMutation.mutate(res)}
              />

              <div className="space-y-2">
                {exp.images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="flex items-center justify-between rounded-md border p-2"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={buildApiUrl(img.thumbUrl || img.url)}
                        alt={img.altText || 'Experience'}
                        className="h-14 w-20 rounded object-cover"
                      />
                      <span className="text-xs text-muted-foreground">{img.url}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() =>
                          moveItem(exp.images, idx, -1, (ids) => reorderImagesMutation.mutate(ids))
                        }
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === exp.images.length - 1}
                        onClick={() =>
                          moveItem(exp.images, idx, 1, (ids) => reorderImagesMutation.mutate(ids))
                        }
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteImageMutation.mutate(img.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="faqs">
          <Card>
            <CardHeader>
              <CardTitle>FAQs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                className="space-y-3 rounded-md border p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  createFaqMutation.mutate();
                }}
              >
                <Input
                  placeholder="Question"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  required
                />
                <Textarea
                  placeholder="Answer"
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" disabled={createFaqMutation.isPending}>
                  Add FAQ
                </Button>
              </form>

              <div className="space-y-2">
                {exp.faqs.map((faq, idx) => (
                  <div key={faq.id} className="flex items-start justify-between rounded-md border p-3">
                    <div>
                      <div className="font-medium text-sm">{faq.question}</div>
                      <div className="text-sm text-muted-foreground whitespace-pre-line">
                        {faq.answer}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() =>
                          moveItem(exp.faqs, idx, -1, (ids) => reorderFaqsMutation.mutate(ids))
                        }
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === exp.faqs.length - 1}
                        onClick={() =>
                          moveItem(exp.faqs, idx, 1, (ids) => reorderFaqsMutation.mutate(ids))
                        }
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteFaqMutation.mutate(faq.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="packages">
          <Card>
            <CardHeader>
              <CardTitle>Packages</CardTitle>
              <CardDescription>
                Packages tied to bookings are hidden with isActive, never deleted.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {canEditPrice && (
                <form
                  className="space-y-3 rounded-md border p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    createPackageMutation.mutate();
                  }}
                >
                  <div className="grid gap-3 md:grid-cols-2">
                    <Input
                      placeholder="Package name (e.g. Deluxe)"
                      value={pkgName}
                      onChange={(e) => setPkgName(e.target.value)}
                      required
                    />
                    <RupeeInput valuePaise={pkgPricePaise} onChangePaise={setPkgPricePaise} />
                  </div>
                  <Textarea
                    placeholder="Inclusions (one per line)"
                    value={pkgInclusions}
                    onChange={(e) => setPkgInclusions(e.target.value)}
                    required
                  />
                  <Button type="submit" size="sm" disabled={createPackageMutation.isPending}>
                    Add Package
                  </Button>
                </form>
              )}

              <div className="space-y-2">
                {exp.packages.map((pkg, idx) => (
                  <div
                    key={pkg.id}
                    className="flex items-start justify-between rounded-md border p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{pkg.name}</span>
                        <span className="text-sm font-semibold">{formatINR(pkg.pricePaise)}</span>
                        <Badge variant={pkg.isActive ? 'default' : 'secondary'}>
                          {pkg.isActive ? 'Active' : 'Hidden'}
                        </Badge>
                      </div>
                      <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
                        {pkg.inclusions.map((inc, i) => (
                          <li key={i}>{inc}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() =>
                          moveItem(exp.packages, idx, -1, (ids) =>
                            reorderPackagesMutation.mutate(ids),
                          )
                        }
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={idx === exp.packages.length - 1}
                        onClick={() =>
                          moveItem(exp.packages, idx, 1, (ids) =>
                            reorderPackagesMutation.mutate(ids),
                          )
                        }
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => togglePackageMutation.mutate(pkg)}
                      >
                        {pkg.isActive ? 'Hide' : 'Show'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="addons">
          <Card>
            <CardHeader>
              <CardTitle>Linked Add-ons</CardTitle>
              <CardDescription>Select which add-ons customers can pick for this experience.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 md:grid-cols-2">
                {(addonsData?.items ?? []).map((addon) => (
                  <label
                    key={addon.id}
                    className="flex items-center justify-between rounded-md border p-3 text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedAddonIds.includes(addon.id)}
                        onChange={(e) => {
                          setSelectedAddonIds((prev) =>
                            e.target.checked
                              ? [...prev, addon.id]
                              : prev.filter((aId) => aId !== addon.id),
                          );
                        }}
                      />
                      <span>{addon.name}</span>
                    </span>
                    <span className="font-medium">{formatINR(addon.pricePaise)}</span>
                  </label>
                ))}
              </div>
              <Button
                onClick={() => syncAddonsMutation.mutate()}
                disabled={syncAddonsMutation.isPending}
              >
                {syncAddonsMutation.isPending ? 'Saving...' : 'Save Add-on Links'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
