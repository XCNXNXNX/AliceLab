/* ALICE A16 teaching CPU — original, deterministic, unified word-addressed memory. */
(function(root){
"use strict";
const SPEC=[
 ['NOP',0,'none','空操作'],['LDI',1,'ri','装入 8 位无符号立即数'],['LUI',2,'ri','装入高 8 位，低位清零'],
 ['MOV',3,'rr','寄存器传送'],['ADD',4,'rrr','16 位加法'],['ADDI',5,'rsi','有符号 8 位立即数加法'],
 ['SUB',6,'rrr','16 位减法'],['AND',7,'rrr','按位与'],['OR',8,'rrr','按位或'],['XOR',9,'rrr','按位异或'],
 ['SHL',10,'rrr','逻辑左移'],['SHR',11,'rrr','逻辑右移'],['CMP',12,'rr','比较（仅更新标志）'],
 ['LD',13,'ra','读取存储器'],['ST',14,'ra','写入存储器'],['JMP',15,'a','无条件跳转'],
 ['JZ',16,'a','零标志为 1 跳转'],['JNZ',17,'a','零标志为 0 跳转'],['JC',18,'a','进位标志为 1 跳转'],
 ['JN',19,'a','负数标志为 1 跳转'],['JV',20,'a','溢出标志为 1 跳转'],
 ['OUT',21,'r','输出寄存器数值'],['HALT',22,'none','停止处理器']
].map(([name,op,form,description])=>({name,op,form,description}));
const BYNAME=Object.fromEntries(SPEC.map(o=>[o.name,o])), BYOP=Object.fromEntries(SPEC.map(o=>[o.op,o]));
const MASK=65535, STAGES=['IF','ID','EX','MEM','WB'];
const STAGE_CN={IF:'取指',ID:'译码',EX:'执行',MEM:'访存',WB:'写回'};
const hex=(v,n=4)=>'0x'+(v>>>0).toString(16).toUpperCase().padStart(n,'0');
const signed=v=>v&0x8000?v-65536:v;
const reg=s=>{if(!/^R[0-7]$/i.test(s||''))throw Error('需要寄存器 R0–R7，实际为 '+(s||'空'));return Number(s[1]);};
const int=s=>{if(!/^[+-]?(?:0x[0-9a-f]+|0b[01]+|\d+)$/i.test(s||''))return null;let neg=s[0]==='-', t=s.replace(/^[+-]/,'');return (neg?-1:1)*Number(t);};
const clean=s=>s.replace(/;.*/,'').replace(/#.*/,'').trim();
function assemble(source){
 const errors=[], labels=Object.create(null), entries=[], used=new Set(), memory=new Uint16Array(256), mapping=Object.create(null);
 let pc=0, first=null;
 const report=(line,msg)=>errors.push({line,message:msg});
 const resolve=(t,min,max)=>{
   const num=int(t), val=num===null?labels[(t||'').toUpperCase()]:num;
   if(!Number.isInteger(val))throw Error('无法识别的数值或标签：'+(t||'空'));
   if(val<min||val>max)throw Error(t+' 超出范围 '+min+'…'+max);return val;
 };
 const lines=String(source).replace(/\r/g,'').split('\n');
 if(lines.length>2000)return {errors:[{line:1,message:'源文件超过 2000 行'}],memory,mapping,labels,listing:[],entry:0};
 for(let i=0;i<lines.length;i++){
   let t=clean(lines[i]); if(!t)continue; const line=i+1;
   let label=t.match(/^([A-Za-z_][A-Za-z0-9_]*):/);
   if(label){const key=label[1].toUpperCase();if(Object.hasOwn(labels,key))report(line,'重复标签 '+label[1]);else labels[key]=pc;t=t.slice(label[0].length).trim();if(!t)continue;}
   const [mn,...parts]=t.replace(/,/g,' ').split(/\s+/); const name=mn.toUpperCase();
   if(name==='.ORG'){const addr=int(parts[0]);if(parts.length!==1||!Number.isInteger(addr)||addr<0||addr>255)report(line,'.org 必须是 0–255 的数值');else pc=addr;continue;}
   if(pc<0||pc>255){report(line,'地址超出 256 字存储器');continue;}
   if(used.has(pc)){report(line,'地址 '+hex(pc,2)+' 已被占用');continue;}
   used.add(pc);entries.push({line,address:pc,name,parts,text:t});if(name!=='.WORD'&&first===null)first=pc;pc++;
 }
 const listing=[];
 for(const e of entries){
   try{
     if(e.name==='.WORD'){if(e.parts.length!==1)throw Error('.word 仅接受一个数值或标签');memory[e.address]=resolve(e.parts[0],-32768,65535)&MASK;listing.push({...e,word:memory[e.address],data:true});mapping[e.address]=e.line;continue;}
     const spec=BYNAME[e.name];if(!spec)throw Error('不支持的指令：'+e.name);
     const [a,b,c]=e.parts;let w=spec.op<<11, n=({none:0,r:1,a:1,ri:2,rsi:2,ra:2,rr:2,rrr:3})[spec.form];
     if(e.parts.length!==n)throw Error(e.name+' 需要 '+n+' 个操作数');
     switch(spec.form){
       case 'r':w|=reg(a)<<8;break;
       case 'a':w|=resolve(a,0,255);break;
       case 'ri':w|=(reg(a)<<8)|resolve(b,0,255);break;
       case 'rsi':w|=(reg(a)<<8)|(resolve(b,-128,127)&255);break;
       case 'ra':w|=(reg(a)<<8)|resolve(b,0,255);break;
       case 'rr':w|=(reg(a)<<8)|(reg(b)<<5);break;
       case 'rrr':w|=(reg(a)<<8)|(reg(b)<<5)|(reg(c)<<2);break;
     }
     memory[e.address]=w;mapping[e.address]=e.line;listing.push({...e,word:w,data:false});
   }catch(err){report(e.line,err.message);}
 }
 if(first===null)report(1,'至少需要一条指令');
 return {errors,labels,memory,mapping,listing,entry:first??0};
}
function decode(word){
 const op=(word>>>11)&31,spec=BYOP[op];if(!spec)throw Error('非法操作码 '+op+'（机器字 '+hex(word)+'）');
 const rd=(word>>8)&7,rs=(word>>5)&7,rt=(word>>2)&7,imm=word&255,simm=imm&128?imm-256:imm;
 const fmt={none:'',r:'R'+rd,a:hex(imm,2),ri:'R'+rd+', '+imm,rsi:'R'+rd+', '+simm,ra:'R'+rd+', '+hex(imm,2),rr:'R'+rd+', R'+rs,rrr:'R'+rd+', R'+rs+', R'+rt};
 return {...spec,rd,rs,rt,imm,simm,text:spec.name+(fmt[spec.form]?' '+fmt[spec.form]:'')};
}
const flags=(val,c=0,v=0)=>({Z:+((val&MASK)===0),N:+!!(val&32768),C:+!!c,V:+!!v});
function alu(op,a,b,previousC=0){
 let raw=0,c=0,v=0,n=b&15;
 switch(op){
 case 'ADD':case 'ADDI':raw=a+b;c=raw>MASK;v=!!((~(a^b)&(a^raw)&32768));break;
 case 'SUB':case 'CMP':raw=a-b;c=a>=b;v=!!((a^b)&(a^raw)&32768);break;
 case 'AND':raw=a&b;break;case 'OR':raw=a|b;break;case 'XOR':raw=a^b;break;
 case 'SHL':raw=a<<n;c=n?((a>>>(16-n))&1):previousC;break;
 case 'SHR':raw=a>>>n;c=n?((a>>>(n-1))&1):previousC;break;
 default:throw Error('未知 ALU 运算 '+op);
 }
 const result=raw&MASK;return {result,flags:flags(result,c,v),a,b,op};
}
function createCPU(program){
 if(program.errors.length)throw Error('汇编失败');
 return {mem:Array.from(program.memory),reg:Array(8).fill(0),pc:program.entry,ir:0,mar:0,mdr:0,flags:{Z:0,N:0,C:0,V:0},phase:0,stage:'READY',cycles:0,instructions:0,currentAddr:null,currentLine:null,decoded:null,latch:{},alu:null,bus:{address:null,data:null,control:'IDLE'},active:[],changes:[],trace:[],output:[],halted:false,error:null,message:'程序已装入存储器，下一步取指。',mapping:{...program.mapping}};
}
function stepCPU(cpu){
 if(cpu.halted||cpu.error)return false;
 const stage=STAGES[cpu.phase], before={reg:[...cpu.reg],pc:cpu.pc,flags:{...cpu.flags}}, changedMem=[];let msg='',active=[],control='IDLE',address=null,data=null;
 const d=cpu.decoded, L=cpu.latch, R=cpu.reg;
 const setReg=(r,val)=>{R[r]=val&MASK;};
 try{
 if(stage==='IF'){
  cpu.currentAddr=cpu.pc;cpu.currentLine=cpu.mapping[cpu.pc]??null;cpu.mar=cpu.pc;cpu.mdr=cpu.mem[cpu.mar];cpu.ir=cpu.mdr;
  address=cpu.mar;data=cpu.mdr;control='MEM_READ · IR_LOAD · PC_INC';active=['pc','mar','memory','mdr','ir','bus'];
  cpu.pc=(cpu.pc+1)&255;cpu.decoded=null;cpu.latch={};cpu.alu=null;
  msg='MAR ← PC = '+hex(address,2)+'；MDR ← M[MAR] = '+hex(data)+'；IR ← MDR，PC ← '+hex(cpu.pc,2)+'。';
 }else if(stage==='ID'){
  cpu.decoded=decode(cpu.ir);let o=cpu.decoded;cpu.latch={rd:o.rd,rs:o.rs,rt:o.rt,operandA:R[o.rs],operandB:R[o.rt],destValue:R[o.rd],imm:o.imm,simm:o.simm};
  if(o.name==='CMP'){cpu.latch.operandA=R[o.rd];cpu.latch.operandB=R[o.rs];}
  if(o.name==='MOV')cpu.latch.operandA=R[o.rs];
  if(o.name==='ADDI'){cpu.latch.operandA=R[o.rd];cpu.latch.operandB=o.simm&MASK;}
  active=['ir','control'];if(['rr','rrr','rsi','r','ra'].includes(o.form))active.push('registers');
  control='DECODE · REG_READ';msg='控制单元解析 '+o.text+'（opcode '+o.op+'），锁存所需操作数。';
 }else if(stage==='EX'){
  const A=L.operandA,B=L.operandB; active=['control'];control='EXEC';
  if(['ADD','ADDI','SUB','CMP','AND','OR','XOR','SHL','SHR'].includes(d.name)){
    cpu.alu=alu(d.name,A,B,cpu.flags.C);L.result=cpu.alu.result;L.flags=cpu.alu.flags;
    active.push('registers','alu');control='ALU_'+d.name;msg='ALU：'+hex(A)+' '+d.name+' '+hex(B)+' = '+hex(L.result)+'；下一步保存标志。';
  }else if(d.name==='LDI'||d.name==='LUI'||d.name==='MOV'){
    L.result=d.name==='MOV'?A:d.name==='LUI'?d.imm<<8:d.imm;active.push('alu','registers');cpu.alu={op:d.name,a:d.name==='MOV'?A:d.imm,b:0,result:L.result};msg='形成待写回数值 '+hex(L.result)+'。';control='VALUE_SELECT';
  }else if(d.name==='LD'||d.name==='ST'){
    L.address=d.imm;L.storeValue=L.destValue;active.push('alu','mar');control='ADDR_SELECT';msg='有效地址 = '+hex(L.address,2)+'（直接寻址）。';
  }else if(['JMP','JZ','JNZ','JC','JN','JV'].includes(d.name)){
    L.branch=d.name==='JMP'||(d.name==='JZ'&&cpu.flags.Z===1)||(d.name==='JNZ'&&cpu.flags.Z===0)||(d.name==='JC'&&cpu.flags.C===1)||(d.name==='JN'&&cpu.flags.N===1)||(d.name==='JV'&&cpu.flags.V===1);
    L.target=d.imm;active.push('flags','pc');control=L.branch?'BRANCH_TAKEN':'BRANCH_NOT_TAKEN';msg=L.branch?'跳转条件成立，目标 PC = '+hex(L.target,2)+'（写回时更新）。':'跳转条件不成立，保持顺序 PC。';
  }else if(d.name==='OUT'){L.out=L.destValue;active.push('registers','io');msg='选取 R'+d.rd+' 的值 '+hex(L.out)+' 送往输出设备。';}
  else msg=d.name==='HALT'?'识别停止指令，写回阶段停止。':'无需运算（NOP）。';
 }else if(stage==='MEM'){
  if(d.name==='LD'||d.name==='ST'){cpu.mar=L.address;address=L.address;active=['mar','memory','mdr','bus','control'];
    if(d.name==='LD'){cpu.mdr=cpu.mem[address];L.result=cpu.mdr;data=cpu.mdr;control='MEM_READ';msg='MDR ← M['+hex(address,2)+'] = '+hex(data)+'。';}
    else {cpu.mdr=L.storeValue;data=cpu.mdr;let prev=cpu.mem[address];cpu.mem[address]=data;changedMem.push({address,old:prev,value:data});control='MEM_WRITE';msg='M['+hex(address,2)+'] ← MDR = '+hex(data)+'。';}
  }else {active=['control'];control='NO_MEM';msg='此指令无需访问数据存储器。';}
 }else if(stage==='WB'){
    active=['control'];control='COMMIT';
    if(['LDI','LUI','MOV','ADD','ADDI','SUB','AND','OR','XOR','SHL','SHR','LD'].includes(d.name)){setReg(d.rd,L.result);active.push('registers');msg='R'+d.rd+' ← '+hex(R[d.rd])+' ('+R[d.rd]+')。';}
    else msg='指令退休。';
    if(L.flags){cpu.flags={...L.flags};active.push('flags');msg+=' 标志 Z/N/C/V 已更新。';}
    if(L.branch){cpu.pc=L.target;active.push('pc');msg='PC ← '+hex(cpu.pc,2)+'，完成跳转。';}
    if(d.name==='OUT'){cpu.output.push(L.out);active.push('io');msg='输出 '+L.out+'（'+hex(L.out)+'）。';}
    if(d.name==='HALT'){cpu.halted=true;active.push('control');control='HALT';msg='HALT：程序已停止。';}
    cpu.instructions++;
 }
 cpu.stage=stage;cpu.phase=(cpu.phase+1)%5;cpu.cycles++;cpu.active=active;cpu.bus={address,data,control};
 cpu.changes=[...cpu.reg.map((value,i)=>value!==before.reg[i]?{name:'R'+i,old:before.reg[i],value}:null).filter(Boolean),...changedMem.map(m=>({name:'M['+hex(m.address,2)+']',old:m.old,value:m.value,address:m.address})), ...(before.pc!==cpu.pc?[{name:'PC',old:before.pc,value:cpu.pc}]:[]),...Object.keys(cpu.flags).filter(k=>cpu.flags[k]!==before.flags[k]).map(k=>({name:k,old:before.flags[k],value:cpu.flags[k]}))];
 cpu.message=msg;cpu.trace.push({cycle:cpu.cycles,instructions:cpu.instructions,stage,addr:cpu.currentAddr,line:cpu.currentLine,opcode:cpu.decoded?.name||'',text:msg,changes:cpu.changes.map(x=>({...x})),bus:{...cpu.bus}});if(cpu.trace.length>1500)cpu.trace.shift();return true;
 }catch(err){cpu.error=err.message;cpu.halted=true;cpu.stage=stage;cpu.active=['control','ir'];cpu.message='运行异常：'+err.message;return false;}
}
const EXAMPLES={
 sum:{title:'累加求和 1–5',goal:'观察循环、ALU、条件跳转和写回。最终 R1 = 15，存储器 0x80 = 15。',code:`; A16 · 1 + 2 + 3 + 4 + 5
; R1 = accumulator / R2 = counter
LDI R1, 0
LDI R2, 1
LDI R3, 6
loop:
ADD R1, R1, R2
ADDI R2, 1
CMP R2, R3
JNZ loop
ST R1, 0x80
OUT R1
HALT`},
 memory:{title:'存储器读写',goal:'体验地址总线、数据总线和控制信号。最终 R3 = 42，M[0xA0] = 42。',code:`; Store and load
LDI R1, 21
ADD R2, R1, R1
ST R2, 0xA0
LD R3, 0xA0
OUT R3
HALT`},
 bit:{title:'位运算与移位',goal:'查看二进制、按位与及逻辑移位。输出 12、3、15。',code:`; Binary operation lab
LDI R1, 0b1100
LDI R2, 0b0011
LDI R3, 2
AND R4, R1, R2
OR R5, R1, R2
SHR R6, R1, R3
OUT R1
OUT R6
OUT R5
HALT`},
 flags:{title:'补码与溢出',goal:'0x7FFF + 1 = 0x8000；N=1、V=1、C=0。观察 JV。',code:`; Signed overflow
LUI R1, 0x7F
ADDI R1, 127
ADDI R1, 127
ADDI R1, 1
ADDI R1, 1
JV overflow
HALT
overflow:
OUT R1
HALT`},
 branch:{title:'条件跳转：条件成立',goal:'比较 8 和 8，Z 置位，跳过错误路径并输出 1。',code:`; Conditional branch
LDI R1, 8
LDI R2, 8
CMP R1, R2
JZ equal
LDI R3, 0
JMP end
equal:
LDI R3, 1
end:
OUT R3
HALT`},
 data:{title:'机器码与数据段',goal:'统一存储器中程序和数据共存；读取标签 DATA。输出 30。',code:`; Von Neumann memory
LD R1, DATA
LD R2, NEXT
ADD R3, R1, R2
OUT R3
HALT
.org 0xA0
DATA: .word 12
NEXT: .word 18`}
};
// Preset scenarios are actual assembly programs, not prerecorded animations.
Object.assign(EXAMPLES,{
 add:{title:'加法：12 + 7',goal:'用 ADD 将两个 16 位寄存器相加，观察 ALU 与写回。',code:`; 实验 01 · 基本加法
LDI R1, 12
LDI R2, 7
ADD R3, R1, R2
OUT R3
HALT`},
 sub:{title:'减法：9 − 14',goal:'SUB 产生负数；观察 16 位补码、借位与 N 标志。',code:`; 实验 02 · 基本减法
LDI R1, 9
LDI R2, 14
SUB R3, R1, R2
OUT R3
HALT`},
 carry:{title:'加法进位：FFFF + 1',goal:'16 位无符号上限加 1，观察回绕、C 与 Z 标志。',code:`; 实验 03 · 无符号进位
LUI R1, 0xFF
ADDI R1, 127
ADDI R1, 127
ADDI R1, 1
ADDI R1, 1
OUT R1
HALT`},
 jump:{title:'无条件跳转 JMP',goal:'观察 PC 在 WB 改写；JMP 跨越本来会顺序取指的语句。',code:`; 实验 · 无条件跳转
LDI R1, 11
JMP done
LDI R1, 99 ; 这条不会执行
done:
OUT R1
HALT`},
 branch_skip:{title:'条件跳转：条件不成立',goal:'CMP 比较 8 与 9；Z=0 时 JZ 不跳转，程序走顺序路径。',code:`; 实验 · 条件不成立
LDI R1, 8
LDI R2, 9
CMP R1, R2
JZ equal
LDI R3, 0
JMP end
equal:
LDI R3, 1
end:
OUT R3
HALT`},
 countdown:{title:'循环：倒计时 3→1',goal:'以 ADDI R1,-1 改变计数，再用 JNZ 循环，Z=1 时退出。',code:`; 实验 · 倒计时循环
LDI R1, 3
loop:
OUT R1
ADDI R1, -1
JNZ loop
HALT`}
});
const SCENE_GROUPS=[
 {title:'01 · 基础运算',keys:['add','sub','carry','flags','bit']},
 {title:'02 · 程序控制',keys:['jump','branch','branch_skip','countdown','sum']},
 {title:'03 · 存储与数据',keys:['memory','data']}
];
const SCENE_DETAILS={
 add:{observe:'停在 ADD 的 EX：ALU 已算出 19，但 R3 何时才更新？',expected:'OUT 19；R3=0x0013；Z/N/C/V=0/0/0/0',output:[19],registers:{3:19},flags:{Z:0,N:0,C:0,V:0}},
 sub:{observe:'查看 SUB 的 EX 和 WB，再切换寄存器进制：为何 65531 与 −5 表示同一机器字？',expected:'OUT 65531（有符号 −5）；R3=0xFFFB；N=1、C=0',output:[65531],registers:{3:65531},flags:{Z:0,N:1,C:0,V:0}},
 carry:{observe:'最后一次 ADDI 的 ALU 结果如何从 0xFFFF 回到 0？比较 C 与 V。',expected:'OUT 0；R1=0；Z=1、C=1、V=0',output:[0],registers:{1:0},flags:{Z:1,N:0,C:1,V:0}},
 flags:{observe:'最后一次 ADDI 使 0x7FFF 变为 0x8000，观察 V 并验证 JV 跳转。',expected:'OUT 32768（有符号 −32768）；N=V=1、C=0',output:[32768],registers:{1:32768},flags:{Z:0,N:1,C:0,V:1}},
 bit:{observe:'比较 AND、OR 和 SHR 的运算结果；尝试切换 BIN 显示。',expected:'OUT 12、3、15；R4=0，R6=3，R5=15',output:[12,3,15],registers:{4:0,5:15,6:3}},
 jump:{observe:'观察 JMP 的 EX 与 WB：哪一阶段改写 PC？第 4 行 LDI 会被跳过。',expected:'OUT 11；R1=11；地址 0x02 的 LDI 未执行',output:[11],registers:{1:11},notFetched:[2]},
 branch:{observe:'CMP 写回 Z=1 后，JZ 是否改变 PC？与条件不成立场景比较。',expected:'OUT 1；R3=1；Z=1',output:[1],registers:{3:1},flags:{Z:1},notFetched:[4]},
 branch_skip:{observe:'CMP 写回 Z=0 后，观察 JZ 不跳转；顺序执行至 OUT。',expected:'OUT 0；R3=0；Z=0，跳过 equal 分支',output:[0],registers:{3:0},flags:{Z:0},notFetched:[6]},
 countdown:{observe:'跟踪 PC 在 OUT 与 JNZ 之间反复跳转；最后一次 ADDI 使 Z=1。',expected:'OUT 3、2、1；R1=0；Z=1',output:[3,2,1],registers:{1:0},flags:{Z:1}},
 sum:{observe:'每轮 ADD 更新 R1，CMP 和 JNZ 控制退出；最后 ST 将和写入 0x80。',expected:'OUT 15；R1=15，M[0x80]=15',output:[15],registers:{1:15},memory:{128:15}},
 memory:{observe:'比较 ST 与 LD 的 MEM 阶段，确认 M[0xA0] 何时变化；LD 到 WB 才更新 R3。',expected:'OUT 42；R3=42，M[0xA0]=42',output:[42],registers:{3:42},memory:{160:42}},
 data:{observe:'在机器码页定位 .org 0xA0；LD 与 IF 为什么使用同一套主存？',expected:'OUT 30；R3=30，M[0xA0]=12，M[0xA1]=18',output:[30],registers:{3:30},memory:{160:12,161:18}}
};
for(const [key,meta] of Object.entries(SCENE_DETAILS))Object.assign(EXAMPLES[key],meta);
function checkScenario(key,cpu){
 const e=EXAMPLES[key];if(!e||!cpu)return {status:'unavailable',failures:[]};
 if(cpu.error)return {status:'fail',failures:[cpu.error]};
 if(!cpu.halted)return {status:'pending',failures:[]};
 const failures=[];
 if(JSON.stringify(cpu.output)!==JSON.stringify(e.output))failures.push('输出：期望 '+e.output.join('、')+'，实际 '+cpu.output.join('、'));
 for(const [r,v] of Object.entries(e.registers||{}))if(cpu.reg[r]!==v)failures.push('R'+r+' 期望 '+hex(v)+'，实际 '+hex(cpu.reg[r]));
 for(const [addr,v] of Object.entries(e.memory||{}))if(cpu.mem[addr]!==v)failures.push('M['+hex(+addr,2)+'] 期望 '+hex(v)+'，实际 '+hex(cpu.mem[addr]));
 for(const [flag,v] of Object.entries(e.flags||{}))if(cpu.flags[flag]!==v)failures.push(flag+' 期望 '+v+'，实际 '+cpu.flags[flag]);
 for(const addr of e.notFetched||[])if(cpu.trace.some(t=>t.stage==='IF'&&t.addr===addr))failures.push('不应取指 '+hex(addr,2));
 return {status:failures.length?'fail':'pass',failures};
}
const ISA_TEXT=SPEC.map(s=>s.name+' '+({none:'',r:'Rd',a:'addr',ri:'Rd, imm8(unsigned)',rsi:'Rd, simm8(-128..127)',ra:'Rd, addr8',rr:'Rd, Rs',rrr:'Rd, Rs, Rt'}[s.form])+' : '+s.description).join('\n');
const api={SPEC,STAGES,STAGE_CN,assemble,decode,createCPU,stepCPU,alu,hex,signed,EXAMPLES,SCENE_GROUPS,checkScenario,ISA_TEXT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.A16=api;
})(typeof globalThis!=='undefined'?globalThis:this);
