# A16 指令集参考

| opcode (binary) | 汇编语法 | 语义 |
|---|---|---|
| 00000 | NOP  | 空操作 |
| 00001 | LDI Rd, imm8 | 装入 8 位无符号立即数 |
| 00010 | LUI Rd, imm8 | 装入高 8 位，低位清零 |
| 00011 | MOV Rd, Rs | 寄存器传送 |
| 00100 | ADD Rd, Rs, Rt | 16 位加法 |
| 00101 | ADDI Rd, simm8 | 有符号 8 位立即数加法 |
| 00110 | SUB Rd, Rs, Rt | 16 位减法 |
| 00111 | AND Rd, Rs, Rt | 按位与 |
| 01000 | OR Rd, Rs, Rt | 按位或 |
| 01001 | XOR Rd, Rs, Rt | 按位异或 |
| 01010 | SHL Rd, Rs, Rt | 逻辑左移 |
| 01011 | SHR Rd, Rs, Rt | 逻辑右移 |
| 01100 | CMP Rd, Rs | 比较（仅更新标志） |
| 01101 | LD Rd, addr | 读取存储器 |
| 01110 | ST Rd, addr | 写入存储器 |
| 01111 | JMP addr | 无条件跳转 |
| 10000 | JZ addr | 零标志为 1 跳转 |
| 10001 | JNZ addr | 零标志为 0 跳转 |
| 10010 | JC addr | 进位标志为 1 跳转 |
| 10011 | JN addr | 负数标志为 1 跳转 |
| 10100 | JV addr | 溢出标志为 1 跳转 |
| 10101 | OUT Rd | 输出寄存器数值 |
| 10110 | HALT  | 停止处理器 |

立即数 LDI/LUI 0–255，ADDI -128..127，地址 0–255。R0–R7 皆可写。LDI 零扩展，LUI 高字节，低字节清零；SHL/SHR 取 Rt 的低 4 位。CMP Rd, Rs 计算 Rd−Rs 但不写寄存器。ST Rd,address 将 Rd 的值写入主存。分支使用状态标志（JZ、JNZ、JC、JN、JV）；JMP 无条件。

十进制、0x 十六进制、0b 二进制；; 或 # 注释；label: 标签；.org 0xA0 切换字地址；.word value 放入一个数据字。
