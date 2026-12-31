"use strict";
const A=A16, Agent=AliceAgent, $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const H=A.hex;
let program=null,cpu=null,history=[],timer=null,running=false,runBudget=0,breakpoints=new Set(),pausedAt=null,dirty=false,currentExample='sum',regBase=16,memoryStart=0,inspector='trace',editorView='code',pendingDiff=null,lastUndo=null,aiMode='ask',apiConfig={base:'',model:'',key:'',proxy:false},chatHistory=[],chatBusy=false,chatAbort=null,toastTimer=0;
const editor=$('editor');
function stored(k){try{return localStorage.getItem(k);}catch{return null;}}
function store(k,v){try{localStorage.setItem(k,v);}catch{}}
function toast(msg){$('toast').textContent=msg;$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),4400);}
function download(name,text,type='text/plain'){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function setMobile(view){document.querySelector('.shell').dataset.mobile=view;$$('.mobile-docks button').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));$$('.activity-bar [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));}
function toggleView(view){setMobile(view);if(innerWidth>820&&innerWidth<=990&&view==='explorer')document.querySelector('.shell').classList.toggle('show-explorer');else if(innerWidth>820&&view==='editor')editor.focus();else if(innerWidth>820&&view==='assistant')$('chatInput').focus();}
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>toggleView(b.dataset.view)));
function highlightLine(line){
 let comment=line.search(/[;#]/), main=comment>=0?line.slice(0,comment):line, tail=comment>=0?line.slice(comment):'';
 let tokens=main.split(/(\bR[0-7]\b|[+-]?0x[\da-f]+|[+-]?0b[01]+|[+-]?\b\d+\b|[A-Za-z_][A-Za-z_0-9]*:|\.[A-Za-z]+|\b[A-Za-z_][A-Za-z_0-9]*\b)/ig).map(t=>{
 let cl='';const u=t.toUpperCase();if(A.SPEC.some(o=>o.name===u)||t.startsWith('.'))cl='syntax-op';else if(/^R[0-7]$/i.test(t))cl='syntax-reg';else if(/^[+-]?(?:0x[\da-f]+|0b[01]+|\d+)$/i.test(t))cl='syntax-num';else if(/^[\w]+:$/.test(t)||Object.hasOwn(program?.labels||{},u))cl='syntax-label';
 return cl?'<span class="'+cl+'">'+escape(t)+'</span>':escape(t);
 }).join('');
 if(tail)tokens+='<span class="syntax-comment">'+escape(tail)+'</span>';
 return tokens||' ';
}
function renderCode(){
 const lines=editor.value.split('\n'), current=dirty?null:cpu?.currentLine, errors=new Set(program?.errors?.map(e=>e.line)||[]);
 $('codeHighlight').innerHTML=lines.map((line,i)=>'<span class="code-line '+(current===i+1?'current ':'')+(errors.has(i+1)?'error':'')+'">'+highlightLine(line)+'</span>').join('');
 $('gutter').innerHTML=lines.map((_,i)=>'<div class="line-number '+(breakpoints.has(i+1)?'has-bp ':'')+(current===i+1?'current':'')+'" data-line="'+(i+1)+'" title="点击切换断点"><i class="bp"></i>'+(i+1)+'</div>').join('');
 syncScroll();updateCursor();
}
function syncScroll(){$('codeHighlight').scrollTop=editor.scrollTop;$('codeHighlight').scrollLeft=editor.scrollLeft;$('gutter').scrollTop=editor.scrollTop;}
function updateCursor(){const p=editor.selectionStart||0,b=editor.value.slice(0,p),lines=b.split('\n');$('cursorStatus').textContent='行 '+lines.length+'，列 '+(lines.at(-1).length+1);}
function revealLine(n){if(!n||editorView!=='code')return;let top=(n-1)*25+10;if(top<editor.scrollTop||top+25>editor.scrollTop+editor.clientHeight)editor.scrollTop=Math.max(0,top-editor.clientHeight*.35);syncScroll();}
function jumpLine(n){setEditorView('code');let start=editor.value.split('\n').slice(0,n-1).join('\n').length+(n>1?1:0);editor.focus();editor.setSelectionRange(start,start);revealLine(n);updateCursor();}
$('gutter').addEventListener('click',e=>{const target=e.target.closest('[data-line]');if(!target)return;let line=+target.dataset.line;if(breakpoints.has(line))breakpoints.delete(line);else breakpoints.add(line);renderCode();toast(breakpoints.has(line)?'已设置第 '+line+' 行断点':'已移除第 '+line+' 行断点');});
editor.addEventListener('scroll',syncScroll);editor.addEventListener('click',updateCursor);editor.addEventListener('keyup',updateCursor);
editor.addEventListener('input',()=>{stop();dirty=true;currentExample='custom';store('alice-example','custom');$('currentExample').textContent='自定义程序';$('exampleGoal').textContent='源码已修改，请汇编后观察真实运行结果。';$$('.example-btn').forEach(x=>x.classList.remove('active'));store('alice-source',editor.value);renderCode();renderScenario();updateControls();$('asmStatus').textContent='代码已修改，需重新汇编';$('tabDirty').textContent='●';});
editor.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();let i=editor.selectionStart,j=editor.selectionEnd;editor.setRangeText('  ',i,j,'end');editor.dispatchEvent(new Event('input'));}});
function setEditorView(view){editorView=view;$('codeArea').classList.toggle('hidden',view!=='code');$('listingPane').classList.toggle('hidden',view!=='listing');$('diffPane').classList.toggle('hidden',view!=='diff');$$('.editor-pane .tabs .tab').forEach((b,i)=>b.classList.toggle('active',(view!=='listing'&&i===0)||(view==='listing'&&i===1)));if(view==='code')renderCode();}
$('listingTab').onclick=()=>{if(pendingDiff)return toast('请先接受或拒绝 AI 建议');setEditorView(editorView==='listing'?'code':'listing');};
document.querySelector('.editor-pane .tabs .tab:first-child').onclick=()=>{if(pendingDiff)return setEditorView('diff');setEditorView('code');};
function setSource(text,key=null,goal=null){
 stop();editor.value=text;breakpoints.clear();pausedAt=null;dirty=true;if(key)currentExample=key;store('alice-source',text);store('alice-example',currentExample);
 $('exampleGoal').textContent=goal||A.EXAMPLES[currentExample]?.goal||'自定义程序。使用 A16 指令集编写实验。';
 $('currentExample').textContent=A.EXAMPLES[currentExample]?.title||'自定义程序';$('fileName').textContent='main.asm';$$('.example-btn').forEach(x=>x.classList.toggle('active',x.dataset.example===currentExample));
 pendingDiff=null;lastUndo=null;$('sceneDetails').open=!!A.EXAMPLES[currentExample];setEditorView('code');assembleProgram();
}
function assembleProgram(){
 stop();program=A.assemble(editor.value);$('problems').innerHTML=program.errors.map(e=>'<div class="problem-line" data-error-line="'+e.line+'">✗ 行 '+e.line+'：'+escape(e.message)+'</div>').join('');
 $('problemPanel').classList.toggle('hidden',!program.errors.length);$('footerProblems').textContent=program.errors.length?'✗ '+program.errors.length+' 错误':'✓ 0 错误';
 if(program.errors.length){cpu=null;dirty=true;$('asmStatus').textContent='汇编失败';renderAll();toast('汇编失败，请检查诊断。');return false;}
 cpu=A.createCPU(program);history=[];dirty=false;pausedAt=null;memoryStart=0;store('alice-source',editor.value);$('tabDirty').textContent='•';$('asmStatus').textContent='已汇编 '+program.listing.filter(x=>!x.data).length+' 条指令';renderAll();return true;
}
$('problems').onclick=e=>{const x=e.target.closest('[data-error-line]');if(x)jumpLine(+x.dataset.errorLine);};
$('assembleBtn').onclick=()=>{if(pendingDiff)return toast('请先确认 AI 修改');if(assembleProgram())toast('汇编成功，程序已装入主存。');};
$('newBtn').onclick=()=>{if(pendingDiff)return toast('请先确认 AI 修改');setSource('; 自定义 A16 实验\nLDI R1, 0\nHALT','custom','自定义程序，请参考左侧指令集。');};
$('downloadCode').onclick=()=>download('main.asm',editor.value);
$('importBtn').onclick=()=>$('fileInput').click();$('importBtn').onkeydown=e=>{if(e.key==='Enter')$('fileInput').click()};
$('fileInput').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;if(pendingDiff)return toast('请先确认 AI 修改');if(f.size>40000)return toast('汇编文件过大。');setSource(await f.text(),'custom','已导入 '+f.name);e.target.value='';};
function renderScenarios(query=''){
 const q=query.trim().toLowerCase();let count=0;
 $('examplesList').innerHTML=A.SCENE_GROUPS.map(group=>{const keys=group.keys.filter(k=>{let v=A.EXAMPLES[k];return !q||[k,v.title,v.goal,v.observe,v.expected,v.code].some(x=>String(x).toLowerCase().includes(q));});count+=keys.length;
  return keys.length?'<div class="scene-group"><div class="scene-group-title">'+escape(group.title)+'</div>'+keys.map(k=>'<button class="example-btn '+(k===currentExample?'active':'')+'" data-example="'+k+'" title="'+escape(A.EXAMPLES[k].goal)+'"><span class="mini-icon">◇</span><span>'+escape(A.EXAMPLES[k].title)+'</span></button>').join('')+'</div>':'';
 }).join('')||'<div class="scene-empty">无匹配场景</div>';
 $('sceneCount').textContent=q?count+'/'+Object.keys(A.EXAMPLES).length:Object.keys(A.EXAMPLES).length;
}
$('sceneSearch').oninput=()=>renderScenarios($('sceneSearch').value);
renderScenarios();
function renderScenario(){
 const e=A.EXAMPLES[currentExample], isPreset=e&&editor.value===e.code;
 $('sceneDetails').classList.toggle('hidden',!isPreset);
 if(!isPreset)return;
 $('sceneObserve').textContent='观察：'+e.observe;
 $('sceneExpected').textContent=e.expected;
 const check=A.checkScenario(currentExample,cpu);
 const status=$('sceneStatus');status.className='scene-status '+check.status;
 status.textContent=check.status==='pass'?'✓ 已通过':check.status==='fail'?'✗ 未通过':cpu?.cycles?'实验运行中':'待运行';
 $('sceneActual').textContent=check.status==='fail'?check.failures.join('；'):check.status==='pass'?'实测输出 '+cpu.output.join('、')+'，预设验收条件全部满足。':'';
}
$('askScene').onclick=()=>{const e=A.EXAMPLES[currentExample];if(!e)return;setAiMode('ask');if(innerWidth<=820)setMobile('assistant');sendChat('请讲解「'+e.title+'」实验的观察重点与原理，提示我先预测再观察。','ask');};

$('examplesList').onclick=e=>{const b=e.target.closest('[data-example]');if(!b)return;if(pendingDiff)return toast('请先确认 AI 修改');const v=A.EXAMPLES[b.dataset.example];setSource(v.code,b.dataset.example,v.goal);if(innerWidth<=820)setMobile('editor');};
function goSnapshot(){cpu=history.pop();pausedAt=null;renderAll();revealLine(cpu?.currentLine);}
function stepOne(render=true){
 if(!cpu||dirty||cpu.halted)return false;
 const snapshot={...cpu,mem:[...cpu.mem],reg:[...cpu.reg],flags:{...cpu.flags},latch:{...cpu.latch},active:[...cpu.active],changes:[...cpu.changes],trace:[...cpu.trace],output:[...cpu.output]};history.push(snapshot);if(history.length>1200)history.shift();
 const ok=A.stepCPU(cpu);if(render){renderAll();revealLine(cpu.currentLine);}if(cpu.error||cpu.halted)stop();return ok;
}
function executeInstruction(){stop();if(dirty&&!assembleProgram())return;let count=0;do{if(!stepOne(false))break;count++;}while(cpu.phase!==0&&!cpu.halted&&count<5);renderAll();revealLine(cpu?.currentLine);}
function stop(){running=false;if(timer!==null){clearTimeout(timer);timer=null;}updateControls();}
function tick(){
 if(!running||!cpu)return;const line=cpu.mapping[cpu.pc];
 if(cpu.phase===0&&breakpoints.has(line)&&pausedAt!==cpu.pc){pausedAt=cpu.pc;stop();toast('命中第 '+line+' 行断点（取指前）');renderAll();return;}
 pausedAt=null;if(++runBudget>5000){stop();toast('已达 5000 微周期安全上限，可手动继续。');renderAll();return;}
 stepOne();if(running&&!cpu.halted)timer=setTimeout(tick,Math.max(40,Math.round(1000/Number($('speed').value))));
}
function run(){if(running){stop();renderAll();return;}if(dirty&&!assembleProgram())return;if(!cpu||cpu.halted)return toast('程序已停止，点击复位或重新汇编。');running=true;runBudget=0;updateControls();tick();}
$('runBtn').onclick=run;$('stepBtn').onclick=executeInstruction;$('microBtn').onclick=()=>{stop();if(dirty&&!assembleProgram())return;stepOne();};$('backBtn').onclick=()=>{stop();if(history.length&&!dirty)goSnapshot();};$('resetBtn').onclick=()=>{if(pendingDiff)return toast('请先确认 AI 修改');assembleProgram();toast('模型机已复位。');};$('speed').oninput=()=>$('speedValue').textContent=$('speed').value+'×';
function updateControls(){
 const disabled=!cpu||cpu?.halted||!!pendingDiff;
 $('runBtn').innerHTML=running?'Ⅱ <span>暂停</span>':'▶ <span>运行</span>';
 $('runBtn').disabled=!!pendingDiff||(!dirty&&disabled);$('stepBtn').disabled=running||!!pendingDiff||(!dirty&&disabled);$('microBtn').disabled=running||!!pendingDiff||(!dirty&&disabled);
 $('backBtn').disabled=running||dirty||!history.length||!!pendingDiff;$('resetBtn').disabled=!!pendingDiff;$('undoBtn').disabled=!lastUndo||!!pendingDiff;
 const st=dirty?'待汇编':!cpu?'汇编错误':cpu.error?'运行异常':cpu.halted?'已停止':running?'运行中':'已就绪';$('machineState').textContent=st;
 $('stateDot').className='state-dot '+(dirty?'':!cpu||cpu.error?'error':running?'running':'');
}
function renderListing(){let list=program?.listing||[];$('listingBody').innerHTML=list.map(e=>'<tr class="'+(cpu?.currentAddr===e.address?'current':'')+'" data-line="'+e.line+'"><td>'+H(e.address,2)+'</td><td>'+H(e.word)+'</td><td>'+escape(e.text)+'</td></tr>').join('');}
$('listingBody').onclick=e=>{let tr=e.target.closest('[data-line]');if(tr)jumpLine(+tr.dataset.line);};
const stageEdges={IF:['pc-mar','mar-memory','memory-mdr','mdr-ir'],ID:['ir-control','control-reg'],EX:['control-alu','reg-alu','control-reg','flags-control','control-pc'],MEM:['mar-memory','memory-mdr','reg-mdr','alu-mar'],WB:['alu-reg','alu-flags','mdr-reg','control-pc','reg-io']};
function renderMachine(){
 let c=cpu, stage=c?.stage||'READY', next=c?A.STAGES[c.phase]:'IF', pc=c?.pc??0, ir=c?.ir??0, bus=c?.bus||{};
 $('pcMetric').textContent=$('svgPC').textContent=H(pc,2);$('irMetric').textContent=$('svgIR').textContent=H(ir);
 $('cycleMetric').textContent=c?.cycles||0;$('instMetric').textContent=c?.instructions||0;
 $('svgMAR').textContent=H(c?.mar??0,2);$('svgMDR').textContent=H(c?.mdr??0);
 $('svgCU').textContent=c?.decoded?.name?stage+' · '+c.decoded.name:stage;
 let r=(c?.decoded&&c.active?.includes('registers'))?'R'+c.decoded.rd+' · '+H(c.reg[c.decoded.rd]):'R0…R7';$('svgReg').textContent=r;
 $('svgALU').textContent=c?.alu?H(c.alu.result):'—';
 $('svgFlags').textContent=['Z','N','C','V'].map(k=>k+(c?.flags[k]||0)).join(' ');
 $('svgMemAddr').textContent='ADDR '+(bus.address==null?'—':H(bus.address,2));$('svgMemData').textContent='DATA '+(bus.data==null?'—':H(bus.data));$('svgMemRW').textContent=bus.control?.includes('MEM_WRITE')?'WRITE · 写入':bus.control?.includes('MEM_READ')?'READ · 读取':'指令 + 数据统一存储';
 $('svgIO').textContent=c?.output.length?String(c.output.at(-1)):'—';let signal=bus.control||'IDLE';$('svgBus').textContent=signal.length>24?signal.split(' · ')[0]:signal;
 const active=new Set(c?.active||[]);$$('[data-node]').forEach(g=>g.classList.toggle('active',active.has(g.dataset.node)));
 let edges=new Set(stageEdges[stage]||[]);
 if(stage==='MEM'&&!active.has('memory'))edges.clear();
 if(stage==='MEM'&&c?.decoded?.name==='ST')edges.delete('memory-mdr');
 if(stage==='MEM'&&c?.decoded?.name==='LD')edges.delete('reg-mdr');
 if(stage==='EX'){if(!active.has('alu')){edges.delete('control-alu');edges.delete('reg-alu');}if(!active.has('flags'))edges.delete('flags-control');if(!active.has('pc'))edges.delete('control-pc');if(!active.has('registers'))edges.delete('control-reg');}
 if(stage==='WB'){if(!active.has('registers')){edges.delete('alu-reg');edges.delete('mdr-reg');}else if(c?.decoded?.name==='LD')edges.delete('alu-reg');else edges.delete('mdr-reg');if(!active.has('flags'))edges.delete('alu-flags');if(!active.has('pc'))edges.delete('control-pc');if(!active.has('io'))edges.delete('reg-io');}
 $$('[data-edge]').forEach(g=>g.classList.toggle('active',edges.has(g.dataset.edge)));
 $$('#cycleTrack [data-stage]').forEach(x=>{let s=x.dataset.stage;x.classList.toggle('current',stage===s);x.classList.toggle('done',A.STAGES.indexOf(s)<A.STAGES.indexOf(stage));x.classList.toggle('next',s===next&&s!==stage&&!c?.halted);});
 $('stagePill').textContent=stage==='READY'?'READY':stage+' '+A.STAGE_CN[stage];$('instructionText').textContent=(c?.currentLine?'L'+c.currentLine+' · ':'')+(c?.decoded?.text||(c?.currentAddr!=null?'@'+H(c.currentAddr,2)+' · '+H(ir):'等待取指'));$('stepMessage').textContent=c?.message||'请先汇编一个有效程序。';
 let changed=new Set(c?.changes.map(v=>v.name)||[]);$('registerGrid').innerHTML=Array.from({length:8},(_,i)=>{let val=c?.reg[i]||0;let txt=regBase===16?H(val):regBase===10?String(val):val.toString(2).padStart(16,'0');return '<div class="reg-card '+(changed.has('R'+i)?'changed':'')+'" title="无符号 '+val+' · 有符号 '+A.signed(val)+' · '+H(val)+'"><small>R'+i+'</small><b>'+txt+'</b></div>';}).join('');
 $('flagsGrid').innerHTML=['Z','N','C','V'].map(k=>'<span class="flag '+(c?.flags[k]?'on':'')+'" title="'+({Z:'零',N:'负数',C:'进位 / 无借位',V:'有符号溢出'}[k])+'">'+k+' '+(c?.flags[k]||0)+'</span>').join('');
 $('footerMachine').textContent=stage+' · '+(c?.cycles||0)+' cycle';
}
$('numberBase').onclick=()=>{regBase=regBase===16?10:regBase===10?2:16;$('numberBase').textContent=regBase===16?'HEX':regBase===10?'DEC':'BIN';renderMachine();};
function setInspector(panel){document.querySelector('.workspace').classList.remove('bottom-collapsed');$('collapseBottom').textContent='▾';$('collapseBottom').setAttribute('aria-expanded','true');inspector=panel;$$('.bottom-tabs [data-panel]').forEach(b=>b.classList.toggle('active',b.dataset.panel===panel));$$('[data-panel-content]').forEach(x=>x.classList.toggle('hidden',x.dataset.panelContent!==panel));renderInspector();}
$$('.bottom-tabs [data-panel]').forEach(b=>b.onclick=()=>setInspector(b.dataset.panel));$('collapseBottom').onclick=()=>{let collapsed=document.querySelector('.workspace').classList.toggle('bottom-collapsed');$('collapseBottom').textContent=collapsed?'▴':'▾';$('collapseBottom').setAttribute('aria-expanded',String(!collapsed));};
function renderInspector(){
 $('traceCount').textContent=cpu?.trace.length||0;$('outputCount').textContent=cpu?.output.length||0;
 if(inspector==='trace'){
  const t=cpu?.trace||[];$('traceBody').innerHTML=t.length?t.slice(-80).reverse().map((v,i)=>'<tr class="'+(i===0?'latest':'')+'" data-trace-line="'+(v.line||'')+'"><td>'+v.cycle+'</td><td>'+H(v.addr??0,2)+'</td><td><span class="stage-small">'+v.stage+'</span></td><td>'+escape(v.text)+'</td></tr>').join(''):'<tr><td colspan="4" class="empty">等待执行。点击「微步」观察寄存器传送。</td></tr>';
 }else if(inspector==='memory'){
  $('memoryStart').value=H(memoryStart,2);let activeAddr=cpu?.bus.address, sourceAddrs=new Set(program?.listing.filter(v=>!v.data).map(v=>v.address)||[]), changed=new Set(cpu?.changes.filter(x=>x.address!==undefined).map(x=>x.address)||[]);
  $('memoryGrid').innerHTML=Array.from({length:32},(_,i)=>{let addr=memoryStart+i;if(addr>255)return '';let value=cpu?.mem[addr]||0;return '<div class="mem-cell '+(sourceAddrs.has(addr)?'code ':'')+(activeAddr===addr?'active ':'')+(changed.has(addr)?'changed':'')+'" title="字地址 '+H(addr,2)+'，十进制 '+value+'，有符号 '+A.signed(value)+'"><small>'+H(addr,2)+'</small><b>'+H(value)+'</b></div>';}).join('');
 }else if(inspector==='output')$('outputBody').textContent=cpu?.output.length?cpu.output.map((v,i)=>'['+(i+1)+'] '+v+'  ('+H(v)+', signed '+A.signed(v)+')').join('\n'):'（尚无输出）';
 else{
  const word=cpu?.ir||0;let d=null;try{d=A.decode(word)}catch{}$('decodeWord').textContent='IR = '+H(word);$('decodeInst').textContent=d?.text||'非法操作码';
  let s=word.toString(2).padStart(16,'0');$('binaryBits').innerHTML=[...s].map((v,i)=>'<span class="bit '+(i<5?'op':d?.form==='a'||(['ri','rsi','ra'].includes(d?.form)&&i>=8)?'imm':'reg')+'" title="bit '+(15-i)+'">'+v+'</span>').join('');
  $('decodeExplain').textContent=d?('opcode '+d.op+' · '+d.description+'。'+(['ri','rsi','ra','a'].includes(d.form)?'低 8 位为立即数或地址。':'寄存器字段取自 bits 10:8、7:5、4:2（按指令格式使用）。')):'操作码超出支持范围。';
 }
}
$('traceBody').onclick=e=>{let row=e.target.closest('[data-trace-line]');if(row?.dataset.traceLine)jumpLine(+row.dataset.traceLine);};
function memoryPage(addr){memoryStart=Math.min(224,Math.max(0,Math.floor(addr/32)*32));renderInspector();}
$('memoryStart').onchange=()=>{let n=Number($('memoryStart').value);if(Number.isInteger(n)&&n>=0&&n<256)memoryPage(n);else{toast('请输入 0–255 的地址');renderInspector();}};
$('memPrev').onclick=()=>memoryPage(memoryStart-32);$('memNext').onclick=()=>memoryPage(memoryStart+32);$('memData').onclick=()=>memoryPage(128);
$('exportTrace').onclick=()=>{if(!cpu)return toast('请先汇编');download('a16-trace.json',JSON.stringify({architecture:'A16',source:editor.value,trace:cpu.trace,registers:cpu.reg,memory:cpu.mem,flags:cpu.flags,output:cpu.output},null,2),'application/json');};
function renderAll(){renderCode();renderListing();renderMachine();renderInspector();renderScenario();updateControls();}
function showHelp(){
 const formats={none:'',r:'Rd',a:'addr8',ri:'Rd, imm8',rsi:'Rd, simm8',ra:'Rd, addr8',rr:'Rd, Rs',rrr:'Rd, Rs, Rt'};
 $('isaHelp').innerHTML='<p>16 位字长、8 位字地址、8 个通用寄存器、统一存储器 256 字（512 字节）。每条指令采用固定 16 位编码：opcode 为 bits 15–11，其余为寄存器与立即数字段。R0–R7 均可写。</p><h3>五个顺序微阶段</h3><p>取指 IF；译码 ID；执行 EX；访存 MEM；写回 WB。不是并行流水线，未涉及阶段会执行空操作。PC 在取指时加一，跳转在写回提交。</p><h3>指令一览</h3><table><thead><tr><th>OP</th><th>语法</th><th>含义</th></tr></thead><tbody>'+A.SPEC.map(s=>'<tr><td>'+s.op.toString(2).padStart(5,'0')+'</td><td>'+s.name+' '+formats[s.form]+'</td><td>'+escape(s.description)+'</td></tr>').join('')+'</tbody></table><p>LDI 无符号 0–255；ADDI 有符号 -128–127；地址 0–255；.org 地址、.word 单字数据、label: 标签；支持十进制、0x 十六进制、0b 二进制。</p><h3>快捷键</h3><p>F5 运行／暂停，F10 指令单步，F9 微步，Ctrl+Enter 汇编；点击行号设置断点。回退按钮恢复最近一步状态。</p>';
 $('helpDialog').showModal();
}
$('helpBtn').onclick=showHelp;$('isaNav').onclick=showHelp;$('isaNav').onkeydown=e=>{if(e.key==='Enter')showHelp()};
function applyTheme(theme){document.documentElement.classList.toggle('light',theme==='light');store('alice-theme',theme);}
$('themeBtn').onclick=()=>applyTheme(document.documentElement.classList.contains('light')?'dark':'light');applyTheme(stored('alice-theme')||'dark');
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='F5'){e.preventDefault();run();}else if(e.key==='F10'){e.preventDefault();executeInstruction();}else if(e.key==='F9'){e.preventDefault();$('microBtn').click();}else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&document.activeElement!==$('chatInput')){e.preventDefault();$('assembleBtn').click();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSettings();}});
function openSettings(){$('apiBase').value=apiConfig.base;$('apiModel').value=apiConfig.model;$('apiKey').value=apiConfig.key;$('useProxy').checked=apiConfig.proxy;$('useProxy').disabled=!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(location.origin);$('apiResult').textContent='';$('settingsDialog').showModal();}
['settingsBtn','aiSettings','configureAI'].forEach(id=>$(id).onclick=openSettings);
function configFromForm(){return {base:$('apiBase').value.trim(),model:$('apiModel').value.trim(),key:$('apiKey').value.trim(),proxy:$('useProxy').checked};}
function updateAI(){let connected=!!(apiConfig.base&&apiConfig.model);$('aiStatus').innerHTML='<i></i> '+(connected?'已配置模型':'本地演示');$('aiStatus').classList.toggle('connected',connected);$('modelLabel').textContent=connected?apiConfig.model+' · API 已配置':'本地演示 · 未连接 API';$('footerAI').textContent=connected?'AI: '+apiConfig.model:'AI: 本地演示';}
$('saveAPI').onclick=()=>{try{const c=configFromForm();Agent.validate(c,location.origin);apiConfig=c;store('alice-model',JSON.stringify({base:c.base,model:c.model,proxy:c.proxy}));updateAI();$('settingsDialog').close();toast('已保存模型配置（密钥仅留在本次会话）。');}catch(err){$('apiResult').textContent=err.message;}};
$('clearAPI').onclick=()=>{apiConfig={base:'',model:'',key:'',proxy:false};store('alice-model','');$('apiBase').value=$('apiModel').value=$('apiKey').value='';$('useProxy').checked=false;updateAI();$('apiResult').textContent='已清除 API 配置和会话密钥。';};
$('testAPI').onclick=async()=>{let b=$('testAPI');b.disabled=true;$('apiResult').textContent='正在测试连接…';try{await Agent.request(configFromForm(),[{role:'user',content:'Reply only OK.'}],{timeout:25000});$('apiResult').textContent='✓ 模型返回文本，连接成功。';}catch(err){$('apiResult').textContent='✗ '+err.message;}finally{b.disabled=false;}};
function setAiMode(mode){aiMode=mode;$$('[data-ai-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.aiMode===mode));$('chatInput').placeholder=mode==='ask'?'例如：为什么 PC 会先加 1？':'例如：将循环改为计算 1 到 10 的和';}
$$('[data-ai-mode]').forEach(b=>b.onclick=()=>setAiMode(b.dataset.aiMode));
function addChat(role,content,meta='',error=false){const wrap=document.createElement('div');wrap.className='chat-message '+(role==='user'?'user':'ai')+(error?' error':'');const sender=document.createElement('div');sender.className='sender';sender.textContent=role==='user'?'你':'✦ 爱丽丝';const body=document.createElement('div');body.className='body';body.textContent=content;wrap.append(sender,body);if(meta){let m=document.createElement('div');m.className='meta';m.textContent=meta;wrap.append(m);}$('chatMessages').append(wrap);$('chatMessages').scrollTop=$('chatMessages').scrollHeight;return body;}
function setDiff(newCode,explanation,sourceSnapshot){
 if(sourceSnapshot!==editor.value){addChat('assistant','请求期间源码已变化。为避免覆盖，请重新发送修改请求。','未应用代码',true);return;}
 if(pendingDiff){addChat('assistant','已有待确认修改，请先接受或拒绝。','未应用代码',true);return;}
 if(newCode===editor.value){addChat('assistant','建议与当前代码相同，无需修改。');return;}
 const rows=Agent.diff(editor.value,newCode),add=rows.filter(x=>x.type==='add').length,del=rows.filter(x=>x.type==='del').length;
 pendingDiff={old:editor.value,newCode,explanation};stop();$('diffSummary').textContent='+'+add+' / −'+del+' 行 · 尚未应用';$('diffRows').innerHTML=rows.map(row=>'<div class="diff-line '+row.type+'"><span class="sign">'+(row.type==='add'?'+':row.type==='del'?'−':' ')+'</span><span class="number">'+row.line+'</span><span>'+escape(row.text||' ')+'</span></div>').join('');
 setEditorView('diff');updateControls();if(innerWidth<=820)setMobile('editor');toast('AI 建议已生成，请审查红绿差异后接受或拒绝。');
}
$('acceptDiff').onclick=()=>{if(!pendingDiff)return;lastUndo={source:pendingDiff.old,example:currentExample,goal:$('exampleGoal').textContent};editor.value=pendingDiff.newCode;const explanation=pendingDiff.explanation;pendingDiff=null;currentExample='custom';store('alice-example','custom');$('currentExample').textContent='AI 编辑后的程序';$('exampleGoal').textContent='代码建议已接受：'+explanation;$$('.example-btn').forEach(x=>x.classList.remove('active'));dirty=true;breakpoints.clear();pausedAt=null;setEditorView('code');assembleProgram();toast('修改已接受并重新汇编。可撤销。');addChat('assistant','代码修改已接受，模型机已重新装载。','操作记录');updateControls();};
$('rejectDiff').onclick=()=>{pendingDiff=null;setEditorView('code');updateControls();toast('已拒绝建议，原始程序未更改。');};
$('undoBtn').onclick=()=>{if(!lastUndo)return;let x=lastUndo;lastUndo=null;editor.value=x.source;currentExample=x.example;store('alice-example',currentExample);$('currentExample').textContent=A.EXAMPLES[currentExample]?.title||'自定义程序';$('exampleGoal').textContent=x.goal;$$('.example-btn').forEach(b=>b.classList.toggle('active',b.dataset.example===currentExample));dirty=true;breakpoints.clear();assembleProgram();toast('已撤销最近一次 AI 修改。');updateControls();};
async function sendChat(prompt=null,mode=null){
 if(chatBusy){chatAbort?.abort();return;}const p=(prompt??$('chatInput').value).trim(),m=mode||aiMode;if(!p)return;if(m==='edit'&&pendingDiff)return toast('请先接受或拒绝当前建议。');
 const src=editor.value,snapshot=cpu?JSON.parse(JSON.stringify(cpu)):null;const online=!!(apiConfig.base&&apiConfig.model);$('chatInput').value='';addChat('user',p,m==='edit'?'生成 / 修改代码':'提问');
 chatBusy=true;$('sendChat').textContent='取消';chatAbort=new AbortController();let placeholder=addChat('assistant',online?'正在请求模型…':'正在分析本地实验状态…',online?apiConfig.model:'本地教学演示');
 try{
  if(online){
   const response=await Agent.request(apiConfig,Agent.messagesFor(m,p,src,snapshot,chatHistory),{signal:chatAbort.signal});
   chatHistory.push({role:'user',content:p},{role:'assistant',content:response});
   if(m==='edit'){const proposal=Agent.parseEdit(response); if(proposal.errors.length){placeholder.textContent=proposal.explanation+'\n\n建议未通过汇编检查，未应用：\n'+proposal.errors.map(x=>'行 '+x.line+'：'+x.message).join('\n');return;}placeholder.textContent=proposal.explanation+'\n请审查编辑器中的红绿差异。';setDiff(proposal.code,proposal.explanation,src);}
   else placeholder.textContent=response;
  }else{
   const ans=Agent.localTutor(p,snapshot,m);
   if(ans.code){const assembled=A.assemble(ans.code);if(assembled.errors.length)throw Error('本地示例编译失败');placeholder.textContent=ans.explanation+'\n请审查编辑器中的红绿差异。';setDiff(ans.code,ans.explanation,src);}
   else placeholder.textContent=ans.answer;
  }
 }catch(err){placeholder.textContent='请求未完成：'+err.message;placeholder.closest('.chat-message').classList.add('error');}
 finally{chatBusy=false;chatAbort=null;$('sendChat').textContent='发送 ↑';$('chatMessages').scrollTop=$('chatMessages').scrollHeight;}
}
$('sendChat').onclick=()=>sendChat();$('chatInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendChat();}};
$$('[data-prompt]').forEach(b=>b.onclick=()=>{setAiMode(b.dataset.mode);sendChat(b.dataset.prompt,b.dataset.mode);});
$('explainCurrent').onclick=()=>{setAiMode('ask');sendChat('解释当前微操作、活跃数据通路以及发生变化的寄存器。','ask');};
$('clearChat').onclick=()=>{if(chatBusy){chatAbort?.abort();}chatHistory=[];$$('#chatMessages .chat-message').forEach(n=>n.remove());toast('已清空对话。');};
try{let config=JSON.parse(stored('alice-model')||'null');if(config){apiConfig={...apiConfig,...config,key:''};if(apiConfig.proxy&&!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(location.origin))apiConfig.proxy=false;}}catch{}
updateAI();setAiMode('ask');setMobile(innerWidth<821?'simulation':'editor');
let savedExample=stored('alice-example')||'sum';const savedCode=stored('alice-source');if(savedCode!==null&&A.EXAMPLES[savedExample]?.code!==savedCode)savedExample='custom';setSource(savedCode!==null?savedCode:A.EXAMPLES.sum.code,savedExample,A.EXAMPLES[savedExample]?.goal||'自定义程序。');
