import { useQuery } from '@tanstack/react-query';
import {
  formatINR,
  healthResponseSchema,
  pincodeCheckSchema,
  type HealthResponse,
} from '@celebration/shared';
import { apiFetch, getApiBaseMode } from '@/api/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

async function fetchHealth(): Promise<HealthResponse> {
  const data = await apiFetch<HealthResponse>('/api/health');
  return healthResponseSchema.parse(data);
}

export function HealthPage() {
  const apiMode = getApiBaseMode();
  const samplePrice = formatINR(149900);
  const samplePincodeValid = pincodeCheckSchema.safeParse({ pincode: '400050' }).success;

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: false,
  });

  return (
    <main className="min-h-screen bg-background p-6 md:p-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Celebration Booking — Mumbai</h1>
          <p className="text-sm text-muted-foreground">
            Monorepo foundation health check (`apps/web` → `apps/api` → PostgreSQL &{' '}
            `@celebration/shared`)
          </p>
        </header>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>API & Database Health</CardTitle>
              <CardDescription>
                Client mode: <code>{apiMode.mode}</code> ({apiMode.baseUrl})
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              {isFetching ? 'Checking...' : 'Refresh'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-5 w-64" />
              </div>
            ) : isError ? (
              <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                Failed to reach API: {error instanceof Error ? error.message : 'Unknown error'}
              </div>
            ) : data ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">Status:</span>
                  <Badge variant={data.status === 'ok' ? 'default' : 'destructive'}>
                    {data.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">Database:</span>
                  <Badge variant={data.database === 'connected' ? 'secondary' : 'destructive'}>
                    {data.database}
                  </Badge>
                </div>
                <div>
                  <span className="font-medium">Timestamp (UTC):</span>{' '}
                  <code>{data.timestamp}</code>
                </div>
                {data.devInfo && (
                  <div className="rounded-md bg-muted p-3 text-xs space-y-1">
                    <div className="font-medium">Dev Diagnostics</div>
                    <div>API CORS mode: {data.devInfo.corsMode}</div>
                    <div>
                      Cookie policy: SameSite={data.devInfo.cookieSameSite}, Secure=
                      {String(data.devInfo.cookieSecure)}
                    </div>
                    <div>Trust proxy: {String(data.devInfo.trustProxy)}</div>
                    <div>Request carried probe cookie: {String(data.devInfo.requestHasCookie)}</div>
                  </div>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Shared Package Verification</CardTitle>
            <CardDescription>Imported directly from `@celebration/shared`</CardDescription>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            <div>
              <code>formatINR(149900)</code> → <strong>{samplePrice}</strong>
            </div>
            <div>
              <code>pincodeCheckSchema(&quot;400050&quot;)</code> →{' '}
              <strong>{samplePincodeValid ? 'valid' : 'invalid'}</strong>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
