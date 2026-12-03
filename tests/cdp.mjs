// Minimal CDP driver for headless Chromium. Usage: import { open } from './cdp.mjs'
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open() {
  const dir = mkdtempSync(join(tmpdir(), 'gd-chrome-'));
  const proc = spawn('chromium', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu', '--window-size=900,1100', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id; pending.set(i, (msg) => msg.error ? reject(new Error(method + ': ' + msg.error.message)) : resolve(msg.result));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send('Page.enable'); await send('Runtime.enable');
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const goto = async (url) => { events.length = 0; await send('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (events.some((e) => e.method === 'Page.loadEventFired')) break; } await sleep(150); };
  const key = async (k, opts = {}) => {
    const map = { Enter: { code: 'Enter', vk: 13, text: '\r' }, ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowRight: { code: 'ArrowRight', vk: 39 }, Escape: { code: 'Escape', vk: 27 } };
    const m = map[k] || { code: 'Key' + k.toUpperCase(), vk: k.toUpperCase().charCodeAt(0), text: k };
    await send('Input.dispatchKeyEvent', { type: m.text ? 'keyDown' : 'rawKeyDown', key: k, code: m.code, windowsVirtualKeyCode: m.vk, text: m.text, autoRepeat: !!opts.repeat });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: m.code, windowsVirtualKeyCode: m.vk });
  };
  const insertText = (text) => send('Input.insertText', { text });
  const exceptions = () => events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
  const close = () => { try { ws.close(); } catch {} proc.kill('SIGKILL'); };
  return { send, evaluate, goto, key, insertText, exceptions, close, sleep };
}
