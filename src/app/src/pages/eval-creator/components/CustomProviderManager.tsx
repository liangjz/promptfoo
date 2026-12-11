import { useCallback, useMemo, useState } from 'react';

import { Badge } from '@app/components/ui/badge';
import { Button } from '@app/components/ui/button';
import { Input } from '@app/components/ui/input';
import { Label } from '@app/components/ui/label';
import { callApi } from '@app/utils/api';
import { CHINA_MODEL_VENDORS, searchChinaModelChannels } from './chinaModelCatalog';
import type { ProviderOptions } from '@promptfoo/types';

import type { ChinaModelChannel } from './chinaModelCatalog';

interface CustomProviderManagerProps {
  providers: ProviderOptions[];
  onChange: (providers: ProviderOptions[]) => void;
}

interface ConnectivityState {
  status: 'idle' | 'testing' | 'success' | 'error';
  message?: string;
}

function providerId(modelName: string): string {
  return `openai:chat:${modelName.trim()}`;
}

function getProviderLabel(provider: ProviderOptions): string {
  if (provider.label) {
    return provider.label;
  }
  if (typeof provider.id === 'string') {
    return provider.id;
  }
  return 'Provider';
}

export default function CustomProviderManager({ providers, onChange }: CustomProviderManagerProps) {
  const [search, setSearch] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<ChinaModelChannel | null>(null);
  const [modelName, setModelName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [label, setLabel] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [connectivity, setConnectivity] = useState<ConnectivityState>({ status: 'idle' });

  const filteredChannels = useMemo(() => searchChinaModelChannels(search), [search]);

  const resetDraft = useCallback(() => {
    setSelectedChannel(null);
    setModelName('');
    setApiKey('');
    setBaseUrl('');
    setLabel('');
    setDiscoveredModels([]);
    setDiscoveryError(null);
    setConnectivity({ status: 'idle' });
  }, []);

  const selectChannel = (channel: ChinaModelChannel) => {
    setSelectedChannel(channel);
    setBaseUrl(channel.baseUrl);
    setModelName(channel.exampleModels[0] ?? '');
    setLabel('');
    setApiKey('');
    setDiscoveredModels([]);
    setDiscoveryError(null);
    setConnectivity({ status: 'idle' });
  };

  const handleDiscoverModels = async () => {
    if (!baseUrl.trim()) {
      setDiscoveryError('Enter a Base URL first.');
      return;
    }
    setDiscovering(true);
    setDiscoveryError(null);
    setDiscoveredModels([]);
    try {
      const response = await callApi('/providers/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: baseUrl.trim(), apiKey: apiKey.trim() || undefined }),
      });
      const data = await response.json();
      if (data.success && Array.isArray(data.models) && data.models.length > 0) {
        setDiscoveredModels(data.models);
        if (!modelName && data.models.length > 0) {
          setModelName(data.models[0]);
        }
      } else {
        setDiscoveryError(data.error || 'No models returned by the endpoint.');
      }
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : String(err));
    } finally {
      setDiscovering(false);
    }
  };

  const handleTestConnection = async () => {
    if (!modelName.trim()) {
      setConnectivity({ status: 'error', message: 'Model name is required to test.' });
      return;
    }
    setConnectivity({ status: 'testing' });
    try {
      const response = await callApi('/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerOptions: {
            id: providerId(modelName),
            config: {
              ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
              ...(baseUrl.trim() ? { apiBaseUrl: baseUrl.trim() } : {}),
            },
          },
          prompt: 'Reply with the single word: OK',
        }),
      });
      const data = await response.json();
      const testResult = data.testResult;
      if (testResult?.success) {
        setConnectivity({
          status: 'success',
          message: testResult.message || 'Connection succeeded.',
        });
      } else {
        // Show the raw server error so users see e.g. "Model ... is not available"
        // immediately instead of discovering it mid-eval.
        setConnectivity({
          status: 'error',
          message: testResult?.error || testResult?.message || 'Connection failed.',
        });
      }
    } catch (err) {
      setConnectivity({
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleAdd = () => {
    if (!modelName.trim()) {
      setConnectivity({ status: 'error', message: 'Model name is required.' });
      return;
    }
    const id = providerId(modelName);
    if (providers.some((p) => p.id === id)) {
      setConnectivity({ status: 'error', message: 'This model is already added.' });
      return;
    }
    const provider: ProviderOptions = {
      id,
      label: label.trim() || selectedChannel?.label || modelName.trim(),
      config: {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(baseUrl.trim() ? { apiBaseUrl: baseUrl.trim() } : {}),
      },
    };
    onChange([...providers, provider]);
    resetDraft();
    setSearch('');
  };

  const handleRemove = (index: number) => {
    onChange(providers.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      {/* Existing custom providers */}
      {providers.length > 0 && (
        <div className="space-y-2">
          {providers.map((provider, index) => (
            <div
              key={`${provider.id}-${index}`}
              className="flex items-center justify-between gap-2 rounded-lg border p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{getProviderLabel(provider)}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">{provider.id}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => handleRemove(index)}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Channel search */}
      <div className="space-y-2">
        <Label htmlFor="custom-provider-search">Add an OpenAI-compatible model</Label>
        <Input
          id="custom-provider-search"
          placeholder="Search channels (DeepSeek, Qwen, Kimi, GLM, ...)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {CHINA_MODEL_VENDORS.map((vendor) => (
            <button
              key={vendor}
              type="button"
              onClick={() => setSearch(vendor === 'Other' ? '' : vendor)}
              className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted"
            >
              {vendor}
            </button>
          ))}
        </div>
      </div>

      {/* Channel list */}
      {!selectedChannel && (
        <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
          {filteredChannels.length === 0 ? (
            <p className="text-sm text-muted-foreground">No matching channels.</p>
          ) : (
            filteredChannels.map((channel) => (
              <button
                key={channel.value}
                type="button"
                onClick={() => selectChannel(channel)}
                className="rounded-lg border p-2.5 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{channel.label}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {channel.vendor}
                  </Badge>
                </div>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {channel.baseUrl}
                </p>
              </button>
            ))
          )}
        </div>
      )}

      {/* Draft form for selected channel */}
      {selectedChannel && (
        <div className="space-y-3 rounded-lg border border-primary/40 bg-muted/20 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">{selectedChannel.label}</p>
            <Button variant="ghost" size="sm" onClick={resetDraft}>
              Change channel
            </Button>
          </div>
          {selectedChannel.note && (
            <p className="text-xs text-muted-foreground">{selectedChannel.note}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="custom-base-url">Base URL</Label>
              <Input
                id="custom-base-url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="custom-api-key">API key</Label>
              <Input
                id="custom-api-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={`or set ${selectedChannel.apiKeyEnvar}`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="custom-model-name">Model name</Label>
            <div className="flex gap-2">
              <Input
                id="custom-model-name"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="e.g. amd/DeepSeek-V4-Flash"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleDiscoverModels}
                disabled={discovering}
                className="shrink-0"
              >
                {discovering ? 'Loading…' : 'Discover models'}
              </Button>
            </div>
            {discoveryError && <p className="text-xs text-destructive">{discoveryError}</p>}
            {discoveredModels.length > 0 && (
              <select
                aria-label="Discovered models"
                className="w-full rounded-md border bg-background p-2 text-sm"
                value={discoveredModels.includes(modelName) ? modelName : ''}
                onChange={(e) => setModelName(e.target.value)}
              >
                <option value="">{discoveredModels.length} models found — choose one</option>
                {discoveredModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="custom-label">Display label (optional)</Label>
            <Input
              id="custom-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="How it appears in results"
            />
          </div>

          {connectivity.status !== 'idle' && (
            <p
              className={
                connectivity.status === 'success'
                  ? 'text-sm text-emerald-600'
                  : connectivity.status === 'error'
                    ? 'break-words text-sm text-destructive'
                    : 'text-sm text-muted-foreground'
              }
            >
              {connectivity.status === 'testing' ? 'Testing connection…' : connectivity.message}
            </p>
          )}

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleTestConnection}>
              Test connection
            </Button>
            <Button type="button" onClick={handleAdd}>
              Add model
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
