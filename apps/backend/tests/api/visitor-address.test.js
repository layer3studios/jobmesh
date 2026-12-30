// Rate limits count real visitors. supertest connects from this machine, exactly as
// nginx does, so the X-Forwarded-For set here is what nginx would send.
import '../_helpers/test-db.js'; // MUST be first: sets env before env.js loads
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import { closeTestDb } from '../_helpers/test-db.js';
import { registerRoutes } from '../../src/register-routes.js';

const app = express();
registerRoutes(app);
after(async () => { await closeTestDb(); });

/** req.ip as the app sees it for a connection from `remoteAddress`. */
function readIp(remoteAddress, forwardedFor) {
  const req = Object.create(app.request);
  return Object.assign(req, {
    app, socket: { remoteAddress }, connection: { remoteAddress },
    headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
  }).ip;
}

test('behind nginx the visitor is the address nginx added', () => {
  for (const nginx of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) {
    assert.equal(readIp(nginx, '203.0.113.5'), '203.0.113.5');
    assert.equal(readIp(nginx, '2001:db8::5'), '2001:db8::5');
  }
});

test('an address the visitor made up is ignored, whatever it claims', () => {
  for (const faked of ['198.51.100.1', '127.0.0.1', '10.0.0.1', '::1', 'nonsense', '198.51.100.1, 127.0.0.1']) {
    assert.equal(readIp('127.0.0.1', `${faked}, 203.0.113.5`), '203.0.113.5', faked);
  }
});

test('a visitor who reaches the port without nginx cannot name another address', () => {
  assert.equal(readIp('203.0.113.9', '198.51.100.1'), '203.0.113.9');
  assert.equal(readIp('10.0.0.8', '198.51.100.1'), '10.0.0.8');
});

test('a real limit: each visitor has their own, and a faked header gives no new one', async () => {
  const book = (forwardedFor) => request(app).post('/api/public/interviews/no-such-token/book')
    .set('X-Forwarded-For', forwardedFor).send({ slotIndex: 0 });
  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.notEqual((await book('203.0.113.5')).status, 429);
  }
  assert.equal((await book('203.0.113.5')).status, 429);
  assert.equal((await book('198.51.100.1, 203.0.113.5')).status, 429);
  assert.equal((await book('127.0.0.1, 203.0.113.5')).status, 429);
  assert.notEqual((await book('203.0.113.6')).status, 429);
});
