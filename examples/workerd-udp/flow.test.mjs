import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runUdpFlow } from './flow.ts';

const initial = new Uint8Array(1200);
initial[0] = 0xc0;

function socket(chunks, write) {
  return {
    protocol: 'udp',
    opened: Promise.resolve({ localAddress: '[::1]:9443', remoteAddress: '[2001:0db8::2]:4567' }),
    readable: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
    writable: new WritableStream({ write }),
  };
}

function echo(transport) {
  return {
    async listen(port, host) {
      assert.equal(port, 9443);
      assert.equal(host, '::1');
      transport.onMessage((data, peer) => {
        assert.equal(peer, '[2001:db8::2]:4567');
        transport.send(data, peer);
      });
    },
    close: transport.close,
  };
}

test('ignore empty and short Initials, preserve packet boundaries, and release both locks on EOF', async () => {
  const short = Uint8Array.of(0x40, 42);
  const writes = [];
  const flow = socket([short, initial, new Uint8Array(), short], async packet => {
    await new Promise(resolve => setTimeout(resolve, 1));
    writes.push(packet);
  });
  await runUdpFlow(flow, echo);
  assert.deepEqual(writes, [initial, short]);
  assert.ok(!flow.readable.locked && !flow.writable.locked);
});

test('reject TCP and missing peer metadata before allocating a server', async () => {
  const flow = socket([], assert.fail);
  await assert.rejects(runUdpFlow({ ...flow, protocol: 'tcp' }, assert.fail), /Expected UDP/);
  flow.opened = Promise.resolve({ localAddress: '192.0.2.1:9443' });
  await assert.rejects(runUdpFlow(flow, assert.fail), /metadata/);
});

test('never send to a different peer', async () => {
  const flow = socket([initial], assert.fail);
  await assert.rejects(runUdpFlow(flow, transport => ({
    async listen() {
      transport.onMessage(data => transport.send(data, '[2001:db8::2]:4568'));
    },
    close: transport.close,
  })), /outside the inbound UDP flow/);
});

test('bound a burst to 64 pending writes and accept later datagrams', async () => {
  const writes = [];
  const flow = socket([initial, Uint8Array.of(0x40)], packet => { writes.push(packet[0]); });
  await runUdpFlow(flow, transport => ({
    async listen() {
      transport.onMessage((data, peer) => {
        const burst = data === initial ? 80 : 1;
        for (let i = 0; i < burst; i++) transport.send(data, peer);
      });
    },
    close: transport.close,
  }));
  assert.deepEqual(writes, [...Array(64).fill(0xc0), 0x40]);
});

test('a failed timer write wakes a pending read and closes the server', async () => {
  const flow = socket([], () => { throw new Error('UDP write failed'); });
  flow.readable = new ReadableStream({ start(controller) { controller.enqueue(initial); } });
  let closed = 0;
  await assert.rejects(runUdpFlow(flow, transport => ({
    async listen() {
      transport.onMessage((data, peer) => { setTimeout(() => transport.send(data, peer), 5); });
    },
    async close() { closed++; await transport.close(); },
  })), /UDP write failed/);
  assert.equal(closed, 1);
  assert.ok(!flow.readable.locked && !flow.writable.locked);
});
