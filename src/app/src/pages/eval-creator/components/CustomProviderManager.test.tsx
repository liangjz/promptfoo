import { callApi } from '@app/utils/api';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomProviderManager from './CustomProviderManager';
import type { ProviderOptions } from '@promptfoo/types';

vi.mock('@app/utils/api', () => ({
  callApi: vi.fn(),
}));

const mockCallApi = vi.mocked(callApi);

function renderManager(providers: ProviderOptions[] = []) {
  const onChange = vi.fn();
  const utils = render(<CustomProviderManager providers={providers} onChange={onChange} />);
  return { onChange, ...utils };
}

describe('CustomProviderManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prefills base URL and a default model when a channel is selected', async () => {
    renderManager();

    await userEvent.click(screen.getByRole('button', { name: /DeepSeek \(AMD Radeon\)/i }));

    expect(screen.getByLabelText(/base url/i)).toHaveValue(
      'https://developer.amd.com.cn/radeon/api/v1',
    );
    expect(screen.getByLabelText(/model name/i)).toHaveValue('amd/DeepSeek-V4-Flash');
  });

  it('discovers live model ids from the channel /models endpoint', async () => {
    mockCallApi.mockResolvedValueOnce({
      json: async () => ({
        success: true,
        models: ['amd/DeepSeek-V4-Flash', 'amd/DeepSeek-V4-Pro'],
      }),
    } as Response);

    renderManager();
    await userEvent.click(screen.getByRole('button', { name: /DeepSeek \(official\)/i }));
    await userEvent.click(screen.getByRole('button', { name: /discover models/i }));

    await waitFor(() => {
      expect(mockCallApi).toHaveBeenCalledWith(
        '/providers/models',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    const select = await screen.findByLabelText(/discovered models/i);
    expect(select).toHaveTextContent('2 models found');
    expect(screen.getByRole('option', { name: 'amd/DeepSeek-V4-Pro' })).toBeInTheDocument();
  });

  it('shows the raw server error when a connection test fails', async () => {
    mockCallApi.mockResolvedValueOnce({
      json: async () => ({
        testResult: {
          success: false,
          error: 'Model amd/DeepSeek-V4-Flash is not available',
        },
      }),
    } as Response);

    renderManager();
    await userEvent.click(screen.getByRole('button', { name: /DeepSeek \(AMD Radeon\)/i }));
    await userEvent.click(screen.getByRole('button', { name: /test connection/i }));

    expect(await screen.findByText(/is not available/i)).toBeInTheDocument();
  });

  it('adds an OpenAI-compatible provider built from the selected channel', async () => {
    const { onChange } = renderManager();
    await userEvent.click(screen.getByRole('button', { name: /DeepSeek \(AMD Radeon\)/i }));
    await userEvent.type(screen.getByLabelText(/api key/i), 'amd-secret');
    await userEvent.click(screen.getByRole('button', { name: /add model/i }));

    expect(onChange).toHaveBeenCalledTimes(1);
    const added = onChange.mock.calls[0][0] as ProviderOptions[];
    expect(added).toHaveLength(1);
    expect(added[0].id).toBe('openai:chat:amd/DeepSeek-V4-Flash');
    expect(added[0].config).toEqual(
      expect.objectContaining({
        apiKey: 'amd-secret',
        apiBaseUrl: 'https://developer.amd.com.cn/radeon/api/v1',
      }),
    );
  });

  it('rejects adding a model that is already present', async () => {
    const { onChange } = renderManager([
      {
        id: 'openai:chat:amd/DeepSeek-V4-Flash',
        label: 'DeepSeek (AMD Radeon)',
      } as ProviderOptions,
    ]);

    await userEvent.click(screen.getByRole('button', { name: /DeepSeek \(AMD Radeon\)/i }));
    await userEvent.click(screen.getByRole('button', { name: /add model/i }));

    expect(onChange).not.toHaveBeenCalled();
    expect(await screen.findByText(/already added/i)).toBeInTheDocument();
  });
});
