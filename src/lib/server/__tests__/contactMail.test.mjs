import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return { url: 'data:text/javascript,', shortCircuit: true };
    }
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

const {
  resolveContactMailConfig,
  buildContactMailPayload,
  sendContactEmail,
} = await import('../contactMail.ts');

const sampleInput = {
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@example.com',
  phone: '+91 9876543210',
  message: 'Hello <team> & friends!\nPlease pray for us.',
};

describe('Contact Mail Delivery', () => {
  it('normalizes quoted env values, collapses app password spaces, and supports CONTACT_TO_EMAIL', () => {
    const config = resolveContactMailConfig({
      GMAIL_USER: ' "church@gmail.com"\n',
      GMAIL_APP_PASSWORD: " 'abcd efgh ijkl mnop' ",
      CONTACT_TO_EMAIL: 'inbox@example.com',
    });

    assert.deepEqual(config, {
      gmailUser: 'church@gmail.com',
      gmailAppPassword: 'abcdefghijklmnop',
      recipientEmail: 'inbox@example.com',
    });
  });

  it('defaults recipient to GMAIL_USER and rejects missing or malformed emails', () => {
    const fallback = resolveContactMailConfig({
      GMAIL_USER: 'church@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    });
    assert.equal(fallback?.recipientEmail, 'church@gmail.com');

    assert.equal(resolveContactMailConfig({ GMAIL_USER: 'church@gmail.com' }), null);
    assert.equal(
      resolveContactMailConfig({ GMAIL_USER: 'not-an-email', GMAIL_APP_PASSWORD: 'secret' }),
      null
    );
    assert.equal(
      resolveContactMailConfig({
        GMAIL_USER: 'church@gmail.com',
        GMAIL_APP_PASSWORD: 'secret',
        CONTACT_TO_EMAIL: 'bad-recipient',
      }),
      null
    );
  });

  it('escapes HTML, strips header newlines, and provides plain-text fallback', () => {
    const config = {
      gmailUser: 'church@gmail.com',
      gmailAppPassword: 'abcdefghijklmnop',
      recipientEmail: 'church@gmail.com',
    };
    const payload = buildContactMailPayload(config, {
      ...sampleInput,
      firstName: 'Evil\r\nBcc: victim@example.com',
      email: 'sender@example.com\r\nCc: bad@example.com',
    });

    assert.equal(payload.subject.includes('\r'), false);
    assert.equal(payload.subject.includes('\n'), false);
    assert.equal(payload.replyTo.includes('\r'), false);
    assert.equal(payload.replyTo.includes('\n'), false);
    assert.ok(payload.html.includes('Hello &lt;team&gt; &amp; friends!'));
    assert.ok(payload.text.includes('Hello <team> & friends!'));
    assert.ok(payload.text.includes('Phone: +91 9876543210'));
  });

  it('returns 503 MAIL_NOT_CONFIGURED when credentials are missing', async () => {
    const result = await sendContactEmail(sampleInput, { env: {} });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 503);
      assert.equal(result.code, 'MAIL_NOT_CONFIGURED');
    }
  });

  it('returns 502 when SMTP rejects recipients or throws an error', async () => {
    const env = {
      GMAIL_USER: 'church@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    };

    const rejectedOutcome = await sendContactEmail(sampleInput, {
      env,
      createTransport: () => ({
        async sendMail() {
          return { accepted: [], rejected: ['church@gmail.com'] };
        },
      }),
    });
    assert.equal(rejectedOutcome.ok, false);
    if (!rejectedOutcome.ok) {
      assert.equal(rejectedOutcome.status, 502);
      assert.equal(rejectedOutcome.code, 'MAIL_REJECTED');
    }

    const errorOutcome = await sendContactEmail(sampleInput, {
      env,
      createTransport: () => ({
        async sendMail() {
          const err = new Error('Invalid login');
          err.code = 'EAUTH';
          err.responseCode = 535;
          throw err;
        },
      }),
    });
    assert.equal(errorOutcome.ok, false);
    if (!errorOutcome.ok) {
      assert.equal(errorOutcome.status, 502);
      assert.equal(errorOutcome.code, 'EAUTH');
    }
  });

  it('returns ok: true with messageId when SMTP accepts recipient', async () => {
    let capturedPayload = null;
    const outcome = await sendContactEmail(sampleInput, {
      env: {
        GMAIL_USER: 'church@gmail.com',
        GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
      },
      createTransport: () => ({
        async sendMail(payload) {
          capturedPayload = payload;
          return { accepted: ['church@gmail.com'], rejected: [], messageId: '<msg-1@gmail.com>' };
        },
      }),
    });

    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.messageId, '<msg-1@gmail.com>');
    }
    assert.equal(capturedPayload?.to, 'church@gmail.com');
  });
});
