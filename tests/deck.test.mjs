import { open } from './cdp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const SRC = new URL('../deck.html', import.meta.url).pathname;
const html = readFileSync(SRC, 'utf8');
import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; const here = mkdtempSync(tmpdir() + '/grill-deck-test-');
const fixtureRe = /(<script id="round" type="application\/json">)([\s\S]*?)(<\/script>)/;
const variant = (name, json) => { const p = `${here}/${name}.html`; writeFileSync(p, html.replace(fixtureRe, (_, a, b, c) => a + json + c)); return 'file://' + p; };
const b = await open();
let fails = 0;
const ok = (name, cond, detail) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (detail !== undefined ? '  ' + JSON.stringify(detail) : '')); if (!cond) fails++; };
const P = () => b.evaluate('JSON.parse(JSON.stringify(window.__grill.peek()))');
const done = (p) => p.ans.map((a) => (a.done ? (a.how === 'bulk' ? 'B' : 'Y') : '.')).join('');
const fresh = () => b.goto('file://' + SRC);
const click = (sel) => b.evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);

await fresh();
await b.key('Enter'); for (let i = 0; i < 15; i++) await b.key('Enter', { repeat: true });
let p = await P(); ok('held Enter accepts one card only', done(p) === 'Y...............', done(p));

await fresh();
await b.evaluate('window.__grill.openBulk()'); p = await P();
ok('YOLO opens a list', p.view === 'bulk');
const listed = await b.evaluate('[...document.querySelectorAll("[data-bulk]")].map(x=>+x.dataset.bulk)');
ok('list holds only safe cards', listed.every((i) => ['mario-fallback','disabled-routines','crm-guidance','stale-data'].includes(p.ids[i])) && listed.length === 4, listed);
await b.key('Enter'); for (let i = 0; i < 5; i++) await b.key('Enter', { repeat: true });
p = await P(); ok('Enter does nothing while the list is open', done(p).replace(/\./g, '') === '', done(p));
ok('nothing is ticked to begin with and the hold is disabled', (await b.evaluate('document.querySelectorAll("[data-bulk]:checked").length')) === 0 && (await b.evaluate('document.getElementById("holdb").disabled')) === true);
await b.evaluate('window.__grill.confirmBulk()'); p = await P();
ok('confirming with nothing ticked accepts nothing', done(p).replace(/\./g, '') === '', done(p));
await b.evaluate('window.__grill.openBulk()');
await b.evaluate('document.querySelector("#holdb").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:2}))'); await b.sleep(900); p = await P();
ok('a right-click on the hold does nothing', p.view === 'bulk' && done(p).replace(/\./g, '') === '');
await b.evaluate('document.querySelector("[data-bulk]").click()');
await b.evaluate('window.__grill.confirmBulk()'); p = await P();
ok('confirm commits only the ticked card', done(p) === '........B.......' && p.view === 'deck', done(p));
const txt1 = await b.evaluate('window.__grill.line()');
ok('answer text names the list accepts', /by ticking it in a list of easy-to-change cards: mario-fallback/.test(txt1));

await fresh();
await b.evaluate('window.__grill.go(8)'); await b.key('2'); await b.evaluate('window.__grill.go(0)');
const bl = await b.evaluate('window.__grill.openBulk(); [...document.querySelectorAll("[data-bulk]")].map(x=>+x.dataset.bulk)');
ok('a touched safe card is left out of the list', !bl.includes(8) && bl.length === 3, bl);
await fresh();
await b.evaluate('window.__grill.go(8)'); await b.key('n'); await b.insertText('hmm');
const bl2 = await b.evaluate('window.__grill.openBulk(); [...document.querySelectorAll("[data-bulk]")].map(x=>+x.dataset.bulk)');
ok('a safe card with a note still being typed is left out of the list', !bl2.includes(8) && bl2.length === 3, bl2);

await fresh();
await b.key('Enter'); await b.key('Enter'); await b.key('Enter');
const walk = []; for (let i = 0; i < 4; i++) { await b.key('ArrowLeft'); walk.push((await P()).cur); }
ok('Back walks all the way to the first card, in shown order', JSON.stringify(walk) === '[14,1,0,0]', walk);

await fresh();
ok('cards are grouped by triage, follow-ups under the card that opens them', JSON.stringify((await P()).seq) === '[0,1,2,3,4,5,14,15,6,7,11,13,8,9,10,12]', (await P()).seq);
ok('closed cards and the closed note box cannot take focus', await b.evaluate('document.querySelector(".item.open .say").inert && !document.querySelector(".item.open .body").inert && [...document.querySelectorAll(".item:not(.open) .body")].every(x => x.inert)'));
await b.evaluate('document.querySelector(".item[data-i=\\"6\\"] .line").click()'); p = await P();
ok('clicking a waiting card in the list opens it', p.cur === 6 && done(p).replace(/\./g, '') === '', p.cur);

await fresh();
await b.key('Enter'); await b.evaluate('window.__grill.go(0)'); await b.key('2'); await b.evaluate('window.__grill.go(1)');
p = await P(); ok('reopened card edited but not re-accepted keeps its answer', p.ans[0].c === 0 && !p.draft[0], { c: p.ans[0].c, draft: p.draft });
await b.evaluate('window.__grill.go(0)'); await b.key('2'); await b.key('Enter'); p = await P();
ok('reopened card edited and accepted changes', p.ans[0].c === 1);

await fresh();
await b.key('2'); await b.key('?');
ok('pressing ? opens the box with "needs a reply" on and types nothing', (await b.evaluate('[document.querySelector(".item.open .sayt").value, document.querySelector(".item.open .park").checked]')).join() === ',true');
await b.insertText('Is this supported?'); await b.key('Enter');
const txt2 = await b.evaluate('window.__grill.line()');
ok('a parked card keeps the leaning and the question', /Leaning: option 2, Change one layer/.test(txt2) && /Question: Is this supported\?/.test(txt2), txt2.split('\n').slice(4, 9));
await fresh();
await b.key('2'); await b.key('n'); await b.insertText('Use Svelte'); await b.key('Enter');
const txt2b = await b.evaluate('window.__grill.line()');
ok('a note without "needs a reply" is a note on the pick, not a park', /- stack: option 2, Change one layer \(note: Use Svelte\)/.test(txt2b) && !/Parked/.test(txt2b), txt2b.split('\n').slice(3, 6));

await fresh();
await b.key('3'); await b.key('Enter'); p = await P();
ok('the next number picks "Your own answer", and an empty one is not accepted', !p.ans[0].done && p.draft[0] && p.draft[0].c === 2 && (await b.evaluate('document.activeElement.className')) === 'own', p.draft);
await b.insertText('Svelte 5, 2 stores'); p = await P();
ok('digits typed into your own answer stay text', p.draft[0].c === 2 && p.draft[0].own === 'Svelte 5, 2 stores', p.draft[0]);
await b.key('Enter'); p = await P();
const txt5 = await b.evaluate('window.__grill.line()');
ok('your own answer is accepted and goes back as a proposal', p.ans[0].done && p.ans[0].c === 2 && /Treat each as a proposal/.test(txt5) && /Their answer: Svelte 5, 2 stores/.test(txt5), txt5.split('\n').slice(3, 7));
ok('the plan line shows your own answer', /Your own: Svelte 5, 2 stores/.test(await b.evaluate('document.querySelector(".item[data-i=\\"0\\"] .line").textContent')));
await fresh();
await b.evaluate('document.getElementById("app").focus()'); await b.key('o'); await b.insertText('Hono + htmx'); await b.key('Escape'); await b.key('1'); p = await P();
ok('O jumps to your own answer, and the text survives picking an option', p.draft[0] && p.draft[0].c === 0 && p.draft[0].own === 'Hono + htmx', p.draft[0]);

await fresh();
await b.key('Enter');
ok('the plan line uses the agent\'s sentence for the chosen option', /Build the frontend in Solid and TypeScript/.test(await b.evaluate('document.querySelector(".item[data-i=\\"0\\"] .line").textContent')));
await b.evaluate('window.__grill.openBulk(); document.querySelector("[data-bulk]").click(); window.__grill.confirmBulk()');
ok('without a sentence the plan line is the area and the label', /Content: A still portrait/.test(await b.evaluate('document.querySelector(".item[data-i=\\"8\\"] .line").textContent')));
ok('the answers say which layout was used', /Deck layout when sent: list$/m.test(await b.evaluate('window.__grill.line()')));

await b.goto('file://' + SRC + '?layout=single');
p = await P();
ok('the one-card layout can be chosen', p.layout === 'single' && (await b.evaluate('document.querySelectorAll(".stage .card").length')) === 1);
await b.key('Enter'); await b.sleep(300);
ok('in one-card mode each accept lands at the top of the plan', (await b.evaluate('document.querySelectorAll("#plan .pl").length')) === 1 && /Build the frontend/.test(await b.evaluate('document.querySelector("#plan .pl").textContent')) && (await b.evaluate('document.querySelectorAll(".stage .card").length')) === 1);
ok('in one-card mode the answers say so', /Deck layout when sent: one card at a time/.test(await b.evaluate('window.__grill.line()')));
await b.key('ArrowLeft'); await b.sleep(300); p = await P();
ok('Back works in one-card mode', p.cur === 0 && (await b.evaluate('document.querySelector(".stage .card:not(.leave) .q").textContent')) === 'Lock the frontend stack?');

await b.goto('file://' + SRC + '?layout=list');
await b.key('2'); await b.evaluate('document.querySelector("[data-layout=single]").click()'); p = await P();
ok('switching to one card keeps the open card and its unaccepted change', p.layout === 'single' && p.cur === 0 && p.draft[0] && p.draft[0].c === 1 && (await b.evaluate('document.querySelector(".stage .card:not(.leave) .opt.sel").dataset.opt')) === '1');
await b.key('l'); p = await P();
ok('L switches back to the list, and the answers count the switches', p.layout === 'list' && /switched 2 times this round/.test(await b.evaluate('window.__grill.line()')));
await b.evaluate('window.__grill.layout("single")'); await b.goto('file://' + SRC); p = await P();
ok('the last layout is remembered', p.layout === 'single');
await b.evaluate('window.__grill.layout("list")');

await fresh();
await b.evaluate('document.querySelector("[data-filter=safe]").click()'); p = await P();
ok('a type filter jumps to its first card and hides the rest of the list', p.filter === 'safe' && p.cur === 8 && (await b.evaluate('[...document.querySelectorAll(".item:not([hidden])")].map(x => +x.dataset.i).join()')) === '8,9,10,12');
for (let i = 0; i < 4; i++) await b.key('Enter'); p = await P();
ok('Accept stays inside the filter, then falls back to every card', p.filter === 'all' && done(p) === '........YYY.Y...' && p.cur === 0, { f: p.filter, d: done(p), cur: p.cur });
ok('the filter counts open cards of each type', (await b.evaluate('document.querySelector("[data-n=safe]").textContent')) === '0' && (await b.evaluate('document.querySelector("[data-filter=safe]").disabled')) === true);

await fresh();
await b.evaluate('document.getElementById("yolo").focus()'); await b.key('Enter'); p = await P();
ok('Enter on a focused button does that button\'s job, not accept', done(p).replace(/\./g, '') === '' && p.view === 'bulk', { done: done(p), view: p.view });

await fresh(); await b.sleep(1300); await b.key('n'); await b.insertText('x'); await b.sleep(400); await b.key('Enter'); p = await P();
ok('time before the first action is counted', p.ms[0] >= 1500, p.ms[0]);

await fresh(); p = await P();
ok('dependent cards wait at the start', p.states.slice(2, 6).every((s) => s === 'wait') && p.states[7] === 'wait', p.states);
await b.key('Enter'); await b.key('Enter'); p = await P();
ok('agent pick "Tailscale only" rules out the sign-in cards', p.states.slice(2, 6).every((s) => s === 'off') && p.cur === 14, { s: p.states, cur: p.cur });
await b.evaluate('window.__grill.go(1)'); await b.key('2'); await b.key('Enter'); p = await P();
ok('choosing browser sign-in brings them back', p.states.slice(2, 6).every((s) => s === 'on') && p.cur === 2, { s: p.states, cur: p.cur });

await fresh(); await b.evaluate('window.__grill.finish()'); p = await P();
ok('finish cannot be forced early', p.view === 'deck');
for (let i = 0; i < 20; i++) await b.key('Enter');
p = await P(); const txt3 = await b.evaluate('window.__grill.line()');
ok('a full careful run ends on the summary', p.view === 'done' && /Not asked, no longer applies: signin-id/.test(txt3), txt3.split('\n').slice(0, 5));
await b.evaluate('document.querySelector(".row[data-go=\\"6\\"]").click()'); await b.key('2'); await b.key('Enter'); p = await P();
ok('reopen from summary, change, re-accept returns to the summary with phone-tap ruled out', p.view === 'done' && p.ans[6].c === 1 && p.states[7] === 'off', { view: p.view, s7: p.states[7] });

await b.goto(variant('x-k', JSON.stringify({ title: 't', cards: [{ id: 'a', k: '"><img src=x onerror="window.__pwned=1">', q: 'Q <b>bold</b>?', o: [['A', ''], ['B', '']] }, { q: 'no options', o: [] }, { id: 'm', q: 'mock?', m: ['constructor', 'nope'], o: [['A'], ['B']] }] })));
await b.sleep(300);
ok('category text cannot inject markup', (await b.evaluate('window.__pwned')) === undefined && (await b.evaluate('document.querySelectorAll("img").length')) === 0 && (await b.evaluate('document.querySelector(".item.open .q").textContent')) === 'Q <b>bold</b>?');
ok('bad cards are dropped with a notice', (await b.evaluate('document.querySelector(".notice").textContent')).includes('fewer than two options'), await b.evaluate('window.__grill.peek().ids'));
await b.goto(variant('x-mock', JSON.stringify({ title: 't', cards: [{ id: 'a', k: 'you', t: 'taste', q: 'Layout?', m: ['list', 'grid', 'split', 'modal'], o: [['List', ''], ['Grid', ''], ['Split', ''], ['Modal', '']] }, { id: 'b', k: 'you', t: 'taste', q: 'Tabs?', m: ['tabs', 'full'], o: [['Tabs', ''], ['Page', '']] }] })));
ok('screen mockups are drawn, one per option', (await b.evaluate('document.querySelectorAll(".item.open .opt .sc").length')) === 4 && b.exceptions().length === 0);
await b.goto(variant('x-empty', JSON.stringify({ title: 't', cards: [] })));
ok('an empty round shows a message', (await b.evaluate('document.querySelector(".notice").textContent')).includes('No usable cards'));
ok('no page exceptions in these runs', b.exceptions().length === 0, b.exceptions());

// host bridge against a fake host (same-origin frame so the test can reach in; T3's real frame is sandboxed)
const hostDeck = html.replace(fixtureRe, (_, a, b2, c) => a + '{}' + c);
const sample = JSON.parse(html.match(fixtureRe)[2]);
const mkHost = async (cfg) => {
  writeFileSync(`${here}/host.html`, `<!doctype html><body><iframe id="f" style="width:760px;height:900px"></iframe><script>
window.log=[]; var f=document.getElementById('f'); var cfg=${JSON.stringify(cfg)}; window.cfg=cfg;
var round=${JSON.stringify(sample)};
addEventListener('message',function(e){var m=e.data; if(!m||m.jsonrpc!=='2.0')return; log.push(m);
  var reply=function(r){f.contentWindow.postMessage({jsonrpc:'2.0',id:m.id,result:r},'*')};
  if(m.method==='ui/initialize')reply({protocolVersion:'2026-01-26',hostInfo:{name:'fake'},hostCapabilities:{updateModelContext:{},message:{text:{}}},hostContext:{theme:'dark'}});
  else if(m.method==='ui/notifications/initialized'){
    f.contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-input',params:{arguments:{round:round,answers:cfg.answers}}},'*');
    setTimeout(function(){ f.contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:cfg.resultError?{isError:true,content:[{type:'text',text:'refused'}]}:cfg.flat?{content:'{"roundId":"x","shownAt":'+(Date.now()-(cfg.ago||0))+'}'}:{structuredContent:{roundId:round.id,shownAt:Date.now()-(cfg.ago||0)}}},'*'); }, cfg.delay||0); }
  else if(m.method==='ui/update-model-context')reply({});
  else if(m.method==='ui/message'){ if(window.cfg.fail==='error') f.contentWindow.postMessage({jsonrpc:'2.0',id:m.id,error:{code:-32000,message:'Declined by the user.'}},'*'); else if(window.cfg.fail==='isError') reply({isError:true}); else if(window.cfg.fail==='hold') window.heldId=m.id; else reply({}); }
});
f.srcdoc=${JSON.stringify(hostDeck).replace(/<\/script>/g, '<\\/script>')};
<\/script></body>`);
  await b.goto('file://' + here + '/host.html'); await b.sleep(900);
};
const CUR = '.item.open .card, .stage .card:not(.leave)';
const inFrame = (expr) => b.evaluate('(function(){var document=window.f.contentWindow.document; return (' + expr + ');})()');
const ctxLog = () => b.evaluate('window.log.filter(m=>m.method==="ui/update-model-context").map(m=>m.params.content[0].text)');
const acceptAll = async () => { for (let i = 0; i < 20; i++) await inFrame('(function(){var n=document.querySelector(".item.open [data-act=next], .stage .card:not(.leave) [data-act=next]"); if(n && n.offsetParent) n.click(); return 1;})()'); await b.sleep(500); };

await mkHost({ answers: { stack: { c: 1, o: 'Change one layer', note: 'StyleX' } } });
let msLog = await b.evaluate('window.log.map(m=>m.method)');
ok('handshake and size report reach the host', msLog.includes('ui/initialize') && msLog.includes('ui/notifications/initialized') && msLog.includes('ui/notifications/size-changed'), msLog);
ok('round arrived through tool-input', (await inFrame('document.querySelector(".hd .t").textContent')).startsWith('Capability dashboard v1'));
ok('prior answers are restored, deck starts on the next card', (await inFrame('document.querySelector(' + JSON.stringify(CUR) + ').querySelector(".q").textContent')) === 'Who can open the dashboard?');
await inFrame('(function(){var c=document.querySelector(' + JSON.stringify(CUR) + '); var k=c.querySelector(".park"); k.checked=true; k.dispatchEvent(new Event("change",{bubbles:true})); c.querySelector(".sayt").value="Who signs off?"; c.querySelector(".sayt").dispatchEvent(new Event("input",{bubbles:true})); c.querySelector("[data-act=park]").click(); return 1;})()'); await b.sleep(600);
let ctx = await ctxLog();
ok('progress keeps the restored answer and the parked question', ctx.length === 1 && ctx[0].includes('"stack":{"c":1,"o":"Change one layer","note":"StyleX"}') && ctx[0].includes('"ask":"Who signs off?"'), ctx.map((x) => x.slice(-150)));
ok('progress is worded as a draft to ignore after submission', /^Draft snapshot/.test(ctx[0]) && /Ignore it once the user has sent/.test(ctx[0]));
await acceptAll();
ok('summary offers Send in host mode', (await inFrame('!!document.querySelector("[data-act=send]")')) === true);
await b.evaluate('window.cfg.fail="error"'); await inFrame('(document.querySelector("[data-act=send]").click(),1)'); await b.sleep(400);
ok('a declined send keeps the answers and says so', /Not sent \(Declined by the user\.\)/.test(await inFrame('document.getElementById("hostline").textContent')) && (await inFrame('document.getElementById("out").value.length')) > 100);
await b.evaluate('window.cfg.fail="isError"'); await inFrame('(document.querySelector("[data-act=send]").click(),1)'); await b.sleep(400);
ok('a host isError result is not treated as sent', /Not sent/.test(await inFrame('document.getElementById("hostline").textContent')) && (await ctxLog()).slice(-1)[0] !== '');
await b.evaluate('window.cfg.fail="hold"'); await inFrame('(document.querySelector("[data-act=send]").click(),1)'); await b.sleep(300);
await inFrame('(document.querySelector(".row[data-go=\\"6\\"]").click(),1)'); await b.sleep(200);
ok('nothing can be reopened while a send is pending', (await inFrame('!!document.getElementById("sum")')) === true);
await b.evaluate('window.f.contentWindow.postMessage({jsonrpc:"2.0",id:window.heldId,result:{}},"*")'); await b.sleep(500);
const sent = await b.evaluate('window.log.filter(m=>m.method==="ui/message").map(m=>m.params)');
ok('send posts one user text message with the answers', sent.length === 3 && sent[2].role === 'user' && /- stack: option 2, Change one layer \(note: StyleX\) \[restored from saved progress\]/.test(sent[2].content[0].text) && /Question: Who signs off\?/.test(sent[2].content[0].text), sent[2] && sent[2].content[0].text.split('\n').slice(0, 9));
ctx = await ctxLog();
ok('model context is cleared after a successful send, and nothing is written after it', ctx[ctx.length - 1] === '', ctx.length);
ok('the button reads Sent and is disabled', await inFrame('document.querySelector("[data-act=send]").disabled && document.querySelector("[data-act=send]").textContent==="Sent"'));

await mkHost({ ago: 10 * 60 * 1000 });
ok('an old round with no saved answers is not started silently', /sent about 10 minutes ago/.test(await inFrame('document.querySelector(".gate").textContent')) && (await inFrame('document.querySelectorAll(".card").length')) === 0);
ok('the gate offers Resume saved progress in host mode', (await inFrame('document.querySelector("[data-act=resume]").textContent')) === 'Resume saved progress');
await b.sleep(600);
ok('the gate writes no progress', (await ctxLog()).length === 0);
await b.evaluate('window.cfg.fail="error"');
await inFrame('(document.querySelector("[data-act=resume]").click(),1)'); await b.sleep(400);
ok('a declined resume re-enables the gate buttons', await inFrame('!document.querySelector("[data-act=resume]").disabled && !document.querySelector("[data-act=start]").disabled && /Not sent/.test(document.getElementById("hostline").textContent)'));
await b.evaluate('window.cfg.fail=null');
await inFrame('(document.querySelector("[data-act=resume]").click(),1)'); await b.sleep(400);
const resumeMsgs = await b.evaluate('window.log.filter(m=>m.method==="ui/message").map(m=>m.params.content[0].text)');
ok('Resume sends a reopen request to the agent', resumeMsgs.length === 2 && /Reopen grill round "capability-dashboard-v1".*saved draft progress/.test(resumeMsgs[1]) && (await inFrame('document.querySelector("[data-act=resume]").textContent')) === 'Requested');
await inFrame('(document.querySelector("[data-act=start]").click(),1)'); await b.sleep(300);
ok('Start from the beginning opens the deck', (await inFrame('document.querySelector(' + JSON.stringify(CUR) + ').querySelector(".q").textContent')) === 'Lock the frontend stack?');

await mkHost({ answers: { stack: { c: 1, o: 'Change one layer', note: 'StyleX' } } });
await inFrame('(function(){var c=document.querySelector(' + JSON.stringify(CUR) + '); var k=c.querySelector(".park"); k.checked=true; k.dispatchEvent(new Event("change",{bubbles:true})); c.querySelector(".sayt").value="Does Tailscale cover contractors?"; c.querySelector(".sayt").dispatchEvent(new Event("input",{bubbles:true})); return 1;})()');
ok('a question that needs a reply makes the main action Ask agent now in host mode', (await inFrame('document.querySelector(' + JSON.stringify(CUR) + ').querySelector(".goLab").textContent')) === 'Ask agent now');
await b.evaluate('window.cfg.fail="error"');
await inFrame('(document.querySelector(".item.open [data-act=next]").click(),1)'); await b.sleep(400);
ok('a declined mid-round question keeps the text and reports the error', (await inFrame('document.querySelector(".item.open .sayt").value')) === 'Does Tailscale cover contractors?' && /Question not sent/.test(await inFrame('document.getElementById("hostline").textContent')));
await b.evaluate('window.cfg.fail=null');
await inFrame('(document.querySelector(".item.open [data-act=next]").click(),1)'); await b.sleep(500);
const askMsgs = await b.evaluate('window.log.filter(m=>m.method==="ui/message").map(m=>m.params.content[0].text)');
const askCtx = await ctxLog();
ok('Ask agent now saves progress and sends the question at once', askCtx.length >= 1 && askCtx[askCtx.length - 1].includes('"stack":') && askMsgs.length === 2 && /Question about grill round "capability-dashboard-v1".*card "access"/.test(askMsgs[1]) && /Does Tailscale cover contractors\?/.test(askMsgs[1]) && /omitting "access"/.test(askMsgs[1]), askMsgs[1]);

await mkHost({ ago: 10 * 60 * 1000, flat: true, answers: { stack: { c: 1, o: 'Change one layer' } } });
ok('an old reopened round is gated too, even when the result arrives as flat text', /reopened about 10 minutes ago/.test(await inFrame('document.querySelector(".gate").textContent')) && (await inFrame('document.querySelector("[data-act=start]").textContent')) === 'Continue from the restored answers');

await mkHost({ delay: 2500 });
ok('no deck is drawn before the tool result arrives', (await inFrame('document.querySelectorAll(".card").length')) === 0);
await b.sleep(2000);
ok('the deck appears once the result arrives', (await inFrame('document.querySelectorAll(".card").length')) > 0);
await mkHost({ resultError: true, delay: 600 }); await b.sleep(400);
ok('a refusal that arrives late still shows no deck', /tool refused this round/.test(await inFrame('document.querySelector(".notice").textContent')) && (await inFrame('document.querySelectorAll(".card").length')) === 0 && (await ctxLog()).length === 0);

await mkHost({});
await acceptAll(); await inFrame('(document.querySelector("[data-act=send]").click(),1)'); await b.sleep(500);
await inFrame('(document.querySelector(".row[data-go=\\"0\\"]").click(),1)'); await b.sleep(1200);
await inFrame('(document.querySelector("[data-act=summary]").click(),1)'); await b.sleep(300);
ok('looking at a sent answer does not offer another send', await inFrame('document.querySelector("[data-act=send]").disabled && document.querySelector("[data-act=send]").textContent==="Sent"'));

await mkHost({ answers: { stack: { c: 2, o: 'Other', own: 'Svelte with Vite' } } });
ok('a saved own answer comes back on the plan', /Your own: Svelte with Vite/.test(await inFrame('document.querySelector(".item[data-i=\\"0\\"] .line").textContent')));
await inFrame('(document.querySelector(".item.open [data-act=next]").click(),1)'); await b.sleep(500);
ctx = await ctxLog();
ok('progress keeps an own answer', ctx.length >= 1 && ctx[ctx.length - 1].includes('"stack":{"c":2,"o":"Other","own":"Svelte with Vite"}'), ctx.map((x) => x.slice(-160)));

await mkHost({ resultError: true });
ok('a refused tool result shows no deck', /tool refused this round/.test(await inFrame('document.querySelector(".notice").textContent')) && (await inFrame('document.querySelectorAll(".card").length')) === 0);
ok('page exceptions in host mode', b.exceptions().length === 0, b.exceptions());
console.log(fails ? `\n${fails} FAILED` : '\nALL DECK CHECKS PASSED');
b.close(); process.exit(fails ? 1 : 0);
