#include <stdio.h>
#include <string.h>
#include "cm3.c"
static long cnt; u32 io_rd(u32 a,u32 n){return 0;} void io_wr(u32 a,u32 v,u32 n){ if(a==0x40004000)putchar(v); }
int main(int c,char**v){static u8 big[1<<20];(void)big;FILE*f=fopen(v[1],"rb");fread(flash,1,FL,f);reset();run(3e7);if(fault)printf("FAULT %x\n",faultpc);return 0;}
