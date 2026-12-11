import cliState from '../cliState';
import { getEnvString } from '../envars';
import logger from '../logger';
import { getAnthropicProviders } from './anthropic/defaults';
import { AzureChatCompletionProvider } from './azure/chat';
import { AzureEmbeddingProvider } from './azure/embedding';
import { AzureModerationProvider } from './azure/moderation';
import { resolveProviderApiKey } from './credentials';
import { AIStudioEmbeddingProvider, getGoogleAiStudioProviders } from './google/ai.studio';
import { hasGoogleDefaultCredentials } from './google/util';
import { getGoogleVertexEmbeddingProvider, getGoogleVertexProviders } from './google/vertex';
import { loadApiProvider } from './index';
import { MistralEmbeddingProvider as MistralEmbeddingApiProvider } from './mistral';
import { getMistralProviders } from './mistral/defaults';
import { getCodexDefaultProviders, hasCodexDefaultCredentials } from './openai/codexDefaults';
import { getOpenAiProviders } from './openai/defaults';
import { VoyageEmbeddingProvider } from './voyage';
import { getXAIProviders } from './xai/defaults';

import type { EnvOverrides } from '../types/env';
import type { ApiProvider, DefaultProviders } from '../types/index';
import type { ProviderOptions } from '../types/providers';

const COMPLETION_PROVIDERS: (keyof DefaultProviders)[] = [
  'gradingJsonProvider',
  'gradingProvider',
  'llmRubricProvider',
  'suggestionsProvider',
  'synthesizeProvider',
];

const EMBEDDING_PROVIDERS: (keyof DefaultProviders)[] = ['embeddingProvider'];

let defaultCompletionProvider: ApiProvider;
let defaultEmbeddingProvider: ApiProvider;

async function getEmbeddingProviderForAzureDefaults(env?: EnvOverrides): Promise<ApiProvider> {
  if (defaultEmbeddingProvider) {
    return defaultEmbeddingProvider;
  }

  const embeddingDeploymentName =
    env?.AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME ??
    getEnvString('AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME');
  if (embeddingDeploymentName) {
    return new AzureEmbeddingProvider(embeddingDeploymentName, { env });
  }

  // A chat deployment is not an embedding deployment. Prefer configured embedding
  // API credentials before probing ADC, without changing Azure's chat selection.
  if (resolveProviderApiKey(undefined, env, ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'PALM_API_KEY'])) {
    return new AIStudioEmbeddingProvider('gemini-embedding-001', { env });
  }
  if (resolveProviderApiKey(undefined, env, ['MISTRAL_API_KEY'])) {
    return new MistralEmbeddingApiProvider({ env });
  }
  if (resolveProviderApiKey(undefined, env, ['VOYAGE_API_KEY'])) {
    return new VoyageEmbeddingProvider('voyage-3.5', {}, env);
  }
  if (await hasGoogleDefaultCredentials()) {
    return getGoogleVertexEmbeddingProvider(env);
  }
  return getOpenAiProviders(env).embeddingProvider;
}

interface DefaultProviderPreferences {
  preferAnthropic: boolean;
  preferAzure: boolean;
  useCodexDefaults: boolean;
  useGoogleAiStudioDefaults: boolean;
  useGoogleVertexDefaults: boolean;
  useMistralDefaults: boolean;
  useXAIDefaults: boolean;
}

async function getDefaultProviderPreferences(
  env?: EnvOverrides,
): Promise<DefaultProviderPreferences> {
  const hasAnthropicCredentials = Boolean(
    resolveProviderApiKey(undefined, env, ['ANTHROPIC_API_KEY']),
  );
  const hasOpenAiCredentials = Boolean(resolveProviderApiKey(undefined, env, ['OPENAI_API_KEY']));
  const hasGoogleAiStudioCredentials = Boolean(
    resolveProviderApiKey(undefined, env, ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'PALM_API_KEY']),
  );
  const hasAzureApiKey = resolveProviderApiKey(undefined, env, [
    'AZURE_API_KEY',
    'AZURE_OPENAI_API_KEY',
  ]);
  const hasAzureClientCreds =
    (env?.AZURE_CLIENT_ID ?? getEnvString('AZURE_CLIENT_ID')) &&
    (env?.AZURE_CLIENT_SECRET ?? getEnvString('AZURE_CLIENT_SECRET')) &&
    (env?.AZURE_TENANT_ID ?? getEnvString('AZURE_TENANT_ID'));
  const hasMistralCredentials = Boolean(resolveProviderApiKey(undefined, env, ['MISTRAL_API_KEY']));
  const hasXAICredentials = Boolean(resolveProviderApiKey(undefined, env, ['XAI_API_KEY']));

  const preferAzure = Boolean(
    !hasOpenAiCredentials &&
      (hasAzureApiKey || hasAzureClientCreds) &&
      (env?.AZURE_DEPLOYMENT_NAME ?? getEnvString('AZURE_DEPLOYMENT_NAME')) &&
      (env?.AZURE_OPENAI_DEPLOYMENT_NAME ?? getEnvString('AZURE_OPENAI_DEPLOYMENT_NAME')),
  );
  const preferAnthropic = !hasOpenAiCredentials && hasAnthropicCredentials;
  const shouldUseFallbackDefaults =
    !preferAzure &&
    !hasOpenAiCredentials &&
    !hasAnthropicCredentials &&
    !hasGoogleAiStudioCredentials;
  const useGoogleVertexDefaults = shouldUseFallbackDefaults
    ? await hasGoogleDefaultCredentials()
    : false;
  const useNonGoogleFallbackDefaults = shouldUseFallbackDefaults && !useGoogleVertexDefaults;
  const hasCodexCredentials =
    useNonGoogleFallbackDefaults &&
    !hasMistralCredentials &&
    !hasXAICredentials &&
    hasCodexDefaultCredentials(env);

  return {
    preferAnthropic,
    preferAzure,
    useCodexDefaults: hasCodexCredentials,
    useGoogleAiStudioDefaults:
      !hasOpenAiCredentials && !hasAnthropicCredentials && hasGoogleAiStudioCredentials,
    useGoogleVertexDefaults,
    useMistralDefaults: useNonGoogleFallbackDefaults && hasMistralCredentials,
    useXAIDefaults: useNonGoogleFallbackDefaults && !hasMistralCredentials && hasXAICredentials,
  };
}

/**
 * This will override all of the completion type providers defined in the constant COMPLETION_PROVIDERS
 * @param provider - The provider to set as the default completion provider.
 */
export async function setDefaultCompletionProviders(provider: ApiProvider) {
  defaultCompletionProvider = provider;
}

export async function setDefaultEmbeddingProviders(provider: ApiProvider) {
  defaultEmbeddingProvider = provider;
}

/**
 * When the user has no recognized first-class provider key (OpenAI/Anthropic/Azure/...)
 * but HAS configured their own OpenAI-compatible provider in the eval (e.g. a DeepSeek,
 * Qwen or AMD endpoint through the Web UI's Provider Settings), return that provider so
 * model-graded assertions grade with the user's model instead of defaulting to OpenAI and
 * failing with "API key is not set".
 */
async function getConfiguredCompatibleGradingProvider(
  env?: EnvOverrides,
): Promise<ApiProvider | null> {
  const configured = cliState.selectedProviderConfigs ?? cliState.config?.providers;
  if (!Array.isArray(configured)) {
    return null;
  }

  for (const candidate of configured) {
    const options =
      typeof candidate === 'string'
        ? { id: candidate }
        : candidate && typeof candidate === 'object' && typeof candidate.id === 'string'
          ? (candidate as ProviderOptions)
          : null;
    const id = options?.id;
    // Only OpenAI-compatible chat providers can act as a drop-in text grader.
    if (!id || !(id === 'openai' || id.startsWith('openai:'))) {
      continue;
    }
    // Skip the eval's own HTTP/script targets and anything without a resolvable key.
    const config = (options as { config?: { apiKey?: string; apiKeyEnvar?: string } })?.config;
    const hasKey = Boolean(
      resolveProviderApiKey(config, env, ['OPENAI_API_KEY']) ??
        resolveProviderApiKey(config, env, []),
    );
    if (!hasKey) {
      continue;
    }
    try {
      return await loadApiProvider(id, {
        options: options as ProviderOptions,
        basePath: cliState.basePath,
        env,
      });
    } catch (err) {
      logger.debug(
        `[Grading] Could not load configured provider '${id}' as default grader: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  return null;
}

export async function getDefaultProviders(env?: EnvOverrides): Promise<DefaultProviders> {
  // Graders call this without an explicit env; honor the active eval's env so a key
  // configured on the evaluation (e.g. AMD_API_KEY) is detected instead of silently
  // falling back to an unset OpenAI default.
  env = env ?? cliState.env;
  const {
    preferAnthropic,
    preferAzure,
    useCodexDefaults,
    useGoogleAiStudioDefaults,
    useGoogleVertexDefaults,
    useMistralDefaults,
    useXAIDefaults,
  } = await getDefaultProviderPreferences(env);

  const openAiProviders = getOpenAiProviders(env);

  let providers: Pick<DefaultProviders, keyof DefaultProviders>;

  if (preferAzure) {
    logger.debug('Using Azure OpenAI default providers');
    const deploymentName =
      env?.AZURE_OPENAI_DEPLOYMENT_NAME ?? getEnvString('AZURE_OPENAI_DEPLOYMENT_NAME');
    if (!deploymentName) {
      throw new Error('AZURE_OPENAI_DEPLOYMENT_NAME must be set when using Azure OpenAI');
    }

    const azureProvider = new AzureChatCompletionProvider(deploymentName, { env });

    providers = {
      embeddingProvider: await getEmbeddingProviderForAzureDefaults(env),
      gradingJsonProvider: azureProvider,
      gradingProvider: azureProvider,
      moderationProvider: openAiProviders.moderationProvider,
      suggestionsProvider: azureProvider,
      synthesizeProvider: azureProvider,
      // Azure doesn't have web search by default
    };
  } else if (preferAnthropic) {
    logger.debug('Using Anthropic default providers');
    const anthropicProviders = getAnthropicProviders(env);

    providers = {
      embeddingProvider: openAiProviders.embeddingProvider, // TODO(ian): Voyager instead?
      gradingJsonProvider: anthropicProviders.gradingJsonProvider,
      gradingProvider: anthropicProviders.gradingProvider,
      llmRubricProvider: anthropicProviders.llmRubricProvider,
      moderationProvider: openAiProviders.moderationProvider,
      suggestionsProvider: anthropicProviders.suggestionsProvider,
      synthesizeProvider: anthropicProviders.synthesizeProvider,
      webSearchProvider: anthropicProviders.webSearchProvider,
    };
  } else if (useGoogleAiStudioDefaults) {
    logger.debug('Using Google AI Studio default providers');
    providers = {
      embeddingProvider: getGoogleVertexEmbeddingProvider(env), // AI Studio supports embeddings via google:embedding:*, but Vertex is the richer default
      moderationProvider: openAiProviders.moderationProvider,
      ...getGoogleAiStudioProviders(env),
    };
  } else if (useGoogleVertexDefaults) {
    logger.debug('Using Google Vertex default providers');
    providers = {
      moderationProvider: openAiProviders.moderationProvider,
      ...getGoogleVertexProviders(env),
    };
  } else if (useMistralDefaults) {
    logger.debug('Using Mistral default providers');
    const mistralProviders = getMistralProviders(env);
    providers = {
      embeddingProvider: mistralProviders.embeddingProvider,
      gradingJsonProvider: mistralProviders.gradingJsonProvider,
      gradingProvider: mistralProviders.gradingProvider,
      moderationProvider: openAiProviders.moderationProvider,
      suggestionsProvider: mistralProviders.suggestionsProvider,
      synthesizeProvider: mistralProviders.synthesizeProvider,
      // Mistral doesn't have web search
    };
  } else if (useXAIDefaults) {
    logger.debug('Using xAI default providers');
    providers = {
      embeddingProvider: openAiProviders.embeddingProvider, // xAI doesn't expose an embeddings API
      moderationProvider: openAiProviders.moderationProvider, // xAI doesn't expose a moderation API
      ...getXAIProviders(env),
    };
  } else if (useCodexDefaults) {
    logger.debug('Using Codex SDK default providers from ChatGPT/Codex credentials');
    providers = {
      embeddingProvider: openAiProviders.embeddingProvider,
      moderationProvider: openAiProviders.moderationProvider,
      ...getCodexDefaultProviders(env),
    };
  } else {
    // Before defaulting every grader to OpenAI, prefer the user's own configured
    // OpenAI-compatible provider (e.g. DeepSeek/Qwen/AMD added via Provider Settings).
    // This only kicks in when no first-class vendor key exists, so it never overrides
    // an explicit OpenAI/Anthropic/Azure/etc. selection above.
    const hasOpenAiCredentials = Boolean(resolveProviderApiKey(undefined, env, ['OPENAI_API_KEY']));
    const configuredGrader = hasOpenAiCredentials
      ? null
      : await getConfiguredCompatibleGradingProvider(env);
    if (configuredGrader) {
      logger.debug(
        `Using configured OpenAI-compatible provider as default grading provider: ${configuredGrader.id()}`,
      );
      providers = {
        embeddingProvider: openAiProviders.embeddingProvider,
        gradingJsonProvider: configuredGrader,
        gradingProvider: configuredGrader,
        llmRubricProvider: configuredGrader,
        moderationProvider: openAiProviders.moderationProvider,
        suggestionsProvider: configuredGrader,
        synthesizeProvider: configuredGrader,
      };
    } else {
      logger.debug('Using OpenAI default providers');

      providers = {
        embeddingProvider: openAiProviders.embeddingProvider,
        gradingJsonProvider: openAiProviders.gradingJsonProvider,
        gradingProvider: openAiProviders.gradingProvider,
        moderationProvider: openAiProviders.moderationProvider,
        suggestionsProvider: openAiProviders.suggestionsProvider,
        synthesizeProvider: openAiProviders.gradingJsonProvider,
        webSearchProvider: openAiProviders.webSearchProvider,
      };
    }
  }

  // If Azure Content Safety endpoint is available, use it for moderation
  if (env?.AZURE_CONTENT_SAFETY_ENDPOINT ?? getEnvString('AZURE_CONTENT_SAFETY_ENDPOINT')) {
    providers.moderationProvider = new AzureModerationProvider('text-content-safety', { env });
  }

  if (defaultCompletionProvider) {
    logger.debug(`Overriding default completion provider: ${defaultCompletionProvider.id()}`);
    COMPLETION_PROVIDERS.forEach((provider) => {
      providers[provider] = defaultCompletionProvider;
    });
  }

  if (defaultEmbeddingProvider) {
    EMBEDDING_PROVIDERS.forEach((provider) => {
      providers[provider] = defaultEmbeddingProvider;
    });
  }
  return providers;
}
