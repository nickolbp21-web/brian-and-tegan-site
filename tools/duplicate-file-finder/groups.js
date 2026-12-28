'use strict';
// A group stays together only while every byte read so far is equal.
// Work on one group at a time. Hold at most 16 MiB of file slices in a round.
const MiB = 1024 * 1024;

function compareBytes(a, b) {
  const first = a.block, second = b.block;
  for (let i = 0; i < first.length; i++) {
    if (first[i] !== second[i]) return first[i] - second[i];
  }
  return 0;
}

async function partition(files, report) {
  const bySize = new Map();
  let total = 0, done = 0, read = 0, lastUpdate = -100;
  const empty = [], single = [], matches = [], work = [];
  if (files.length < 2 || files.length > 1000) throw new Error('limit');
  files.forEach((f, id) => {
    total += f.size;
    if (!Number.isSafeInteger(f.size) || f.size < 0 || total > 4 * 1024 * MiB) throw new Error('limit');
    if (!f.size) {empty.push(id);return;}
    if (!bySize.has(f.size)) bySize.set(f.size, []);
    bySize.get(f.size).push(id);
  });
  const notify = force => {
    const stamp = performance.now();
    if (force || stamp - lastUpdate >= 120) {
      report({kind:'progress', done, read, total});
      lastUpdate = stamp;
    }
  };
  function enqueue(ids, start) {
    const size = files[ids[0]].size;
    if (ids.length === 1) {
      // A different length or an earlier byte rules out all other files.
      done += size - start;
      single.push(ids[0]);
    } else if (start === size) {
      matches.push(ids.sort((a,b)=>a-b));
    } else {
      work.push({ids, start, size});
    }
  }
  for (const ids of bySize.values()) enqueue(ids, 0);
  notify(true);
  while (work.length) {
    const {ids,start,size} = work.pop();
    const length = Math.min(size-start, MiB, Math.floor(16*MiB/ids.length));
    const end = start+length;
    const blocks = [];
    for (let j = 0; j < ids.length; j += 12) {
      const slice = ids.slice(j, j+12);
      const batch = await Promise.all(slice.map(async id => {
        try {
          const block = new Uint8Array(await files[id].slice(start,end).arrayBuffer());
          if (block.length !== length) throw new Error('short read');
          return {id,block};
        } catch {
          const error = new Error('read');
          error.item = id;
          throw error;
        }
      }));
      blocks.push(...batch);
      read += length*slice.length;
      done += length*slice.length;
      notify(false);
    }
    blocks.sort(compareBytes);
    for (let j = 0; j < blocks.length;) {
      const startIndex = j++;
      while (j < blocks.length && !compareBytes(blocks[startIndex],blocks[j])) j++;
      enqueue(blocks.slice(startIndex,j).map(r=>r.id),end);
    }
  }
  if (done !== total) throw new Error('incomplete');
  matches.sort((a,b)=>a[0]-b[0]);
  single.sort((a,b)=>a-b);
  return {kind:'result',matches,single,empty,read,total};
}

self.onmessage = async event => {
  try {
    const result = await partition(event.data, v=>self.postMessage(v));
    self.postMessage(result);
  } catch (error) {
    self.postMessage({kind:'failed', item:Number.isInteger(error.item) ? error.item : null});
  }
};
