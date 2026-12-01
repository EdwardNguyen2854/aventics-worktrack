import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

/** OS-owned loopback lease: released even after a crash, before SQLite opens.
 * Hash collisions fail closed; no stale files or automatic lock stealing.
 */
export async function acquireDataRootLease(root:string) {
  const key=process.platform==='win32'?resolve(root).toLowerCase():resolve(root);
  const port=49152+createHash('sha256').update(key).digest().readUInt32BE(0)%16384;
  const lease=createServer(socket=>socket.destroy());
  await new Promise<void>((accept,reject)=>{
    lease.once('error',()=>reject(new Error(`DATA_ROOT ownership unavailable (loopback lease port ${port}). Another API may be using this data root, or its lease port is occupied. Do not start a second writer.`)));
    lease.listen({host:'127.0.0.1',port,exclusive:true},accept);
  });
  lease.unref();
  return lease;
}
