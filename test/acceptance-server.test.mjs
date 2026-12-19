import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {assertPortAvailable} from '../scripts/acceptance-server.mjs';
test('acceptance refuses an occupied port instead of testing an orphan from an earlier build',async()=>{
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 try{await assert.rejects(assertPortAvailable(port),/unavailable.*EADDRINUSE/);}finally{await new Promise(resolve=>server.close(resolve));}
 await assertPortAvailable(port);
});
