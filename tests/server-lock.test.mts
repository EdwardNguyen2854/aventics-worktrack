import test from 'node:test';
import assert from 'node:assert/strict';
import {acquireDataRootLease} from '../apps/server/src/server-lock.ts';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('a second API cannot acquire the same DATA_ROOT lease',async()=>{
  const root=join(tmpdir(),`worktrack-lease-${process.pid}`);
  const first=await acquireDataRootLease(root);
  try {
    await assert.rejects(acquireDataRootLease(root),/ownership unavailable/);
  } finally {
    await new Promise<void>(resolve=>first.close(()=>resolve()));
  }
  const next=await acquireDataRootLease(root);
  await new Promise<void>(resolve=>next.close(()=>resolve()));
});
