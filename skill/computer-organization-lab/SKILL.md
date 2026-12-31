---
name: computer-organization-lab
description: >-
  Teach computer organization with the ALICE A16 educational machine: assemble, execute and trace simple A16 assembly, explain CPU registers, datapaths, instruction phases, ALU, memory and flags, and generate or review safe A16 program edits; launch the bundled interactive Web lab. Use for computer architecture practical exercises and A16 simulations, not as an emulator for real x86, ARM, or RISC-V.
---

# ALICE A16 计算机组成原理实验室

Use Chinese by default when the learner uses Chinese. Prefer an observable experiment over a purely abstract explanation when a question involves the machine state.

## Model boundaries
A16 is a teaching ISA, with 16-bit words, 8-bit word addresses, R0–R7 all mutable, and unified 256-word memory. A program is assembled to actual 16-bit words. Five **sequential** phases IF/ID/EX/MEM/WB drive the model; this is not a true five-stage overlapping pipeline. See [ISA reference](references/isa.md) and [architecture](references/architecture.md) for exact encoding and behavior.

## Teaching / code workflow
1. Identify the concept (fetch, register transfer, ALU/overflow, main memory, branch, etc.) and whether the student wants an explanation, new A16 code, or an edit. If the question is independent of A16, distinguish the teaching abstraction from real architecture.
2. Write A16 assembly using only the instruction forms in the ISA reference. Use `HALT` for a terminating program. For edits, show added/removed lines and do not overwrite the user's existing source without their authorization.
3. Run the deterministic simulator before stating results. Node.js 20+:
   ```bash
   node scripts/run_lab.cjs --list
   node scripts/run_lab.cjs --example add
   node scripts/run_lab.cjs --example sum
   node scripts/run_lab.cjs --source /path/to/program.asm --microsteps 20
   node scripts/run_lab.cjs --source /path/to/program.asm --trace /path/to/trace.json
   ```
   Run from the skill folder or use absolute script paths. The CLI reports assembler errors, CPU state, output and the latest micro-operations. Never invent register values or report a successful run after a validation failure.
4. Explain how real values move through IF/ID/EX/MEM/WB. Focus on one or two salient state transitions; let students predict the next step. Distinguish signed and unsigned values, C (carry/no-borrow), and V (signed overflow). For an unresolved or nonterminating program, report the stop condition accurately.

## Browser laboratory
The full interactive Web app is bundled under `assets/web/`. Open `assets/web/index.html` in a browser or launch it with Python 3.10+:
```bash
python scripts/serve.py --directory assets/web
```
If `webbrowser.open` is unavailable, use the printed loopback URL in the supported browser. The app supports a VS Code-inspired editor, actual A16 CPU trace and source highlighting, memory/binary inspector, breakpoints, run/step/reverse/reset, and an AI sidebar.

The UI works without an API key in labeled **local demo** mode. For real open-ended AI answers, the user configures their OpenAI-compatible Chat Completions endpoint, model, and session-only key. If browser CORS prevents the call, the bundled local same-origin proxy is available. Never solicit the key in a chat, write it into code, or send it to an unapproved provider. Do not claim the local examples are model-generated.

## Delivery / reuse
For classroom demonstrations, choose one of the twelve built-in scenarios in Basic Arithmetic, Program Control, or Memory and Data. Run `--list` to discover their current keys, observation questions, and expected results; these are authoritative for the preset programs. The lab validates the actual output and relevant register, memory, flag, or skipped-instruction conditions against each preset. For a custom source, explain actual outcomes without claiming that the preset passed. For an exercise answer, include runnable source, exact output and a short trace explanation. For new teaching materials, use the machine's reference and the deterministic runner rather than generating fake examples or making unsupported hardware claims.
