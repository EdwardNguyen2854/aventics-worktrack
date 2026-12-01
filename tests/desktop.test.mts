import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {serverUrl} = createRequire(import.meta.url)('../desktop/server-url.cjs');
test('desktop accepts HTTPS origins and local HTTP only', () => {
  for (const url of ['https://worktrack.example', 'http://127.0.0.1:4177', 'http://localhost:4177', 'http://[::1]:4177']) {
    assert.equal(serverUrl(url).pathname, '/');
  }
  for (const url of ['http://worktrack.example', 'file:///etc/passwd', 'javascript:alert(1)',
    'https://user:password@worktrack.example', 'https://worktrack.example/path',
    'https://worktrack.example/?token=secret', 'https://worktrack.example/#fragment']) {
    assert.throws(() => serverUrl(url));
  }
});
