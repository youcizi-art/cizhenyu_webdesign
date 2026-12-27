import assert from 'node:assert/strict';
import { resolveMemberAuthOrigin } from './member-auth-origin.mjs';

assert.equal(resolveMemberAuthOrigin('', 'https://my.example.com/'), 'https://my.example.com');
assert.equal(
  resolveMemberAuthOrigin('https://cms.example.com', ''),
  'https://my.example.com',
);
assert.equal(
  resolveMemberAuthOrigin('https://my.example.com', ''),
  'https://my.example.com',
);
assert.equal(
  resolveMemberAuthOrigin('https://foo.workers.dev', ''),
  'https://foo.workers.dev',
);
assert.equal(resolveMemberAuthOrigin('', ''), '');

console.log('member-auth-origin.test.mjs ok');
