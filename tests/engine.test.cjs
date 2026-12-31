const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../dist/engine.js'),Agent=require('../dist/agent.js');
function machine(code){const p=A.assemble(code);assert.deepEqual(p.errors,[]);return A.createCPU(p);}
function run(code){const c=machine(code);let n=0;while(!c.halted&&n++<5000)A.stepCPU(c);assert.ok(c.halted);assert.equal(c.error,null);assert.equal(c.cycles,c.instructions*5);return c;}
test('all twelve preset experiments produce documented outcomes',()=>{
 const expected={sum:[15],memory:[42],bit:[12,3,15],flags:[32768],branch:[1],data:[30],add:[19],sub:[65531],carry:[0],jump:[11],branch_skip:[0],countdown:[3,2,1]};
 for(const [name,v] of Object.entries(expected)){const c=run(A.EXAMPLES[name].code);assert.deepEqual(c.output,v,name);assert.equal(A.checkScenario(name,c).status,'pass',name);if(name==='sum')assert.equal(c.mem[0x80],15);if(name==='memory')assert.equal(c.mem[0xa0],42);if(name==='flags')assert.deepEqual(c.flags,{Z:0,N:1,C:0,V:1});}
});
test('five actual micro stages, fetch/decode/EX/MEM/WB changes are causal',()=>{
 const c=machine('LDI R1, 7\nST R1, 0x80\nLD R2, 0x80\nHALT');
 A.stepCPU(c);assert.equal(c.stage,'IF');assert.equal(c.pc,1);assert.equal(c.mar,0);assert.equal(c.ir,c.mem[0]);assert.equal(c.reg[1],0);
 A.stepCPU(c);assert.equal(c.stage,'ID');assert.equal(c.decoded.name,'LDI');A.stepCPU(c);assert.equal(c.stage,'EX');assert.equal(c.latch.result,7);assert.equal(c.reg[1],0);
 A.stepCPU(c);assert.equal(c.stage,'MEM');assert.equal(c.reg[1],0);A.stepCPU(c);assert.equal(c.stage,'WB');assert.equal(c.reg[1],7);
 for(let i=0;i<3;i++)A.stepCPU(c);assert.equal(c.mem[0x80],0);A.stepCPU(c);assert.equal(c.stage,'MEM');assert.equal(c.mem[0x80],7);assert.equal(c.bus.control,'MEM_WRITE');A.stepCPU(c);
 for(let i=0;i<4;i++)A.stepCPU(c);assert.equal(c.reg[2],0);assert.equal(c.mdr,7);A.stepCPU(c);assert.equal(c.reg[2],7);
});
test('branch commits at WB only',()=>{let c=machine('JMP end\nNOP\nend: HALT');for(let i=0;i<4;i++)A.stepCPU(c);assert.equal(c.pc,1);A.stepCPU(c);assert.equal(c.pc,2);});
test('ALU flags and wrapping',()=>{
 assert.deepEqual(A.alu('ADD',0xffff,1).flags,{Z:1,N:0,C:1,V:0});
 assert.deepEqual(A.alu('ADD',0x7fff,1).flags,{Z:0,N:1,C:0,V:1});
 assert.deepEqual(A.alu('SUB',0,1).flags,{Z:0,N:1,C:0,V:0});
 assert.deepEqual(A.alu('CMP',1,1).flags,{Z:1,N:0,C:1,V:0});
 assert.equal(run('LDI R0, 0\nADDI R0, -1\nOUT R0\nHALT').output[0],65535);
});
test('assembler validates invalid input and addresses instead of eval',()=>{
 for(const code of ['BAD R1','LDI R8, 1','LDI R1, 256','ADDI R1, 128','JMP missing','LD R1, 256','.org 256\nHALT','x: NOP\nx: HALT','.org 1\nHALT\n.org 1\nNOP','LDI R1, alert(1)'])assert.ok(A.assemble(code).errors.length,code);
 const p=A.assemble('.org 0xFF\nHALT');assert.equal(p.entry,255);assert.equal(A.createCPU(p).pc,255);
});
test('invalid opcode fails cleanly, self-modifying memory honored',()=>{
 const c=machine('NOP\nHALT');c.mem[0]=31<<11;A.stepCPU(c);A.stepCPU(c);assert.match(c.error,/非法操作码/);
 const d=machine('LDI R1, 0\nST R1, 0x03\nJMP 3\nHALT');for(let i=0;i<16;i++)A.stepCPU(d);A.stepCPU(d);assert.equal(d.decoded.name,'NOP');
});
test('diff is reversible and highlights additions/removals',()=>{const rows=Agent.diff('a\nb\nc','a\nx\nc\nd');assert.deepEqual(rows.filter(x=>x.type!=='del').map(x=>x.text),['a','x','c','d']);assert.deepEqual(rows.filter(x=>x.type!=='add').map(x=>x.text),['a','b','c']);});
test('model config and mocked Chat Completions transport',async()=>{
 assert.equal(Agent.endpoint('https://example.com/v1'),'https://example.com/v1/chat/completions');assert.throws(()=>Agent.endpoint('http://evil.com'));assert.throws(()=>Agent.endpoint('https://u:p@example.com'));
 let requested;
 const reply=await Agent.request({base:'https://example.com/v1',model:'test-model',key:'test-key'},[{role:'user',content:'hi'}],{fetcher:async(url,opts)=>{requested={url,opts};return {ok:true,json:async()=>({choices:[{message:{content:'OK'}}]})}}});
 assert.equal(reply,'OK');assert.equal(requested.url,'https://example.com/v1/chat/completions');assert.equal(requested.opts.headers.Authorization,'Bearer test-key');assert.equal(JSON.parse(requested.opts.body).model,'test-model');
 await assert.rejects(()=>Agent.request({base:'https://example.com/v1',model:'test'},[],{fetcher:async()=>({ok:false,status:401})}),/401/);
});
test('model output assembly check and offline change proposal',()=>{
 assert.deepEqual(Agent.parseEdit(JSON.stringify({explanation:'ok',code:'HALT'})).errors,[]);assert.ok(Agent.parseEdit(JSON.stringify({explanation:'bad',code:'JUMP R99'})).errors.length);assert.throws(()=>Agent.parseEdit('not JSON'));
 const proposed=Agent.localTutor('生成1到10的求和代码',null,'edit');assert.deepEqual(run(proposed.code).output,[55]);assert.ok(Agent.localTutor('任意未知修改',null,'edit').answer);
});

test('scenario groups cover all presets; pending and incorrect states cannot pass',()=>{const keys=A.SCENE_GROUPS.flatMap(g=>g.keys);assert.deepEqual([...keys].sort(),Object.keys(A.EXAMPLES).sort());const c=machine(A.EXAMPLES.add.code);assert.equal(A.checkScenario('add',c).status,'pending');assert.equal(A.checkScenario('unknown',c).status,'unavailable');const finished=run(A.EXAMPLES.add.code);finished.reg[3]=20;assert.equal(A.checkScenario('add',finished).status,'fail');assert.match(A.checkScenario('add',finished).failures[0],/R3/);});
