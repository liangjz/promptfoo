import { describe, expect, it } from 'vitest';
import {
  CHINA_MODEL_CHANNELS,
  CHINA_MODEL_VENDORS,
  searchChinaModelChannels,
} from './chinaModelCatalog';

describe('chinaModelCatalog', () => {
  it('exposes DeepSeek, Qwen, Kimi and GLM channel families', () => {
    const vendors = new Set(CHINA_MODEL_CHANNELS.map((c) => c.vendor));
    expect(vendors.has('DeepSeek')).toBe(true);
    expect(vendors.has('Qwen')).toBe(true);
    expect(vendors.has('Kimi')).toBe(true);
    expect(vendors.has('GLM')).toBe(true);
    expect(CHINA_MODEL_VENDORS).toEqual(
      expect.arrayContaining(['DeepSeek', 'Qwen', 'Kimi', 'GLM']),
    );
  });

  it('presets the AMD Radeon DeepSeek channel with the correct base URL and auth envar', () => {
    const amd = CHINA_MODEL_CHANNELS.find((c) => c.value === 'deepseek-amd');
    expect(amd).toBeDefined();
    expect(amd?.baseUrl).toBe('https://developer.amd.com.cn/radeon/api/v1');
    expect(amd?.apiKeyEnvar).toBe('AMD_API_KEY');
    expect(amd?.exampleModels).toContain('amd/DeepSeek-V4-Flash');
  });

  it('presets the Volcano Ark channels on the /api/v3 base path', () => {
    const volcano = CHINA_MODEL_CHANNELS.filter((c) =>
      c.baseUrl.startsWith('https://ark.cn-beijing.volces.com/api/v3'),
    );
    expect(volcano.length).toBeGreaterThanOrEqual(2);
    for (const channel of volcano) {
      expect(channel.apiKeyEnvar).toBe('ARK_API_KEY');
    }
  });

  it('returns all channels for an empty query', () => {
    expect(searchChinaModelChannels('')).toHaveLength(CHINA_MODEL_CHANNELS.length);
    expect(searchChinaModelChannels('   ')).toHaveLength(CHINA_MODEL_CHANNELS.length);
  });

  it('matches by vendor, label, base URL and model id case-insensitively', () => {
    expect(searchChinaModelChannels('deepseek').some((c) => c.vendor === 'DeepSeek')).toBe(true);
    expect(searchChinaModelChannels('KIMI').some((c) => c.vendor === 'Kimi')).toBe(true);
    expect(searchChinaModelChannels('dashscope').some((c) => c.baseUrl.includes('dashscope'))).toBe(
      true,
    );
    expect(
      searchChinaModelChannels('glm-4.6').some((c) => c.exampleModels.includes('glm-4.6')),
    ).toBe(true);
  });

  it('returns an empty list for a query that matches nothing', () => {
    expect(searchChinaModelChannels('this-channel-does-not-exist')).toHaveLength(0);
  });
});
