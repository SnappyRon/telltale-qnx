import { createConfigFromEnv, resolveGeminiKey } from './config.js';
import { ExplainerError } from './http.js';
import { runOfflineMock, runRefereeFixtures } from './mock.js';
import { QnxApiClient } from './qnx-api.js';
import { AiExplainerService } from './service.js';

async function main(): Promise<void> {
  if (process.env.AI_MOCK === '1') {
    if (!runOfflineMock()) process.exitCode = 1;
    return;
  }

  const config = createConfigFromEnv(process.env);
  if (process.argv.includes('--referee-fixtures')) {
    const client = new QnxApiClient(config.factsUrl, config.insightsUrl);
    if (!await runRefereeFixtures(client)) process.exitCode = 1;
    return;
  }

  if (config.provider === 'gemini') config.geminiApiKey = resolveGeminiKey(process.env);
  else config.anthropicApiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const service = new AiExplainerService(config);
  process.once('SIGINT', () => service.stop());
  process.once('SIGTERM', () => service.stop());
  await service.start(process.argv.includes('--once'));
}

main().catch(error => {
  console.error(error instanceof ExplainerError
    ? 'AI explainer stopped (' + error.message + ')'
    : 'AI explainer stopped (unexpected failure)');
  process.exitCode = 1;
});
