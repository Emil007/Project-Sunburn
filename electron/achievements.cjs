// Passes achievements on to RecompLauncher ("Recomp Achievements", https://github.com/elripalda/RecompAchievements).
// The launcher starts the game with RL_SESSION set to a pipe (Windows) or socket (Linux, macOS); both sides
// send one JSON object per line. Written from the channel's documentation (docs/SPEC.md); the list of
// achievements is in recomplauncher.json. Without RL_SESSION nothing happens.
const net = require('node:net');

function connect(version, log = () => {}) {
  const session = process.env.RL_SESSION; let sock = null, up = false, quiet = false, closed = false; const waiting = []; const t0 = Date.now();
  const frame = () => Math.floor((Date.now() - t0) / 1000 * 60);
  const flush = () => { while (up && waiting.length) sock.write(waiting.shift()); };
  const send = (o) => { if (!session) return; waiting.push(JSON.stringify(o) + '\n'); flush(); };
  const open = () => {
    if (closed) return; let buf = '';
    const path = process.platform === 'win32' && !session.startsWith('\\\\.\\pipe\\') ? '\\\\.\\pipe\\' + session : session;
    sock = net.connect(path);
    sock.on('connect', () => { sock.write(JSON.stringify({ t: 'hello', sdk: 1, console: '', memory: false, version }) + '\n'); up = true; flush(); });
    sock.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { if (JSON.parse(l).t === 'quiet') quiet = true; } catch { /* not for us */ } } });
    sock.on('error', (e) => log('achievements: ' + e.message));
    sock.on('close', () => { up = false; if (!closed) setTimeout(open, 2000).unref?.(); });
  };
  if (session) open();
  return {
    /** from the page: { event } unlocked now, { earlier: [...] } unlocked in an earlier session, { casual: why } */
    handle(o) {
      if (o.event) send({ t: 'event', name: String(o.event), frame: frame() });
      for (const name of o.earlier || []) send({ t: 'event', name: String(name), frame: frame(), earlier: true });
      if (o.casual) send({ t: 'casual', reason: String(o.casual) });
      return { quiet: quiet && up };
    },
    close() { closed = true; sock?.end(); },
  };
}
module.exports = { connect };
