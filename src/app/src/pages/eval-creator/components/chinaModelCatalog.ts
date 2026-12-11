/**
 * Preset catalog of Chinese (and other aggregator) model channels for the eval
 * creator's Provider Settings UI. Each entry carries everything needed to build an
 * OpenAI-compatible provider except the user's API key, so the flow becomes
 * "pick channel -> paste key" instead of hand-assembling id + config.
 *
 * Base URLs are OpenAI-compatible `/v1` endpoints. Model ids are sensible defaults
 * (the UI still lets users auto-discover the live list via each channel's /models
 * endpoint, so stale defaults are recoverable).
 */

export interface ChinaModelChannel {
  /** Stable id for React keys and selection. */
  value: string;
  /** Channel display name, e.g. "DeepSeek (official)". */
  label: string;
  /** Vendor family, used for the searchable category grouping. */
  vendor: 'DeepSeek' | 'Qwen' | 'Kimi' | 'GLM' | 'Other';
  /** OpenAI-compatible base URL (includes /v1). */
  baseUrl: string;
  /** Env var name the channel conventionally reads its key from. */
  apiKeyEnvar: string;
  /** Suggested model ids; the UI can still discover the live list. */
  exampleModels: string[];
  /** Optional short note shown in the UI. */
  note?: string;
}

export const CHINA_MODEL_CHANNELS: ChinaModelChannel[] = [
  // ----- DeepSeek -----
  {
    value: 'deepseek-official',
    label: 'DeepSeek (official)',
    vendor: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKeyEnvar: 'DEEPSEEK_API_KEY',
    exampleModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    value: 'deepseek-amd',
    label: 'DeepSeek (AMD Radeon)',
    vendor: 'DeepSeek',
    baseUrl: 'https://developer.amd.com.cn/radeon/api/v1',
    apiKeyEnvar: 'AMD_API_KEY',
    exampleModels: ['amd/DeepSeek-V4-Flash'],
    note: 'Use the /models discovery button to list available AMD-served ids.',
  },
  {
    value: 'deepseek-volcano',
    label: 'DeepSeek (Volcano Ark / 火山方舟)',
    vendor: 'DeepSeek',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKeyEnvar: 'ARK_API_KEY',
    exampleModels: ['deepseek-v3-1-250821'],
    note: 'Volcano Ark uses /api/v3 (not /v1). Enter your endpoint id or model id.',
  },

  // ----- Qwen -----
  {
    value: 'qwen-dashscope',
    label: 'Qwen (Alibaba DashScope)',
    vendor: 'Qwen',
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    apiKeyEnvar: 'DASHSCOPE_API_KEY',
    exampleModels: ['qwen-max', 'qwen-plus', 'qwen2.5-72b-instruct'],
    note: 'For mainland China, use https://dashscope.aliyuncs.com/compatible-mode/v1.',
  },
  {
    value: 'qwen-openrouter',
    label: 'Qwen (OpenRouter)',
    vendor: 'Qwen',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKeyEnvar: 'OPENROUTER_API_KEY',
    exampleModels: ['qwen/qwen-2.5-72b-instruct'],
  },

  // ----- Kimi -----
  {
    value: 'kimi-moonshot',
    label: 'Kimi (Moonshot official)',
    vendor: 'Kimi',
    baseUrl: 'https://api.moonshot.ai/v1',
    apiKeyEnvar: 'MOONSHOT_API_KEY',
    exampleModels: ['kimi-latest', 'moonshot-v1-128k'],
    note: 'For the .cn endpoint, use https://api.moonshot.cn/v1.',
  },

  // ----- GLM -----
  {
    value: 'glm-zhipu',
    label: 'GLM (Zhipu / 智谱)',
    vendor: 'GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    apiKeyEnvar: 'ZHIPUAI_API_KEY',
    exampleModels: ['glm-4.6', 'glm-4.5'],
  },
  {
    value: 'glm-volcano',
    label: 'GLM (Volcano Ark / 火山方舟)',
    vendor: 'GLM',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKeyEnvar: 'ARK_API_KEY',
    exampleModels: ['glm-4.6'],
  },

  // ----- Other OpenAI-compatible aggregators commonly used from China -----
  {
    value: 'siliconflow',
    label: 'SiliconFlow (硅基流动)',
    vendor: 'Other',
    baseUrl: 'https://api.siliconflow.cn/v1',
    apiKeyEnvar: 'SILICONFLOW_API_KEY',
    exampleModels: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct'],
  },
];

export const CHINA_MODEL_VENDORS = ['DeepSeek', 'Qwen', 'Kimi', 'GLM', 'Other'] as const;

/** Case-insensitive search across label, vendor, base URL, and example models. */
export function searchChinaModelChannels(query: string): ChinaModelChannel[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return CHINA_MODEL_CHANNELS;
  }
  return CHINA_MODEL_CHANNELS.filter((channel) => {
    return (
      channel.label.toLowerCase().includes(q) ||
      channel.vendor.toLowerCase().includes(q) ||
      channel.baseUrl.toLowerCase().includes(q) ||
      channel.exampleModels.some((m) => m.toLowerCase().includes(q))
    );
  });
}
