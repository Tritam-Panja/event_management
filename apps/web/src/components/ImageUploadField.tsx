import { useRef, useState } from 'react';
import { toast } from 'sonner';
import type { UploadResponse } from '@celebration/shared';
import { apiUpload, buildApiUrl } from '@/api/client';
import { Button } from '@/components/ui/button';

interface ImageUploadFieldProps {
  label: string;
  value: string | null;
  onUploaded: (result: UploadResponse) => void;
  onClear?: () => void;
}

export function ImageUploadField({ label, value, onUploaded, onClear }: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await apiUpload<UploadResponse>('/api/admin/uploads', file);
      onUploaded(uploaded);
      toast.success('Image uploaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{label}</div>
      <div className="flex items-center gap-3">
        {value ? (
          <img
            src={buildApiUrl(value)}
            alt={label}
            className="h-16 w-16 rounded-md border object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-md border bg-muted text-xs text-muted-foreground">
            None
          </div>
        )}
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'Uploading...' : value ? 'Replace Image' : 'Upload Image'}
          </Button>
          {value && onClear && (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              Clear
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
