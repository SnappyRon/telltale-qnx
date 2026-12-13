#!/usr/bin/env node
// Minimal JSON Schema validator for the subset used in telltale/contract/*.schema.json
// Supports: type (incl. arrays), required, properties, additionalProperties, enum, const, items, minimum, oneOf

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONTRACT_DIR = path.resolve(__dirname, '..', '..', 'contract');

interface Schema {
  type?: string | string[];
  required?: string[];
  properties?: Record<string, Schema>;
  additionalProperties?: boolean | Schema;
  enum?: unknown[];
  const?: unknown;
  items?: Schema;
  minimum?: number;
  minItems?: number;
  oneOf?: Schema[];
  $schema?: string;
  $id?: string;
  title?: string;
  description?: string;
  pattern?: string;
}

interface ValidationError {
  path: string;
  message: string;
}

class Validator {
  public readonly schemas = new Map<string, Schema>();

  loadSchema(filePath: string): Schema {
    const absPath = path.isAbsolute(filePath) ? filePath : path.resolve(CONTRACT_DIR, filePath);
    const content = fs.readFileSync(absPath, 'utf8');
    const schema = JSON.parse(content) as Schema;
    this.schemas.set(schema.$id ?? absPath, schema);
    return schema;
  }

  validate(data: unknown, schema: Schema, dataPath = ''): ValidationError[] {
    const errors: ValidationError[] = [];

    // Handle oneOf
    if (schema.oneOf) {
      const oneOfErrors: ValidationError[][] = [];
      let matchCount = 0;
      for (const subSchema of schema.oneOf) {
        const subErrors = this.validate(data, subSchema, dataPath);
        if (subErrors.length === 0) {
          matchCount++;
        }
        oneOfErrors.push(subErrors);
      }
      if (matchCount !== 1) {
        errors.push({
          path: dataPath,
          message: `oneOf validation failed: expected exactly 1 matching schema, got ${matchCount}`
        });
      }
      return errors;
    }

    // Handle const
    if (schema.const !== undefined) {
      if (data !== schema.const) {
        errors.push({
          path: dataPath,
          message: `expected const value ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`
        });
      }
      return errors;
    }

    // Handle enum
    if (schema.enum) {
      if (!schema.enum.includes(data)) {
        errors.push({
          path: dataPath,
          message: `value ${JSON.stringify(data)} not in enum [${schema.enum.map(e => JSON.stringify(e)).join(', ')}]`
        });
      }
      return errors;
    }

    // Handle type
    if (schema.type) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      const dataType = Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data;
      const typeMatches = types.some(t => {
        if (t === 'integer' && typeof data === 'number' && Number.isInteger(data)) return true;
        if (t === 'number' && typeof data === 'number') return true;
        return t === dataType;
      });
      if (!typeMatches) {
        errors.push({
          path: dataPath,
          message: `expected type ${types.join('|')}, got ${dataType}`
        });
        return errors; // Don't continue validation if type is wrong
      }
    }

    // Handle minimum (for numbers)
    if (schema.minimum !== undefined && typeof data === 'number') {
      if (data < schema.minimum) {
        errors.push({
          path: dataPath,
          message: `value ${data} is less than minimum ${schema.minimum}`
        });
      }
    }

    // Handle pattern (for strings)
    if (schema.pattern && typeof data === 'string') {
      const regex = new RegExp(schema.pattern);
      if (!regex.test(data)) {
        errors.push({
          path: dataPath,
          message: `string "${data}" does not match pattern ${schema.pattern}`
        });
      }
    }

    // Handle object validation
    if (schema.type === 'object' || (schema.properties && typeof data === 'object' && data !== null && !Array.isArray(data))) {
      const obj = data as Record<string, unknown>;

      // Check required properties
      if (schema.required) {
        for (const req of schema.required) {
          if (!(req in obj)) {
            errors.push({
              path: dataPath ? `${dataPath}.${req}` : req,
              message: `required property "${req}" is missing`
            });
          }
        }
      }

      // Validate properties
      if (schema.properties) {
        for (const [propName, propSchema] of Object.entries(schema.properties)) {
          if (propName in obj) {
            const propPath = dataPath ? `${dataPath}.${propName}` : propName;
            errors.push(...this.validate(obj[propName], propSchema, propPath));
          }
        }
      }

      // Check additionalProperties
      if (schema.additionalProperties === false) {
        const allowedProps = new Set([
          ...(schema.required ?? []),
          ...Object.keys(schema.properties ?? {})
        ]);
        for (const key of Object.keys(obj)) {
          if (!allowedProps.has(key)) {
            errors.push({
              path: dataPath ? `${dataPath}.${key}` : key,
              message: `additional property "${key}" is not allowed`
            });
          }
        }
      } else if (typeof schema.additionalProperties === 'object' && schema.additionalProperties !== null) {
        // Validate additional properties against the schema
        const allowedProps = new Set([
          ...(schema.required ?? []),
          ...Object.keys(schema.properties ?? {})
        ]);
        for (const key of Object.keys(obj)) {
          if (!allowedProps.has(key)) {
            const propPath = dataPath ? `${dataPath}.${key}` : key;
            errors.push(...this.validate(obj[key], schema.additionalProperties as Schema, propPath));
          }
        }
      }
    }

    // Handle array validation
    if (schema.type === 'array' || (schema.items && Array.isArray(data))) {
      const arr = data as unknown[];
      // R2-01 (freeze review r2): the contract's minItems is enforced, not only per-item checks.
      if (typeof schema.minItems === 'number' && Array.isArray(arr) && arr.length < schema.minItems) {
        errors.push({ path: dataPath, message: `expected at least ${schema.minItems} items, got ${arr.length}` });
      }
      if (schema.items) {
        for (let i = 0; i < arr.length; i++) {
          const itemPath = dataPath ? `${dataPath}[${i}]` : `[${i}]`;
          errors.push(...this.validate(arr[i], schema.items, itemPath));
        }
      }
    }

    return errors;
  }
}

async function fetchJson(url: string, options?: RequestInit): Promise<{ data: unknown; status: number }> {
  const res = await fetch(url, options);
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { data, status: res.status };
}

async function fetchSSE(url: string, durationMs: number): Promise<{ events: Array<{ type: string; data: unknown; id?: number }>; status: number; contentType: string }> {
  return new Promise((resolve, reject) => {
    const events: Array<{ type: string; data: unknown; id?: number }> = [];
    let buffer = '';
    let currentEvent: { type?: string; data?: string; id?: number } = {};
    let status = 0;
    let contentType = '';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), durationMs);

    fetch(url, { signal: controller.signal })
      .then(res => {
        status = res.status;
        contentType = res.headers.get('content-type') ?? '';
        if (!res.body) throw new Error('No response body');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        function read() {
          reader.read().then(({ done, value }) => {
            if (done) {
              clearTimeout(timeout);
              resolve({ events, status, contentType });
              return;
            }
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (line.startsWith('id: ')) {
                currentEvent.id = parseInt(line.slice(4), 10);
              } else if (line.startsWith('event: ')) {
                currentEvent.type = line.slice(7);
              } else if (line.startsWith('data: ')) {
                currentEvent.data = line.slice(6);
              } else if (line === '') {
                // End of event
                if (currentEvent.type && currentEvent.data) {
                  try {
                    events.push({
                      type: currentEvent.type,
                      data: JSON.parse(currentEvent.data),
                      id: currentEvent.id
                    });
                  } catch {
                    events.push({
                      type: currentEvent.type,
                      data: currentEvent.data,
                      id: currentEvent.id
                    });
                  }
                }
                currentEvent = {};
              }
            }
            read();
          }).catch(err => {
            clearTimeout(timeout);
            if (err.name !== 'AbortError') reject(err);
            else resolve({ events, status, contentType });
          });
        }
        read();
      })
      .catch(err => {
        clearTimeout(timeout);
        if (err.name !== 'AbortError') reject(err);
        else resolve({ events, status, contentType });
      });
  });
}

// R2-01: event types each mode's SSE triggers must produce (see the trigger lists in main()).
// Mock: discover_demo -> fact + insight; obd_block -> obd + obd_request; the bad template -> refusal.
const SSE_REQUIRED_MOCK = ['fact', 'insight', 'obd', 'obd_request', 'refusal'];
// Live (POST mode), as observed on QNX (freeze run 59f3acd): the posted insight;
// unfollow_on/off -> mode_request (a loosening is held for the in-car confirm, so no
// 'mode' event); crash -> crash; kill_guardian -> guardian_restart; obd_block/unblock
// -> obd; tamper_demo -> ledger_verify.
const SSE_REQUIRED_LIVE = ['insight', 'mode_request', 'crash', 'guardian_restart', 'obd', 'ledger_verify'];

async function main() {
  const validator = new Validator();

  // Load all schemas
  const schemaFiles = [
    'state.schema.json',
    'disclosure.schema.json',
    'refusal.schema.json',
    'mode.schema.json',
    'mode_request.schema.json',
    'crash.schema.json',
    'guardian_restart.schema.json',
    'obd.schema.json',
    'ble.schema.json',
    'ledger_verify.schema.json',
    'ledger.schema.json',
    'ledger-verify.schema.json',
    'control-request.schema.json',
    'control-response.schema.json',
    'history.schema.json',
    // T-AI-1 / D7 (proposed)
    'facts.schema.json',
    'insights.schema.json',
    'insight-request.schema.json',
    'insight-response.schema.json',
    'fact.schema.json',
    'insight.schema.json',
    'obd_request.schema.json' // G1-C6
  ];

  console.log('Loading schemas...');
  for (const file of schemaFiles) {
    try {
      validator.loadSchema(file);
      console.log(`  ✓ ${file}`);
    } catch (e) {
      console.error(`  ✗ ${file}: ${e}`);
      process.exit(1);
    }
  }

  const externalUrl = process.env.CONTRACT_URL?.replace(/\/+$/, '');
  const allowExternalPost = process.env.CONTRACT_ALLOW_POST === '1';
  const PORT = Number(process.env.PORT ?? 9195);
  const baseUrl = externalUrl || `http://127.0.0.1:${PORT}`;
  const sseDurationMs = Number(process.env.SSE_DURATION_MS ?? (externalUrl ? 10000 : 20000));

  // FZ-03 (freeze runner review): a live target is a loopback QEMU forward, and no request may
  // follow a redirect away from it. Refuse any other host; every fetch fails on a 3xx.
  if (externalUrl) {
    const host = new URL(externalUrl).hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') {
      console.error(`CONTRACT_URL must be a loopback forward (127.0.0.1 or localhost), got ${host}`);
      process.exit(2);
    }
  }
  // redirect: 'manual' + refuse any 3xx. (redirect: 'error' made the SSE sampling hang under
  // Node 24 with unconsumed control responses; freeze run c3fcd49.)
  const plainFetch = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const res = await plainFetch(input, { ...(init ?? {}), redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) throw new Error(`redirect refused (HTTP ${res.status})`);
    return res;
  }) as typeof fetch;
  // R2-01: every setup / trigger request must have its expected outcome; failures fail a row.
  const triggerErrors: ValidationError[] = [];
  let triggerCount = 0;
  async function trigger(label: string, url: string, init: RequestInit, want: number, okBody: (b: any) => boolean): Promise<any> {
    triggerCount++;
    try {
      const r = await fetch(url, init);
      const text = await r.text();
      let b: any = text;
      try { b = JSON.parse(text); } catch { /* keep text */ }
      if (r.status !== want || !okBody(b)) triggerErrors.push({ path: label, message: `HTTP ${r.status} ${text.slice(0, 160)}` });
      return b;
    } catch (e) {
      triggerErrors.push({ path: label, message: String(e) });
      return undefined;
    }
  }
  const controlOk = (b: any) => b !== null && typeof b === 'object' && b.ok === true;

  let mock: { server: { close: () => void }; closeAll: () => void } | null = null;
  if (!externalUrl) {
    console.log('\nStarting mock server on port', PORT, '...');
    const { createMockServer } = await import('../mock/server.ts');
    const instance = createMockServer({ autoplay: true, paceScale: 0.5 });
    instance.server.listen(PORT, '127.0.0.1');
    mock = instance;
    await new Promise(resolve => setTimeout(resolve, 500));
  } else {
    console.log('\nValidating external target:', baseUrl, allowExternalPost ? '(full POST+SSE)' : '(read-only)');
    if (allowExternalPost) {
      await trigger('setup reset_demo', `${baseUrl}/api/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', 'Origin': baseUrl },
        body: JSON.stringify({ action: 'reset_demo' }),
      }, 200, controlOk);
    }
  }

  const results: Array<{ endpoint: string; passed: boolean; errors: ValidationError[] }> = [];

  try {
    // Test GET /api/state
    console.log('\nTesting GET /api/state...');
    const { data: stateData, status: stateStatus } = await fetchJson(`${baseUrl}/api/state`);
    if (stateStatus !== 200) {
      console.error(`  ✗ HTTP ${stateStatus}`);
      results.push({ endpoint: 'GET /api/state', passed: false, errors: [{ path: '', message: `HTTP ${stateStatus}` }] });
    } else {
      const stateSchema = validator.schemas.get('https://telltale.qnx/contract/state.schema.json')!;
      const errors = validator.validate(stateData, stateSchema);
      if (errors.length === 0) {
        console.log('  ✓ Valid');
        results.push({ endpoint: 'GET /api/state', passed: true, errors: [] });
      } else {
        console.log('  ✗ Invalid:', errors.map(e => `${e.path}: ${e.message}`).join('; '));
        results.push({ endpoint: 'GET /api/state', passed: false, errors });
      }
    }

    // Test GET /api/ledger
    console.log('\nTesting GET /api/ledger...');
    const { data: ledgerData, status: ledgerStatus } = await fetchJson(`${baseUrl}/api/ledger`);
    if (ledgerStatus !== 200) {
      console.error(`  ✗ HTTP ${ledgerStatus}`);
      results.push({ endpoint: 'GET /api/ledger', passed: false, errors: [{ path: '', message: `HTTP ${ledgerStatus}` }] });
    } else {
      const ledgerSchema = validator.schemas.get('https://telltale.qnx/contract/ledger.schema.json')!;
      const errors = validator.validate(ledgerData, ledgerSchema);
      if (errors.length === 0) {
        console.log('  ✓ Valid');
        results.push({ endpoint: 'GET /api/ledger', passed: true, errors: [] });
      } else {
        console.log('  ✗ Invalid:', errors.map(e => `${e.path}: ${e.message}`).join('; '));
        results.push({ endpoint: 'GET /api/ledger', passed: false, errors });
      }
    }

    // Test GET /api/ledger/verify
    console.log('\nTesting GET /api/ledger/verify...');
    const { data: ledgerVerifyData, status: ledgerVerifyStatus } = await fetchJson(`${baseUrl}/api/ledger/verify`);
    if (ledgerVerifyStatus !== 200) {
      console.error(`  ✗ HTTP ${ledgerVerifyStatus}`);
      results.push({ endpoint: 'GET /api/ledger/verify', passed: false, errors: [{ path: '', message: `HTTP ${ledgerVerifyStatus}` }] });
    } else {
      const ledgerVerifySchema = validator.schemas.get('https://telltale.qnx/contract/ledger-verify.schema.json')!;
      const errors = validator.validate(ledgerVerifyData, ledgerVerifySchema);
      if (errors.length === 0) {
        console.log('  ✓ Valid');
        results.push({ endpoint: 'GET /api/ledger/verify', passed: true, errors: [] });
      } else {
        console.log('  ✗ Invalid:', errors.map(e => `${e.path}: ${e.message}`).join('; '));
        results.push({ endpoint: 'GET /api/ledger/verify', passed: false, errors });
      }
    }

    // Test GET /api/history
    console.log('\nTesting GET /api/history...');
    const { data: historyData, status: historyStatus } = await fetchJson(`${baseUrl}/api/history?hours=168`);
    if (historyStatus !== 200) {
      console.error(`  ✗ HTTP ${historyStatus}`);
      results.push({ endpoint: 'GET /api/history', passed: false, errors: [{ path: '', message: `HTTP ${historyStatus}` }] });
    } else {
      const historySchema = validator.schemas.get('https://telltale.qnx/contract/history.schema.json')!;
      const errors = validator.validate(historyData, historySchema);
      if (errors.length === 0) {
        console.log('  ✓ Valid');
        results.push({ endpoint: 'GET /api/history', passed: true, errors: [] });
      } else {
        console.log('  ✗ Invalid:', errors.map(e => `${e.path}: ${e.message}`).join('; '));
        results.push({ endpoint: 'GET /api/history', passed: false, errors });
      }
    }

    // T-AI-1 / D7 (T-WEB-5: the mock implements D7 too). GETs always; the insight POSTs add
    // insights, so on an external target they follow CONTRACT_ALLOW_POST like control POSTs.
    if (!externalUrl) {
      // Mock: make the discovery moment so F1 and the insights exist (test-harness helper action).
      await trigger('setup discover_demo', `${baseUrl}/api/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl },
        body: JSON.stringify({ action: 'discover_demo' }),
      }, 200, controlOk);
    }
    {
      for (const [ep, id] of [
        ['/api/facts', 'facts'],
        ['/api/insights', 'insights'],
      ] as const) {
        console.log(`\nTesting GET ${ep}...`);
        const { data, status } = await fetchJson(`${baseUrl}${ep}`);
        const schema = validator.schemas.get(`https://telltale.qnx/contract/${id}.schema.json`)!;
        const errors = status === 200 ? validator.validate(data, schema) : [{ path: '', message: `HTTP ${status}` }];
        console.log(errors.length === 0 ? '  ✓ Valid' : `  ✗ ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`);
        results.push({ endpoint: `GET ${ep}`, passed: errors.length === 0, errors });
      }
      const insightRes = validator.schemas.get('https://telltale.qnx/contract/insight-response.schema.json')!;
      for (const [label, text, want] of externalUrl && !allowExternalPost ? [] : [
        ['accepted', 'Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])', 200],
        ['rejected', 'The cloud read the location 47 times.', 422],
      ] as const) {
        console.log(`\nTesting POST /api/insights (${label})...`);
        const r = await fetch(`${baseUrl}/api/insights`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl },
          body: JSON.stringify({ text }),
        });
        const body = await r.json();
        const errors = r.status === want ? validator.validate(body, insightRes) : [{ path: '', message: `HTTP ${r.status}, expected ${want}` }];
        // R2-01: the body must state the outcome the status claims.
        if (want === 200 && !(body?.accepted === true && body?.insight && typeof body.insight.id === 'string'))
          errors.push({ path: 'accepted', message: `HTTP 200 without an accepted insight: ${JSON.stringify(body).slice(0, 120)}` });
        if (want === 422 && !(body?.accepted === false && Array.isArray(body?.reasons) && body.reasons.length > 0 &&
            body.reasons.every((x: unknown) => typeof x === 'string' && x.length > 0)))
          errors.push({ path: 'reasons', message: `HTTP 422 without a refusal with nonempty reasons: ${JSON.stringify(body).slice(0, 120)}` });
        console.log(errors.length === 0 ? '  ✓ Valid' : `  ✗ ${errors.map(e => `${e.path}: ${e.message}`).join('; ')}`);
        results.push({ endpoint: `POST /api/insights (${label})`, passed: errors.length === 0, errors });
      }
    }


    // CONFIRM-WORKFLOW M-1 guard: the mock car console route exists ONLY in the mock. The real
    // tt_httpd must answer 404 for /mock/* (read-only probe: a 404 mutates nothing).
    if (externalUrl) {
      console.log('\nTesting POST /mock/in-car-confirm is absent (expect 404)...');
      const r = await fetch(`${baseUrl}/mock/in-car-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl },
        body: JSON.stringify({ uid: 205 }),
      });
      const ok = r.status === 404;
      console.log(ok ? '  ✓ 404' : `  ✗ HTTP ${r.status}`);
      results.push({ endpoint: 'POST /mock/in-car-confirm → 404 (no mock routes on QNX)', passed: ok, errors: ok ? [] : [{ path: '', message: `HTTP ${r.status}, expected 404` }] });
    }

    // Test POST /api/control (skipped on external targets unless CONTRACT_ALLOW_POST=1 so we never mutate a shared QNX target)
    if (!externalUrl || allowExternalPost) {
      console.log('\nTesting POST /api/control...');
      const controlRequestSchema = validator.schemas.get('https://telltale.qnx/contract/control-request.schema.json')!;
      const controlResponseSchema = validator.schemas.get('https://telltale.qnx/contract/control-response.schema.json')!;

      const validActions = [
        'unfollow_on',
        'unfollow_off',
        'cancel_request',
        'unfollow_discreet',
        'cancel_request',
        'crash',
        'kill_guardian',
        'cloud_noncompliant_on',
        'obd_block',
        'obd_unblock',
        'tamper_demo',
        'reset_demo',
      ];

      for (const action of validActions) {
        console.log(`  Testing action: ${action}...`);
        const requestBody = { action };
        const reqErrors = validator.validate(requestBody, controlRequestSchema);
        if (reqErrors.length > 0) {
          console.log(`    ✗ Request invalid:`, reqErrors.map(e => e.message).join('; '));
          results.push({ endpoint: `POST /api/control (${action})`, passed: false, errors: reqErrors });
          continue;
        }

        const res = await fetch(`${baseUrl}/api/control`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Telltale-Driver': '1',
            'Origin': baseUrl
          },
          body: JSON.stringify(requestBody)
        });

        const resText = await res.text();
        let resData: unknown;
        try {
          resData = JSON.parse(resText);
        } catch {
          resData = resText;
        }

        if (res.status !== 200) {
          console.log(`    ✗ HTTP ${res.status}: ${resText}`);
          results.push({ endpoint: `POST /api/control (${action})`, passed: false, errors: [{ path: '', message: `HTTP ${res.status}: ${resText}` }] });
          continue;
        }

        const resErrors = validator.validate(resData, controlResponseSchema);
        // R2-01: HTTP 200 must carry a success body ({ok:true}), never the {ok:false,error} branch.
        if (!controlOk(resData)) resErrors.push({ path: 'ok', message: `HTTP 200 with a failure body: ${resText.slice(0, 120)}` });
        if (resErrors.length === 0) {
          console.log(`    ✓ Valid response`);
          results.push({ endpoint: `POST /api/control (${action})`, passed: true, errors: [] });
        } else {
          console.log(`    ✗ Response invalid:`, resErrors.map(e => `${e.path}: ${e.message}`).join('; '));
          results.push({ endpoint: `POST /api/control (${action})`, passed: false, errors: resErrors });
        }
      }
    } else {
      console.log('\nSkipping POST /api/control on external target (read-only mode; pass CONTRACT_ALLOW_POST=1 when target lock is held).');
    }

    // T-WEB-5: Test AI refusal event via POST /api/insights with invalid template (mock mode only)
    if (!externalUrl) {
      console.log('\nTesting AI refusal event contract compliance...');
      const r = await fetch(`${baseUrl}/api/insights`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl },
        body: JSON.stringify({ text: 'Your car was checked 52 times overnight, on four nights.' }),
      });
      const body = await r.json();
      // Mock server returns 422 with referee reasons (not a full insight schema)
      // Just verify it's a 422 rejection with some reasons
      const ok = r.status === 422 && Array.isArray(body?.reasons) && body.reasons.length > 0;
      console.log(ok ? '  ✓ Valid refusal' : `  ✗ HTTP ${r.status}: ${JSON.stringify(body)}`);
      results.push({ endpoint: 'POST /api/insights (ai-refusal)', passed: ok, errors: ok ? [] : [{ path: '', message: `HTTP ${r.status}, expected 422 with reasons` }] });
    }

    // Test SSE /api/events
    console.log(`\nTesting SSE /api/events for ${Math.round(sseDurationMs / 1000)}s...`);
    const ssePromise = fetchSSE(`${baseUrl}/api/events`, sseDurationMs);
    if (!externalUrl) {
      // T-WEB-5: exercise the D7 events on the mock (fact, insight, obd_request, ai refusal).
      await new Promise(r => setTimeout(r, 300));
      const h = { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl };
      for (const act of ['reset_demo', 'discover_demo', 'obd_block', 'obd_unblock']) {
        await trigger(`sse trigger ${act}`, `${baseUrl}/api/control`, { method: 'POST', headers: h, body: JSON.stringify({ action: act }) }, 200, controlOk);
        await new Promise(r => setTimeout(r, 300));
      }
      await trigger('sse trigger ai refusal', `${baseUrl}/api/insights`, { method: 'POST', headers: h, body: JSON.stringify({ text: 'Your car was checked 52 times overnight, on four nights.' }) },
        422, b => b?.accepted === false && Array.isArray(b?.reasons) && b.reasons.length > 0);
    }
    let postedInsightId: string | undefined;
    if (externalUrl && allowExternalPost) {
      await new Promise(r => setTimeout(r, 400));
      // R3A-10: post the insight AFTER the SSE stream is open, so its event is sampled and validated.
      const insightResPost = await fetch(`${baseUrl}/api/insights`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', Origin: baseUrl },
        body: JSON.stringify({ text: 'Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])' }),
      });
      triggerCount++;
      if (insightResPost.status === 200) postedInsightId = (await insightResPost.json()).insight?.id;
      else triggerErrors.push({ path: 'sse trigger insight', message: `HTTP ${insightResPost.status} ${(await insightResPost.text()).slice(0, 160)}` });
      console.log(`  Posted insight ${postedInsightId ?? '(none: HTTP ' + insightResPost.status + ')'} during SSE sampling`);
      for (const act of ['unfollow_on', 'unfollow_off', 'cancel_request', 'crash', 'kill_guardian', 'obd_block', 'obd_unblock', 'tamper_demo', 'reset_demo']) {
        await trigger(`sse trigger ${act}`, `${baseUrl}/api/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Telltale-Driver': '1', 'Origin': baseUrl },
          body: JSON.stringify({ action: act }),
        }, 200, controlOk);
        await new Promise(r => setTimeout(r, 500));
      }
    }
    const sseResult = await ssePromise;
    console.log(`  Received ${sseResult.events.length} events (HTTP ${sseResult.status}, ${sseResult.contentType})`);
    const sseTypes = new Map<string, number>();
    for (const e of sseResult.events) sseTypes.set(e.type, (sseTypes.get(e.type) ?? 0) + 1);
    console.log(`  SSE event types: ${[...sseTypes].map(([t, n]) => `${t}=${n}`).join(' ')}`);

    // Validate each SSE event
    const sseSchemas: Record<string, Schema> = {
      disclosure: validator.schemas.get('https://telltale.qnx/contract/disclosure.schema.json')!,
      refusal: validator.schemas.get('https://telltale.qnx/contract/refusal.schema.json')!,
      mode: validator.schemas.get('https://telltale.qnx/contract/mode.schema.json')!,
      mode_request: validator.schemas.get('https://telltale.qnx/contract/mode_request.schema.json')!,
      fact: validator.schemas.get('https://telltale.qnx/contract/fact.schema.json')!,
      insight: validator.schemas.get('https://telltale.qnx/contract/insight.schema.json')!,
      obd_request: validator.schemas.get('https://telltale.qnx/contract/obd_request.schema.json')!,
      crash: validator.schemas.get('https://telltale.qnx/contract/crash.schema.json')!,
      guardian_restart: validator.schemas.get('https://telltale.qnx/contract/guardian_restart.schema.json')!,
      obd: validator.schemas.get('https://telltale.qnx/contract/obd.schema.json')!,
      ble: validator.schemas.get('https://telltale.qnx/contract/ble.schema.json')!,
      ledger_verify: validator.schemas.get('https://telltale.qnx/contract/ledger_verify.schema.json')!
    };

    let ssePassed = 0;
    let sseFailed = 0;
    const sseErrors: ValidationError[] = [];

    const D7_ADDITIVE_SSE = new Set(['obd_request', 'fact', 'insight']);

    for (const event of sseResult.events) {
      const schema = sseSchemas[event.type];
      if (!schema) {
        if (D7_ADDITIVE_SSE.has(event.type) && typeof event.data === 'object' && event.data !== null) {
          ssePassed++;
          continue;
        }
        sseErrors.push({ path: event.type, message: `Unknown SSE event type: ${event.type}` });
        sseFailed++;
        continue;
      }
      if (
        event.type === 'disclosure' &&
        typeof event.data === 'object' &&
        event.data !== null &&
        (event.data as { client?: string }).client === 'navigation'
      ) {
        sseErrors.push({ path: 'disclosure.client', message: 'S2 violation: navigation must not emit disclosure SSE events' });
        sseFailed++;
        continue;
      }
      const errors = validator.validate(event.data, schema);
      if (errors.length === 0) {
        ssePassed++;
      } else {
        sseFailed++;
        sseErrors.push(...errors.map(e => ({ path: `${event.type}${e.path}`, message: e.message })));
      }
    }

    console.log(`  SSE events: ${ssePassed} passed, ${sseFailed} failed`);
    if (sseErrors.length > 0) {
      for (const e of sseErrors.slice(0, 10)) {
        console.log(`    ✗ ${e.path}: ${e.message}`);
      }
      if (sseErrors.length > 10) {
        console.log(`    ... and ${sseErrors.length - 10} more errors`);
      }
    }

    // R2-01: the stream itself must be real (200, text/event-stream) and carry the events the
    // triggers above are meant to produce; zero events or a missing type fails the row.
    if (sseResult.status !== 200) sseErrors.push({ path: 'status', message: `HTTP ${sseResult.status}` });
    if (!sseResult.contentType.startsWith('text/event-stream')) sseErrors.push({ path: 'content-type', message: sseResult.contentType || '(none)' });
    const sseRequired = externalUrl ? (allowExternalPost ? SSE_REQUIRED_LIVE : []) : SSE_REQUIRED_MOCK;
    for (const t of sseRequired) if (!sseTypes.has(t)) sseErrors.push({ path: t, message: `no '${t}' event observed` });
    if (sseResult.events.length === 0) sseErrors.push({ path: '', message: 'no SSE events observed' });
    results.push({ endpoint: 'SSE /api/events', passed: sseFailed === 0 && sseErrors.length === 0, errors: sseErrors });

    // R3A-10: the insight posted during sampling must arrive as an SSE insight event that passes insight.schema.json.
    if (externalUrl && allowExternalPost) {
      const ev = sseResult.events.find(e => e.type === 'insight' && (e.data as { id?: string } | null)?.id === postedInsightId);
      const errs = ev ? validator.validate(ev.data, sseSchemas.insight) : [{ path: 'insight', message: `no SSE insight event for ${postedInsightId}` }];
      console.log(ev ? `  SSE insight ${postedInsightId}: ${errs.length === 0 ? 'valid' : 'INVALID'} ${JSON.stringify(ev.data)}` : `  ✗ no SSE insight event for ${postedInsightId}`);
      results.push({ endpoint: 'SSE insight event (posted during sampling)', passed: !!postedInsightId && errs.length === 0, errors: errs });
    }

    // R2-01: setup and SSE-trigger requests are part of the evidence; each had to succeed.
    console.log(`\nSetup and trigger requests: ${triggerCount - triggerErrors.length}/${triggerCount} had their expected outcome`);
    for (const e of triggerErrors) console.log(`    ✗ ${e.path}: ${e.message}`);
    results.push({ endpoint: `Setup and trigger requests (${triggerCount})`, passed: triggerCount > 0 && triggerErrors.length === 0, errors: triggerErrors });

    // Summary
    console.log('\n=== CONTRACT VALIDATION SUMMARY ===');
    const passed = results.filter(r => r.passed).length;
    const failed = results.filter(r => !r.passed).length;
    for (const r of results) {
      const status = r.passed ? '✓' : '✗';
      console.log(`  ${status} ${r.endpoint}`);
      if (!r.passed && r.errors.length > 0) {
        for (const e of r.errors.slice(0, 3)) {
          console.log(`      ${e.path}: ${e.message}`);
        }
        if (r.errors.length > 3) {
          console.log(`      ... and ${r.errors.length - 3} more errors`);
        }
      }
    }
    console.log(`\nTotal: ${passed} passed, ${failed} failed`);

    // Results go to stdout. Set CONTRACT_WRITE=1 to also write them to
    // telltale/contract/RESULTS.md (standalone mock runs only).
    if (!externalUrl && process.env.CONTRACT_WRITE === '1' && process.env.CONTRACT_NO_README !== '1') {
      await writeResults(results);
    }

    if (failed > 0) {
      process.exit(1);
    }
  } finally {
    if (mock) {
      mock.closeAll();
      mock.server.close();
    }
  }
}

async function writeResults(results: Array<{ endpoint: string; passed: boolean; errors: ValidationError[] }>) {
  const resultsPath = path.resolve(CONTRACT_DIR, 'RESULTS.md');
  const timestamp = new Date().toISOString();

  let content = `# Contract Validation Results\n\n`;
  content += `**Run:** ${timestamp}\n\n`;
  content += `## Summary\n\n`;

  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  content += `- **Passed:** ${passed}\n`;
  content += `- **Failed:** ${failed}\n\n`;

  content += `## Details\n\n`;
  for (const r of results) {
    const status = r.passed ? '✅ PASS' : '❌ FAIL';
    content += `### ${status} ${r.endpoint}\n\n`;
    if (!r.passed && r.errors.length > 0) {
      content += `**Errors:**\n\n`;
      for (const e of r.errors) {
        content += `- \`${e.path}\`: ${e.message}\n`;
      }
      content += `\n`;
    } else {
      content += `All validations passed.\n\n`;
    }
  }

  // Add mismatches section
  content += `## Mock vs Contract Mismatches\n\n`;
  content += `The following mismatches were identified between the mock server and the contract schemas:\n\n`;

  const mismatches: string[] = [
    "**SSE `guardian_restart.mode_restored`**: Fixed in T-WEB-4 (R2) — mock now emits mode string (`\"sharing\"|\"discreet\"|\"unfollow\"`).",
    "**SSE `disclosure` for navigation**: Fixed in T-WEB-4 (INTERFACES.md S2) — mock no longer emits `disclosure` SSE events for `navigation`.",
    "**D6 pending loosening**: Added in T-WEB-4 — `state.pending`, `mode_request` SSE events (`held|committed|expired|cancelled`), and `cancel_request` control action.",
    "**GET `/api/ledger` lease model**: Updated in T-WEB-4 (ADR-0006) — mock writes one receipt per off-car recipient per 30 s, plus `driver|mode`, `driver|mode-request`, and coalesced `guardian|refused|cloud:<n>` summaries.",
    "**SSE `crash`**: Contract allows optional `latency_us` and `e2e_latency_us`; mock includes placeholder mock values (38, 112).",
    "**POST `/api/control` request**: Contract defines 11 actions (including `cancel_request`); mock also accepts internal test helper `discover_demo`."
  ];

  for (const m of mismatches) {
    content += `- ${m}\n`;
  }

  fs.writeFileSync(resultsPath, content);
  console.log(`\nResults written to ${resultsPath}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});