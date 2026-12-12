import assert from 'node:assert/strict';
import worker from '../worker.mjs';

const originalFetch = globalThis.fetch;

try {
  // 1. Incoming plain HTTP ACME challenge on apex domain.
  {
    const calls = [];
    const assetCalls = [];
    globalThis.fetch = async (req, init) => {
      calls.push({ req, init });
      return new Response('ok-http', { status: 200 });
    };
    const env = {
      ASSETS: {
        fetch: async (req) => {
          assetCalls.push(req);
          return new Response('asset', { status: 200 });
        },
      },
    };
    const res = await worker.fetch(
      new Request('http://vyasa.site/.well-known/acme-challenge/token-1?a=1', {
        headers: { 'x-test': '1' },
      }),
      env,
    );
    assert.equal(await res.text(), 'ok-http');
    assert.equal(calls.length, 1);
    assert.equal(assetCalls.length, 0);
    assert.equal(
      calls[0].req.url,
      'http://vyasa.site/.well-known/acme-challenge/token-1?a=1',
    );
    assert.equal(calls[0].req.headers.get('x-test'), '1');
    assert.deepEqual(calls[0].init, {
      cf: { resolveOverride: 'origin.vyasa.site', cacheTtl: 0 },
    });
  }

  // 2. Incoming HTTPS ACME challenge (e.g. Always Use HTTPS redirect) on www -> forced http:.
  {
    const calls = [];
    const assetCalls = [];
    globalThis.fetch = async (req, init) => {
      calls.push({ req, init });
      return new Response('ok-https-downgraded', { status: 200 });
    };
    const env = {
      ASSETS: {
        fetch: async (req) => {
          assetCalls.push(req);
          return new Response('asset', { status: 200 });
        },
      },
    };
    const res = await worker.fetch(
      new Request('https://www.vyasa.site/.well-known/acme-challenge/token-2'),
      env,
    );
    assert.equal(await res.text(), 'ok-https-downgraded');
    assert.equal(calls.length, 1);
    assert.equal(assetCalls.length, 0);
    assert.equal(
      calls[0].req.url,
      'http://www.vyasa.site/.well-known/acme-challenge/token-2',
    );
    assert.deepEqual(calls[0].init, {
      cf: { resolveOverride: 'origin.vyasa.site', cacheTtl: 0 },
    });
  }

  // 3. Regular site path falls through to static assets.
  {
    const calls = [];
    const assetCalls = [];
    globalThis.fetch = async (req, init) => {
      calls.push({ req, init });
      return new Response('unexpected', { status: 500 });
    };
    const env = {
      ASSETS: {
        fetch: async (req) => {
          assetCalls.push(req);
          return new Response('static-page', { status: 200 });
        },
      },
    };
    const res = await worker.fetch(
      new Request('https://vyasa.site/docs/getting-started'),
      env,
    );
    assert.equal(await res.text(), 'static-page');
    assert.equal(calls.length, 0);
    assert.equal(assetCalls.length, 1);
    assert.equal(assetCalls[0].url, 'https://vyasa.site/docs/getting-started');
  }

  // 4. Challenge prefix on an unrelated host goes to ASSETS, not origin.vyasa.site.
  {
    const calls = [];
    const assetCalls = [];
    globalThis.fetch = async (req, init) => {
      calls.push({ req, init });
      return new Response('unexpected', { status: 500 });
    };
    const env = {
      ASSETS: {
        fetch: async (req) => {
          assetCalls.push(req);
          return new Response('other-host', { status: 200 });
        },
      },
    };
    const res = await worker.fetch(
      new Request('http://other.example/.well-known/acme-challenge/token-3'),
      env,
    );
    assert.equal(await res.text(), 'other-host');
    assert.equal(calls.length, 0);
    assert.equal(assetCalls.length, 1);
  }

  // 5. Non-challenge .well-known path goes to ASSETS.
  {
    const calls = [];
    const assetCalls = [];
    globalThis.fetch = async (req, init) => {
      calls.push({ req, init });
      return new Response('unexpected', { status: 500 });
    };
    const env = {
      ASSETS: {
        fetch: async (req) => {
          assetCalls.push(req);
          return new Response('security-txt', { status: 200 });
        },
      },
    };
    const res = await worker.fetch(
      new Request('https://vyasa.site/.well-known/security.txt'),
      env,
    );
    assert.equal(await res.text(), 'security-txt');
    assert.equal(calls.length, 0);
    assert.equal(assetCalls.length, 1);
  }

  console.log('worker ACME forwarding tests passed (5 cases)');
} finally {
  globalThis.fetch = originalFetch;
}
