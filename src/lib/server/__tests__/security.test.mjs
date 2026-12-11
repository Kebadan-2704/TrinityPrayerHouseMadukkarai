import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(tsCandidate)) {
        return nextResolve(pathToFileURL(tsCandidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { isValidEmail } = await import('../../emailValidation.ts');
const { serializeJsonLd } = await import('../../jsonLd.ts');
const { cleanSuggestionText, normalizeChatQuery, safeMarkdownUrlTransform } = await import('../../chatbotUtils.ts');
const { validateContactInput, validatePushSubscription } = await import('../validation.ts');
const { verifySameOrigin } = await import('../origin.ts');
const { getClientIpHash } = await import('../rateLimit.ts');
const { readBoundedJson } = await import('../request.ts');
const { isValidYouTubeVideoId } = await import('../../sermons.ts');
const { buildServerChatPrompt } = await import('../chatPrompt.ts');

describe('Security & Photo Audit Remediation', () => {
  it('blocks ReDoS on pathological email strings in <20ms (#7)', () => {
    const start = performance.now();
    const evil = 'a@' + 'a.'.repeat(50000) + '!';
    assert.equal(isValidEmail(evil), false);
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 20, `Expected <20ms, took ${elapsed.toFixed(2)}ms`);
  });

  it('rejects oversized fields without silent truncation (#2)', () => {
    const longEmail = `${'a'.repeat(245)}@example.com`;
    const res = validateContactInput({
      firstName: 'John',
      email: longEmail,
      message: 'Hello',
    });
    assert.equal(res.ok, false);

    const longEndpoint = `https://push.example.com/${'a'.repeat(2050)}`;
    const pushRes = validatePushSubscription({
      endpoint: longEndpoint,
      keys: { p256dh: 'abc123', auth: 'xyz123' },
    });
    assert.equal(pushRes.ok, false);
  });

  it('rejects prototype pollution keys in parsed JSON (#16)', () => {
    const polluted = JSON.parse(
      '{"__proto__":{"polluted":true},"firstName":"John","email":"john@example.com","message":"Hello"}'
    );
    const res = validateContactInput(polluted);
    assert.equal(res.ok, false);

    const ctorPolluted = JSON.parse(
      '{"constructor":{"prototype":{"admin":true}},"endpoint":"https://push.example.com/a","keys":{"p256dh":"abc","auth":"def"}}'
    );
    const pushRes = validatePushSubscription(ctorPolluted);
    assert.equal(pushRes.ok, false);
  });

  it('prevents Unicode homoglyph email bypass and preserves Tamil/Hindi chatbot cache keys (#20)', () => {
    assert.equal(isValidEmail('admin@trinitypr\u0430yerhouse.com'), false);

    const taKey = normalizeChatQuery('ஞாயிறு ஆராதனை நேரம் என்ன?');
    const hiKey = normalizeChatQuery('रविवार की आराधना का समय क्या है?');
    assert.ok(taKey.length > 5);
    assert.ok(hiKey.length > 5);
    assert.notEqual(taKey, hiKey);

    assert.equal(cleanSuggestionText('⛪ Service times'), 'Service times');
  });

  it('escapes </script> breakouts in JSON-LD and restricts markdown links (#17)', () => {
    const serialized = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
    assert.equal(serialized.includes('</script>'), false);
    assert.ok(serialized.includes('\\u003c/script\\u003e'));

    assert.equal(safeMarkdownUrlTransform('javascript:alert(1)'), '');
    assert.equal(
      safeMarkdownUrlTransform('https://trinityprayerhouse.com/sermons'),
      'https://trinityprayerhouse.com/sermons'
    );
  });

  it('ignores spoofable x-forwarded-host and x-forwarded-for outside trusted proxy (#10, #11)', () => {
    const reqSpoofHost = new Request('https://trinityprayerhouse.com/api/contact', {
      method: 'POST',
      headers: {
        host: 'trinityprayerhouse.com',
        'x-forwarded-host': 'evil.example.com',
        origin: 'https://evil.example.com',
        'sec-fetch-site': 'same-origin',
      },
    });
    assert.equal(verifySameOrigin(reqSpoofHost), false);

    const reqValid = new Request('https://trinityprayerhouse.com/api/contact', {
      method: 'POST',
      headers: {
        host: 'trinityprayerhouse.com',
        origin: 'https://trinityprayerhouse.com',
        'sec-fetch-site': 'same-origin',
      },
    });
    assert.equal(verifySameOrigin(reqValid), true);

    const reqIp1 = new Request('https://localhost/api/contact', {
      headers: { 'x-forwarded-for': '1.2.3.4', 'user-agent': 'TestUA', 'accept-language': 'en' },
    });
    const reqIp2 = new Request('https://localhost/api/contact', {
      headers: { 'x-forwarded-for': '9.9.9.9', 'user-agent': 'TestUA', 'accept-language': 'en' },
    });
    assert.equal(getClientIpHash(reqIp1), getClientIpHash(reqIp2));

    const vercelIp1 = new Request('https://trinityprayerhouse.com/api/contact', {
      headers: { 'x-vercel-forwarded-for': '203.0.113.10' },
    });
    const vercelIp2 = new Request('https://trinityprayerhouse.com/api/contact', {
      headers: { 'x-vercel-forwarded-for': '203.0.113.11' },
    });
    assert.notEqual(getClientIpHash(vercelIp1), getClientIpHash(vercelIp2));
  });

  it('rejects oversized request JSON payloads and non-JSON content types (#1, #9)', async () => {
    const bigReq = new Request('https://trinityprayerhouse.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName: 'A', email: 'a@b.com', message: 'x'.repeat(20000) }),
    });
    const outcome = await readBoundedJson(bigReq, 16 * 1024);
    assert.equal(outcome.ok, false);
    if (!outcome.ok) assert.equal(outcome.status, 413);

    const formReq = new Request('https://trinityprayerhouse.com/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ firstName: 'A', email: 'a@b.com', message: 'Hi' }),
    });
    const formOutcome = await readBoundedJson(formReq, 16 * 1024);
    assert.equal(formOutcome.ok, false);
    if (!formOutcome.ok) assert.equal(formOutcome.status, 415);
  });

  it('validates YouTube video IDs strictly and constructs bounded server chat prompts', () => {
    assert.equal(isValidYouTubeVideoId('dngkoXyTIFU'), true);
    assert.equal(isValidYouTubeVideoId('../evil?x=1'), false);
    assert.equal(isValidYouTubeVideoId('<script>'), false);

    const prompt = buildServerChatPrompt('Sunday service time?', [
      { role: 'user', text: 'Hello' },
      { role: 'bot', text: 'Welcome to Trinity Prayer House!' },
    ]);
    assert.ok(prompt.includes('Trinity Bot for Trinity Prayer House Madukkarai'));
    assert.ok(prompt.includes('User: Sunday service time?'));
  });
});
