#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const A=require('../assets/web/engine.js');
const args=process.argv.slice(2),opts={example:'sum',microsteps:5000,trace:null,source:null};
for(let i=0;i<args.length;i++){
  const key=args[i];
  if(key==='--help'){console.log('Usage: node run_lab.cjs [--list | --example KEY | --source file.asm] [--microsteps N] [--trace output.json]');process.exit(0);}
  if(key==='--list'){console.log(JSON.stringify(A.SCENE_GROUPS.map(g=>({title:g.title,scenarios:g.keys.map(key=>({key,title:A.EXAMPLES[key].title,goal:A.EXAMPLES[key].goal,observe:A.EXAMPLES[key].observe,expected:A.EXAMPLES[key].expected}))})),null,2));process.exit(0);}
  const map={'--example':'example','--source':'source','--microsteps':'microsteps','--trace':'trace'};
  if(!map[key]||i+1===args.length){console.error('Invalid argument: '+key);process.exit(2);}
  opts[map[key]]=args[++i];
}
let source;
try{source=opts.source?fs.readFileSync(opts.source,'utf8'):A.EXAMPLES[opts.example]?.code;}catch(e){console.error(e.message);process.exit(2);}
if(!source){console.error('No such example or empty source');process.exit(2);}
const limit=Number(opts.microsteps);if(!Number.isInteger(limit)||limit<1||limit>50000){console.error('microsteps must be 1..50000');process.exit(2);}
const p=A.assemble(source);if(p.errors.length){console.log(JSON.stringify({ok:false,errors:p.errors},null,2));process.exit(1);}
const c=A.createCPU(p);let steps=0;while(!c.halted&&steps<limit){A.stepCPU(c);steps++;}
const result={ok:!c.error,source,halted:c.halted,reason:c.error?'runtime_error':c.halted?'halt':'microstep_limit',error:c.error,cycles:c.cycles,retired:c.instructions,stage:c.stage,nextStage:A.STAGES[c.phase],pc:c.pc,ir:c.ir,mar:c.mar,mdr:c.mdr,registers:c.reg,regHex:c.reg.map(r=>A.hex(r)),flags:c.flags,output:c.output,lastTrace:c.trace.slice(-8),scenario:opts.source?null:A.checkScenario(opts.example,c)};
if(opts.trace)fs.writeFileSync(opts.trace,JSON.stringify({...result,trace:c.trace,memory:c.mem,traceTruncated:c.cycles>c.trace.length},null,2));
console.log(JSON.stringify(result,null,2));if(c.error)process.exitCode=1;
