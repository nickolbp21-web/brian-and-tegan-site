'use strict';
(() => {
  const get = id => document.getElementById(id);
  const inputs = [get('file0'), get('file1')];
  const slots = [get('slot0'), get('slot1')];
  const run = get('compare');
  const stop = get('stop');
  const clear = get('clear');
  const demo = get('sample');
  const progress = get('progress');
  const chunkSize = 1024 * 1024;
  const count = n => n.toLocaleString('en-US');
  const bytes = n => count(n) + (n === 1 ? ' byte' : ' bytes');
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  const hex = n => '0x' + n.toString(16).padStart(2, '0').toUpperCase();
  const chosen = [null, null];
  let revision = 0;
  let sample = false;
  let difference = null;

  function message(state, title, text) {
    get('verdict').dataset.state = state;
    get('result').textContent = title;
    get('detail').textContent = text;
  }

  function controls(busy) {
    run.disabled = busy || !chosen.every(Boolean);
    stop.hidden = !busy;
    progress.hidden = !busy;
    clear.disabled = !chosen.some(Boolean) && !busy;
  }

  function resetResult() {
    revision++;
    difference = null;
    get('example').hidden = true;
    get('peek').hidden = true;
    get('show').textContent = 'Show the two bytes';
    get('show').setAttribute('aria-expanded', 'false');
    get('values').hidden = true;
    get('values').textContent = '';
    progress.value = 0;
    controls(false);
  }

  function choose(a, b, example = false) {
    chosen[0] = a;
    chosen[1] = b;
    sample = example;
    inputs.forEach((input, i) => {
      // Hold just the selection, so choosing the same path again still fires a change.
      input.value = '';
      const f = chosen[i];
      slots[i].classList.toggle('has-file', !!f);
      get('name' + i).textContent = f ? f.name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '�') : 'No file selected';
      get('size' + i).textContent = f ? (sample ? 'Sample · ' : '') + bytes(f.size) : '';
    });
    resetResult();
    const help = a && b ? 'Check that the files come from the two locations you want to compare.'
      : a || b ? 'Choose file ' + (a ? 'B' : 'A') + ' to compare it with your selection.'
      : 'Choose two files above or drop them here together.';
    message('ready', '', help);
  }

  function replace(i, f) {
    // Selecting a personal file always clears both example files.
    const next = sample ? [null, null] : [...chosen];
    next[i] = f;
    choose(...next);
  }

  async function compare() {
    if (run.disabled) return;
    const [a, b] = chosen;
    resetResult();
    const id = revision;
    if (!Number.isSafeInteger(a.size) || !Number.isSafeInteger(b.size)) {
      message('error', 'Size unavailable', 'The browser can’t report these sizes precisely. Use a local file comparison program.');
      return;
    }
    if (a.size !== b.size) {
      const delta = Math.abs(a.size - b.size);
      message('different', 'Different sizes', 'File ' + (a.size > b.size ? 'A' : 'B') + ' is larger by ' + bytes(delta) + '. The contents can’t be identical. No further reading was needed.');
      return;
    }
    controls(true);
    progress.max = Math.max(1, a.size);
    message('working', 'Comparing files…', 'Keep both copies available until the check finishes.');
    let start = 0;
    let yielded = performance.now();
    try {
      do {
        const end = Math.min(start + chunkSize, a.size);
        const [left, right] = await Promise.all([a, b].map(f => f.slice(start, end).arrayBuffer()));
        if (id !== revision) return;
        if (left.byteLength !== end - start || right.byteLength !== end - start) throw new Error('Incomplete block');
        if (!a.size) {
          message('empty', 'Both files are empty', 'Each reports zero bytes. There is no content to verify. Check the originals if you expected data.');
          return;
        }
        const x = new Uint8Array(left);
        const y = new Uint8Array(right);
        for (let j = 0; j < x.length; j++) {
          if (x[j] === y[j]) continue;
          const offset = start + j;
          message('different', 'First difference at byte ' + count(offset + 1),
            'Both files contain ' + bytes(a.size) + '. The first mismatch is at offset ' + count(offset) + ' when counting from zero.');
          if (sample) {
            get('example').hidden = false;
          } else {
            difference = [x[j], y[j]];
            get('peek').hidden = false;
          }
          return;
        }
        start = end;
        progress.value = end;
        // Allow the browser to paint and to handle Stop even with very fast local reads.
        if (performance.now() - yielded > 24) {
          await pause();
          if (id !== revision) return;
          yielded = performance.now();
        }
      } while (start < a.size);
      message('same', 'Identical contents', 'Compared ' + bytes(start) + ' in each file. Every byte matched. Make sure you picked two separate copies.');
    } catch {
      if (id === revision) message('error', 'Check incomplete', 'Couldn’t finish reading both files. Select two local files again, check access and leave them unchanged during the comparison.');
    } finally {
      if (id === revision) controls(false);
    }
  }

  inputs.forEach((input, i) => {
    input.addEventListener('change', () => {
      if (input.files.length === 1) replace(i, input.files[0]);
    });
  });

  demo.addEventListener('click', () => {
    const caption = name => new File(['file,person\r\n020.jpg,' + name + '\r\n'], 'Labels.csv', {type:'text/csv'});
    choose(caption('Nora'), caption('Cora'), true);
    compare();
  });
  run.addEventListener('click', compare);
  stop.addEventListener('click', () => {
    resetResult();
    message('stopped', 'Stopped', 'The comparison is incomplete. Choose Compare files to start over.');
    run.focus({preventScroll:true});
  });
  clear.addEventListener('click', () => {
    choose(null, null);
    inputs[0].focus({preventScroll:true});
  });
  get('show').addEventListener('click', () => {
    if (!difference) return;
    const reveal = get('values').hidden;
    get('values').textContent = reveal ? 'File A has ' + hex(difference[0]) + '. File B has ' + hex(difference[1]) + '. Values are hexadecimal.' : '';
    get('values').hidden = !reveal;
    get('show').setAttribute('aria-expanded', String(reveal));
    get('show').textContent = reveal ? 'Hide the two bytes' : 'Show the two bytes';
  });

  const dragEnd = () => slots.forEach(s => s.classList.remove('over'));
  document.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    slots.forEach(slot => slot.classList.toggle('over', slot.contains(event.target)));
  });
  document.addEventListener('dragleave', dragEnd);
  document.addEventListener('drop', event => {
    event.preventDefault();
    dragEnd();
    const files = [...event.dataTransfer.files];
    const folder = [...event.dataTransfer.items].some(item => item.webkitGetAsEntry?.()?.isDirectory);
    if (files.length < 1 || files.length > 2 || folder) {
      resetResult();
      message('error', 'Selection unchanged', 'Drop two individual files together, or drop one file over A or B. Folders can’t be compared here.');
      return;
    }
    if (files.length === 2) choose(...files);
    else {
      const over = slots.findIndex(slot => slot.contains(event.target));
      replace(over >= 0 ? over : sample || !chosen[0] ? 0 : 1, files[0]);
    }
  });
  choose(null, null);
  get('interactive').hidden=false;get('interactive').removeAttribute('inert');
})();
