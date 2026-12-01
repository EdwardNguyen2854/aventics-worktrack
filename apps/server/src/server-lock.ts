import {createServer, connect, type Server} from 'node:net';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve, join} from 'node:path';
import {unlinkSync} from 'node:fs';

/** OS-owned writer lease, acquired before any SQLite file is opened.
 * Windows uses a named pipe, Linux an abstract socket and other POSIX systems a
 * socket file: all are exclusive, released by the OS after a crash, and unaffected
 * by ephemeral or excluded TCP port ranges. Hash collisions fail closed.
 */
function leaseTarget(root:string):string {
  const key=process.platform==='win32'?resolve(root).toLowerCase():resolve(root);
  const id=createHash('sha256').update(key).digest('hex').slice(0,32);
  if(process.platform==='win32')return `\\\\.\\pipe\\aventics-worktrack-${id}`;
  if(process.platform==='linux')return `\0aventics-worktrack-${id}`;
  return join(tmpdir(),`aventics-worktrack-${id}.sock`);
}

function ownershipError():Error {
  return new Error('DATA_ROOT ownership unavailable. Another API is already using this data root. Do not start a second writer.');
}

async function listen(target:string):Promise<Server> {
  return new Promise<Server>((accept,reject)=>{
    const lease=createServer(socket=>socket.destroy());
    lease.once('error',()=>reject(ownershipError()));
    lease.listen(target,()=>{
      lease.removeAllListeners('error');
      lease.on('error',()=>{});
      lease.unref();
      accept(lease);
    });
  });
}

/** A crashed process can leave a socket file behind; an unreachable path is stale. */
function socketIsStale(target:string):Promise<boolean> {
  return new Promise(resolveStale=>{
    const probe=connect(target);
    const finish=(stale:boolean)=>{probe.destroy();resolveStale(stale);};
    probe.once('connect',()=>finish(false));
    probe.once('error',error=>finish((error as NodeJS.ErrnoException).code!=='EACCES'));
    setTimeout(()=>finish(false),1000).unref();
  });
}

export async function acquireDataRootLease(root:string):Promise<Server> {
  const target=leaseTarget(root);
  try {
    return await listen(target);
  } catch(error) {
    if(process.platform==='win32'||process.platform==='linux'||!(await socketIsStale(target)))throw error;
    try{unlinkSync(target);}catch{}
    return await listen(target);
  }
}
