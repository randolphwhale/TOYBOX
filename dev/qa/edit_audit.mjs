// Inventory editor controls at the registered-definition level. This queues
// design questions. A flag alone does not establish a missing feature.
import {engine} from './lib.mjs';
import fs from 'node:fs';
const {registry}=await engine();
const rows=[],totals={};
for(const d of registry.allDefs()){
 const fields=Object.keys(d.props||{}),dims=d.scaleMode||'none',cat=d.category||'other';
 const label=String(d.label||d.id),desc=String(d.description||'');
 const key=[...fields,dims].join(' ').toLowerCase(),words=(label+' '+desc).toLowerCase();
 const questions=[];
 const add=(match,keys,text)=>{if(match.test(words)&&!keys.test(key))questions.push(text)};
 if(!fields.length)questions.push('Which behaviour or appearance choices could be exposed?');
 if(dims==='none'&&!/width|size|height|depth|radius|length/.test(key))questions.push('Can it resize with collision, interactions and editor bounds intact?');
 add(/bridge|path|chain|row|stairs|staircase|series|flight|steps|fence/,/count|length|span|spacing|step|numbers|size|platforms|tiers|riser/,'Can builders change count, spacing and arrangement?');
 add(/door|gate|portal|arch/,/height|xyz|uniform/,'Can tall riders fit?');
 add(/crack|secret|disguis|hidden|invisible/,/hint|look|appear|crack|reveal|visible|hidden/,'Can the maker adjust the clue or disguise?');
 add(/break|crumbl|stomp|smash|fragile|shatter/,/hit|pound|strength|hp|break|by|landings|health/,'What actions break it and can it reset?');
 add(/hazard|spikes|hurt|damage|burn|stun|zap/,/effect|penalty|damage|hurt|invuln|power|grace/,'Can the penalty, warning and recovery be tuned?');
 add(/patrol|chase|move|spins|rotate|swing|rhythm/,/speed|time|period|tempo|rate|direction|duration/,'Can timing, direction and pauses be set?');
 add(/friend|villager|trainer|creature|pet\b/,/name|species|pet|role|npc|dialog/,'Can identity and interaction be selected?');
 add(/switch|button|pressure|activate|trigger/,/trigger|mode|require|press|by|activation|channel|signal/,'Which activation methods can the maker choose?');
 const stats=totals[cat]??={pieces:0,flagged:0,hidden:0};
 stats.pieces++;if(questions.length)stats.flagged++;if(d.hidden)stats.hidden++;
 rows.push([d.id,label,cat,d.hidden?'hidden':'shown',dims,fields.join(' '),questions.join(' / ')]);
}
const csv=v=>'"'+String(v).replaceAll('"','""')+'"';
fs.writeFileSync(process.argv[2]||'docs/editing-review.csv',[['ID','Label','Category','Palette','Scaling','Piece settings','Questions for play review'],...rows].map(row=>row.map(csv).join(',')).join('\n')+'\n');
console.log(JSON.stringify({total:rows.length,flagged:rows.filter(r=>r[6]).length,byCategory:totals},null,2));
