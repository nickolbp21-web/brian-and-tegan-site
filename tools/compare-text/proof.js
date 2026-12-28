'use strict';
// Work in Unicode scalar values. The byte count and locations describe strict UTF-8.
const TextProof = (() => {
  const bytes = 262144, lines = 2000;
  const enc = new TextEncoder();
  function decode(buffer) {
    let text;
    if (buffer.byteLength > bytes) throw Error('Choose a file of 256 KiB or less.');
    try {
      // Preserve the leading U+FEFF so it can be inspected separately.
      text = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(buffer);
    } catch {
      throw Error('This file is not valid UTF-8. Export plain text as UTF-8 or use the byte checker.');
    }
    return text;
  }
  function read(text) {
    if (text.length > bytes) throw Error('Use at most 256 KiB of UTF-8 text per side.');
    const binary = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
    if (binary.test(text)) throw Error('This looks like binary data or contains control bytes. Try the byte checker.');
    if (/[\uD800-\uDFFF]/u.test(text)) throw Error('There is an incomplete Unicode character here. Paste the full character again.');
    const n = enc.encode(text).length;
    if (n > bytes) throw Error('Use at most 256 KiB of UTF-8 text per side.');
    const bom = text.startsWith('\uFEFF');
    const body = bom ? text.slice(1) : text;
    const result = [], ends = {CRLF:0, LF:0, CR:0};
    const breaks = /\r\n|\r|\n/g;
    let at = 0, m;
    function append(s, eol) {
      if (result.length === lines) throw Error('Use at most 2,000 lines per side.');
      result.push({value:s, end:eol, num:result.length+1});
    }
    while ((m=breaks.exec(body)) !== null) {
      const end = m[0]==='\r\n' ? 'CRLF' : m[0]==='\r' ? 'CR' : 'LF';
      append(body.slice(at,m.index), end);
      ends[end]++;
      at=breaks.lastIndex;
    }
    if (at < body.length) append(body.slice(at), '');
    return {text, size:n, bom, ends, rows:result};
  }

  // Anchor on exact lines, ignoring their terminators. Match duplicates in reading
  // order, pair remaining runs, and keep each original line exactly once.
  function align(a,b) {
    const keys=new Map();
    function intern({value}) {
      if (!keys.has(value)) keys.set(value,keys.size);
      return keys.get(value);
    }
    const x=a.map(intern), y=b.map(intern);
    const n=x.length,m=y.length,w=m+1;
    const dp=new Uint16Array((n+1)*w);
    for (let i=n-1;i>=0;i--) {
      for (let j=m-1;j>=0;j--) {
        const k=i*w+j;
        dp[k]=x[i]===y[j] ? dp[k+w+1]+1 : Math.max(dp[k+w],dp[k+1]);
      }
    }
    const pairs=[];
    let i=0,j=0,p=0,q=0;
    function flush() {
      while(p<i || q<j) pairs.push([p<i ? a[p++] : null, q<j ? b[q++] : null]);
    }
    while (i<n && j<m) {
      if (x[i]===y[j]) {
        flush();
        pairs.push([a[i++],b[j++]]);
        p=i; q=j;
      } else if (dp[(i+1)*w+j]>=dp[i*w+j+1]) i++;
      else j++;
    }
    i=n; j=m; flush();
    return pairs;
  }

  function describe(pair) {
    const [a,b]=pair;
    let kind;
    if (!a) kind='added';
    else if (!b) kind='removed';
    else if (a.value===b.value) kind=a.end===b.end ? 'same' : 'ending';
    else if (a.value.replace(/[ \t]+$/,'')===b.value.replace(/[ \t]+$/,'')) kind='trailing';
    else if (a.value.normalize('NFC')===b.value.normalize('NFC')) kind='unicode';
    else if (a.value.replace(/[\s\u200B\u2060]/gu,'')===b.value.replace(/[\s\u200B\u2060]/gu,'')) kind='spacing';
    else kind='edited';
    return {a,b,kind};
  }
  function compare(a,b) {
    const pairs=align(a.rows,b.rows).map(describe);
    const tally={added:0,removed:0,edited:0,spacing:0,trailing:0,unicode:0,ending:0,same:0};
    for (const {kind} of pairs) tally[kind]++;
    const bom=a.bom!==b.bom;
    const changed=pairs.length-tally.same;
    const substantive=changed-tally.ending;
    const identical=a.text===b.text;
    const finalNewline=!!(a.rows.length && b.rows.length && !!a.rows.at(-1).end !== !!b.rows.at(-1).end);
    let title;
    if (identical) title='The texts match exactly.';
    else if (!changed) title='Only the leading byte order mark differs.';
    else if (!substantive && bom) title='Line endings and the byte order mark differ.';
    else if (!substantive && finalNewline && tally.ending===1) title='Only the final line break differs.';
    else if (!substantive) title='Only line endings differ.';
    else if (!bom && !tally.ending && substantive===tally.unicode && pairs.every(r=>r.a.end===r.b.end)) title='The Unicode spellings differ.';
    else if (!bom && !tally.ending && substantive===tally.trailing && pairs.every(r=>r.a.end===r.b.end)) title='Only trailing spaces or tabs differ.';
    else if (!bom && !tally.ending && substantive===tally.trailing+tally.spacing && pairs.every(r=>r.a.end===r.b.end)) title='Only spacing differs.';
    else title=substantive===1?'One line has different text.':substantive.toLocaleString('en-US')+' lines have different text.';
    return {a,b,pairs,tally,bom,changed,substantive,identical,finalNewline,title};
  }

  function split(a,b) {
    const x=Array.from(a), y=Array.from(b);
    let p=0,q=0;
    const n=Math.min(x.length,y.length);
    while (p<n && x[p]===y[p]) p++;
    while (q<n-p && x[x.length-1-q]===y[y.length-1-q]) q++;
    const side=items=>[items.slice(0,p).join(''),items.slice(p,items.length-q).join(''),items.slice(items.length-q).join('')];
    return [side(x),side(y)];
  }
  function first(a,b) {
    let i=0, position=1;
    while (i<a.length && i<b.length && a.codePointAt(i)===b.codePointAt(i)) {
      i+=a.codePointAt(i)>65535?2:1;
      position++;
    }
    if (i===a.length && i===b.length) return null;
    const one=s=>i===s.length ? null : String.fromCodePoint(s.codePointAt(i));
    return {position, a:one(a), b:one(b)};
  }
  return {bytes,lines,read,decode,align,compare,split,first};
})();
if (typeof module!=='undefined' && module.exports) module.exports=TextProof;
