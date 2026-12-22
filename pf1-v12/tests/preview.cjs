// Local-only visual fixture: render the real AI templates with PF1's stylesheet.
const fs = require('node:fs');
const vm = require('node:vm');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const reference = path.resolve(root, '../../pf1-power-systems/.references/handlebars.js');
const system = path.join(process.env.LOCALAPPDATA, 'FoundryVTT/Data/systems/pf1');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(reference, 'utf8'), context);
const h = context.Handlebars;
const labels = {
  'PF1.Name': 'Name', 'PF1.Summary': 'Summary', 'PF1.Combat': 'Combat',
  'PF1.Feature.many': 'Features', 'PF1.Skill.many': 'Skills', 'PF1.Buffs': 'Buffs',
  'PF1.Biography': 'Biography', 'PF1.Notes': 'Notes', 'PF1.CR.Abbr': 'CR',
  'PF1.XP.Label': 'Experience', 'PF1.Initiative.Label': 'Initiative',
  'PF1.AbilityScore.one': 'Ability', 'PF1.Total': 'Total', 'PF1.Modifier.one': 'Modifier',
  'PF1.Damage.Label': 'Damage', 'PF1.Drain': 'Drain', 'PF1.Penalty': 'Penalty',
  'PF1.SavingThrow.many': 'Saving Throws', 'PF1.Languages': 'Languages', 'PF1.QuickActions': 'Quick Actions',
};
h.registerHelper('localize', value => labels[value] ?? value);
h.registerHelper('not', value => !value);
h.registerHelper('disabled', value => value ? 'disabled' : '');
h.registerHelper('checked', value => value ? 'checked' : '');
h.registerHelper('numberFormat', value => Number(value) >= 0 ? `+${Number(value)}` : String(value));
h.registerPartial('systems/pf1/templates/internal/header-notifications.hbs', '');
const tabs = ['summary', 'combat', 'feats', 'skills', 'buffs', 'biography', 'notes'];
const tabLabels = ['PF1.Summary', 'PF1.Combat', 'PF1.Feature.many', 'PF1.Skill.many', 'PF1.Buffs', 'PF1.Biography', 'PF1.Notes'];
const data = {
  actor: { name: 'Artificial Intelligence', img: '/eye.svg' }, processorState: 'Operational',
  labels: { alignment: 'True Neutral', cr: '1' }, userValues: { cr: 1 }, edit: true, play: false,
  system: { details: { xp: { value: 400 } }, attributes: { init: { total: 2 } }, ai: { hostDestroyed: false } },
  aiAbilities: { int: { label: 'Intelligence', total: 14, mod: 2 }, wis: { label: 'Wisdom', total: 12, mod: 1 }, cha: { label: 'Charisma', total: 10, mod: 0 } },
  saves: { fort: { label: 'Fortitude', total: 0 }, ref: { label: 'Reflex', total: 0 }, will: { label: 'Will', total: 3 } },
  linkedActors: [], aiLanguages: { selected: [{ label: 'Binary' }] }, quickActions: [],
  tabs: { primary: Object.fromEntries(tabs.map((id, i) => [id, { id, label: tabLabels[i], cssClass: i ? '' : 'active' }])) },
};
const render = name => h.compile(fs.readFileSync(path.join(root, 'templates', name + '.hbs'), 'utf8'))(data);
// The root application part contributes its children directly to
// .window-content; Foundry also marks each rendered part's root element.
const header = render('header').replace('<header ', '<header data-application-part="header" ');
const summary = render('summary').replace('<section ', '<section data-application-part="summary" ');
const markup = render('main').replace('<template data-application-part="header"></template>', header)
  .replace('<template data-application-part="summary"></template>', summary)
  .replace(/^\s*<section>/, '').replace(/<\/section>\s*$/, '');
const html = `<!doctype html><html><head><link rel="stylesheet" href="/pf1.css"><link rel="stylesheet" href="/ai.css"><style>
  :root { --font-sans: Arial, sans-serif; --font-size-14:14px; --font-size-16:16px; --color-text-table-header:#eee; --color-text-secondary:#bbb; --color-border:#666; --pf1-bg-dark-2:#403637; --pf1-bg-dark-3:#30282a; --pf1-header-text:#eee; --pf1-border-dark:#555; --pf1-item-list-bg:#29242c; --pf1-item-list-hover-bg:#403038; --pf1-header-height:100px; --color-shadow-dark:#000; }
  *{box-sizing:border-box}body{margin:0;background:#15151d;color:#eee;font:14px Arial,sans-serif}.window-content{padding:8px;height:100vh}.tab.summary.active{display:block;overflow:auto}.flexrow{display:flex}.flexcol{display:flex;flex-direction:column}input{color:inherit;background:transparent}
</style></head><body class="theme-dark"><div class="pf1 sheet actor npc pf1-ai"><div class="window-content">${markup}</div></div>
<output id="layout-check" style="position:fixed;bottom:0;right:0;background:#000;color:#fff"></output>
<script>const rows=[...document.querySelectorAll('.ability-table li')]; const positions=rows.map(r=>[...r.children].map(c=>Math.round(c.getBoundingClientRect().left))); const header=document.querySelector('[data-application-part=header]').getBoundingClientRect(); const nav=document.querySelector('nav.sheet-navigation').getBoundingClientRect(); const body=document.querySelector('[data-application-part=summary]').getBoundingClientRect(); const grid=rows.length===4&&positions.every(p=>p.length===6&&p.every((x,i)=>i===0||x>p[i-1])); const ordered=header.height>0&&header.bottom<=nav.top+1&&nav.bottom<=body.top+1; document.querySelector('#layout-check').textContent='Ability grid: '+(grid?'PASS':'FAIL')+' | Header order: '+(ordered?'PASS':'FAIL');</script>
</body></html>`;
http.createServer((req, res) => {
  if (req.url === '/pf1.css') { res.setHeader('Content-Type', 'text/css'); return res.end(fs.readFileSync(path.join(system, 'pf1.css'))); }
  if (req.url === '/ai.css') { res.setHeader('Content-Type', 'text/css'); return res.end(fs.readFileSync(path.join(root, 'styles/ai.css'))); }
  if (req.url === '/eye.svg') { res.setHeader('Content-Type', 'image/svg+xml'); return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="35" fill="white"/><circle cx="50" cy="50" r="15" fill="black"/></svg>'); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html);
}).listen(18927, '127.0.0.1', () => console.log('Preview available at http://127.0.0.1:18927'));
