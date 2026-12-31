// No external traffic. One-use SMTP capture bound to an ephemeral loopback port.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:net');
const { once } = require('node:events');
const { MailsService } = require('../utilities/mails/src/lib/mails.service.ts');
test('les deux flux SMTP de préproduction aboutissent à la capture locale', async () => {
  const messages = [];
  const server = createServer((socket) => {
    socket.setEncoding('utf8');
    socket.write('220 test.local ESMTP\r\n');
    let buffer = '',
      message = null;
    socket.on('data', (data) => {
      buffer += data;
      while (buffer.includes('\r\n')) {
        const end = buffer.indexOf('\r\n');
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (message !== null) {
          if (line !== '.') {
            message += line + '\n';
            continue;
          }
          messages.push(message);
          message = null;
        } else if (line === 'DATA') {
          message = '';
          socket.write('354 End with dot\r\n');
          continue;
        } else if (line === 'QUIT') {
          socket.end('221 bye\r\n');
          return;
        }
        socket.write('250 OK\r\n');
      }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    process.env.RISK_MGT_STAGE = 'preproduction';
    process.env.PREPROD_SMTP_PORT = String(server.address().port);
    const mail = new MailsService(null, null, null, null);
    await mail.sendBillingNotification(
      'client@example.test',
      'Test',
      'Facture',
      'abc',
    );
    await mail.sendEmailToken({
      fromEmail: 'app@example.test',
      toEmail: 'client@example.test',
      subjectEmail: 'Recette',
      textEmail: 'Validation',
      htmlEmail: '<p>Validation</p>',
    });
    assert.equal(messages.length, 2);
    assert.match(messages[0], /billing-abc@example.test/);
    assert.match(messages[1], /Subject: Recette/);
    process.env.PREPROD_SMTP_PORT = '';
    await assert.rejects(
      mail.sendBillingNotification(
        'client@example.test',
        'Test',
        'Test',
        'abc',
      ),
      /PREPROD_SMTP_PORT/,
    );
  } finally {
    server.close();
  }
});

test('Stripe Test — le webhook vérifie la signature HTTP avant toute lecture', async () => {
  const Stripe = require('stripe');
  const { Test } = require('@nestjs/testing');
  const { PaymentWebhook } = require('./src/lib/payment-worker.ts');
  const { PrismaClientService } = require('@db/prisma-client');
  const db = {
    orm: {
      billing: {
        PaymentAttempt: {
          where() {
            throw new Error('Lecture inattendue');
          },
        },
      },
    },
  };
  const ref = await Test.createTestingModule({
    controllers: [PaymentWebhook],
    providers: [{ provide: PrismaClientService, useValue: { db } }],
  }).compile();
  ref.get(PaymentWebhook).prisma = { db };
  const app = ref.createNestApplication({ rawBody: true });
  app.setGlobalPrefix('api');
  process.env.NODE_ENV = 'test';
  process.env.BILLING_PAYMENT_MODE = 'STRIPE_TEST';
  process.env.STRIPE_TEST_SECRET_KEY = 'sk_test_fake';
  process.env.STRIPE_TEST_WEBHOOK_SECRET = 'whsec_fake';
  try {
    await app.listen(0, '127.0.0.1');
    const sdk = new Stripe(process.env.STRIPE_TEST_SECRET_KEY);
    const payload = JSON.stringify(
      {
        id: 'evt_fixture',
        livemode: false,
        type: 'checkout.session.completed',
        data: { object: { metadata: {} } },
      },
      null,
      2,
    );
    const signature = sdk.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_TEST_WEBHOOK_SECRET,
    });
    const address = (await app.getUrl()) + '/api/billing/stripe-test/webhook';
    const post = (body) =>
      fetch(address, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature': signature,
        },
        body,
      });
    assert.equal((await post(payload + ' ')).status, 400);
    assert.equal((await post(payload)).status, 200);
  } finally {
    await app.close();
  }
});
