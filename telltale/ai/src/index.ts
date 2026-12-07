/** AI Explainer Service entry point */

import { createConfigFromEnv, AiExplainerService } from './service.js';
import * as fs from 'fs';
import * as path from 'path';

async function main(): Promise<void> {
  const config = createConfigFromEnv();
  
  // If GEMINI_API_KEY not set but GEMINI_ENV_FILE is, read key from file
  if (config.provider === 'gemini' && !config.geminiApiKey) {
    const envFile = process.env.GEMINI_ENV_FILE || path.join(process.env.HOME || '', '.config/telltale/gemini.env');
    try {
      const content = fs.readFileSync(envFile, 'utf-8');
      const match = content.match(/GEMINI_API_KEY\s*=\s*([^\s]+)/);
      if (match) {
        config.geminiApiKey = match[1];
      }
    } catch {
      // File not found or unreadable, key remains undefined
    }
  }
  
  console.log('Telltale AI Explainer Service');
  console.log(`  Facts URL: ${config.factsUrl}`);
  console.log(`  Poll interval: ${config.pollIntervalMs}ms`);
  console.log(`  Mock mode: ${config.mockMode}`);
  console.log(`  Provider: ${config.provider}`);
  
  if (config.provider === 'gemini') {
    console.log(`  Gemini model: ${config.geminiModel || 'gemini-2.5-flash'}`);
    console.log(`  API key: ${config.geminiApiKey ? 'SET (hidden)' : 'NOT SET'}`);
  } else {
    console.log(`  API key: ${config.anthropicApiKey ? 'SET (hidden)' : 'NOT SET'}`);
  }

  const service = new AiExplainerService(config);

  // Handle shutdown signals
  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}, shutting down...`);
    await service.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  if (config.mockMode) {
    // In mock mode, run one test cycle and exit
    console.log('\nRunning mock test cycle...');
    const result = await service.runMockTestCycle();
    console.log('\n=== Mock Test Results ===');
    console.log(`Accepted: ${result.accepted}`);
    console.log(`Rejected: ${result.rejected}`);
    console.log('Reasons:');
    for (const reason of result.reasons) {
      console.log(`  - ${reason}`);
    }
    
    // Write results to file
    const fs = await import('fs');
    const resultsMd = generateResultsMarkdown(result);
    fs.writeFileSync('RESULTS.md', resultsMd);
    console.log('\nResults written to RESULTS.md');
    
    process.exit(result.accepted === 1 && result.rejected === 3 ? 0 : 1);
  } else {
    // Normal mode: run continuously
    await service.start();
    // Keep process alive
    await new Promise(() => {});
  }
}

function generateResultsMarkdown(result: { accepted: number; rejected: number; reasons: string[] }): string {
  const lines = [
    '# T-AI-2 AI Explainer Mock Test Results',
    '',
    `**Date:** ${new Date().toISOString()}`,
    `**Mode:** AI_MOCK=1`,
    '',
    '## Summary',
    '',
    `- **Accepted:** ${result.accepted}`,
    `- **Rejected:** ${result.rejected}`,
    '',
    '## Details',
    '',
  ];

  for (const reason of result.reasons) {
    lines.push(`- ${reason}`);
  }

  lines.push('');
  lines.push('## Expected (T-AI-2 acceptance criteria I1)');
  lines.push('');
  lines.push('- 1 accepted (valid template)');
  lines.push('- 3 rejected (wrong number, unknown fact id, coordinates)');
  lines.push('');
  lines.push(`**Result: ${result.accepted === 1 && result.rejected === 3 ? 'PASS' : 'FAIL'}**`);

  return lines.join('\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});