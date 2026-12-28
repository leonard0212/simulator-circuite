import random,sys
random.seed(int(sys.argv[1])); n=4000; out=[]
def r(): return random.randrange(8)
dp=[0,1,2,3,4,8,10,11,13,14]
def op():
    k=random.randrange(24); d,a,b,c=r(),r(),r(),r(); s=random.randrange(2); sh=random.randrange(32); t=random.randrange(4)
    if k==0: return [random.choice([0,1,2])<<11|random.randrange(32)<<6|a<<3|d]
    if k==1: return [0x1800|random.randrange(4)<<9|b<<6|a<<3|d]
    if k==2: return [random.choice([0x2000,0x2800,0x3000,0x3800])|d<<8|random.randrange(256)]
    if k==3: return [0x4000|random.randrange(16)<<6|a<<3|d]
    if k==4: return [0xB200|random.randrange(4)<<6|a<<3|d]
    if k==5: return [0xBA00|random.choice([0,1,3])<<6|a<<3|d]
    if k in(6,7): o=random.choice(dp); return [0xEA00|o<<5|s<<4|a,(sh>>2)<<12|d<<8|(sh&3)<<6|t<<4|b]
    if k in(8,9): o=random.choice(dp); i=random.randrange(4096); 
    if k in(8,9):
        if (i>>8&7) in(1,2,3) and i>>10&3==0 and i&255==0: i|=1
        if i>>10==0 and i>>8&3 and i&255==0: i|=1
        return [0xF000|(i>>11)<<10|o<<5|s<<4|a,(i>>8&7)<<12|d<<8|i&255]
    if k==10: o=random.choice(dp); return [0xEA00|o<<5|1<<4|a,(sh>>2)<<12|15<<8|(sh&3)<<6|t<<4|b] if o in(0,4,8,13) else [0xEA4F|s<<4,(sh>>2)<<12|d<<8|(sh&3)<<6|t<<4|b]
    if k==11: i=random.randrange(65536); return [random.choice([0xF240,0xF2C0])|(i>>11&1)<<10|i>>12,(i>>8&7)<<12|d<<8|i&255]
    if k==12: i=random.randrange(4096); return [random.choice([0xF200,0xF2A0])|(i>>11)<<10|a,(i>>8&7)<<12|d<<8|i&255]
    if k==13: w=random.randrange(32-sh); return [random.choice([0xF340,0xF3C0])|a,(sh>>2)<<12|d<<8|(sh&3)<<6|w]
    if k==14: m=random.randrange(sh,32); return [0xF360|random.choice([a,15]),(sh>>2)<<12|d<<8|(sh&3)<<6|m]
    if k==15: q=random.choice([0x300,0x380]); x=random.choice([0,0x20]); z=sh if not x else max(1,sh); return [0xF000|q|x|a,(z>>2)<<12|d<<8|(z&3)<<6|random.randrange(1,31)]
    if k==16: return [0xFA00|t<<5|s<<4|a,0xF000|d<<8|b]
    if k==17: return [0xFA00|random.choice([0,1,4,5])<<4|random.choice([15]),0xF080|d<<8|random.randrange(4)<<4|b]
    if k==18: return [0xFA90|a,0xF080|d<<8|random.randrange(4)<<4|a]
    if k==19: return [0xFAB0|a,0xF080|d<<8|a]
    if k==20: return [0xFB00|a,random.choice([c,15])<<12|d<<8|random.choice([0])<<4|b]
    if k==21: return [0xFB00|a,c<<12|d<<8|1<<4|b]
    if k==22:
        while c==d: c=r()
        o=random.choice([0,2,4,6]); return [0xFB80|o<<4|a,c<<12|d<<8|b]
    if k==23: return [0xFB80|random.choice([1,3])<<4|a,0xF0F0|d<<8|b]
print('.syntax unified\n.thumb\n.section .t,"ax"\n.global _start\n.word 0x20004000\n.word st+1\n.rept 14\n.word st+1\n.endr\n.thumb_func\n_start:\nst: ldr r0,=0x40004000\n movs r1,#1\n str r1,[r0,#8]\n')
V=[0,1,0xffffffff,0x80000000,0x7fffffff,0xff,0x8000,0xffff]
for i in range(n):
    it=random.random()<.15
    o=op()
    print(' adr r8,1f\n b 2f\n .align 2\n1:'+' '.join('.word 0x%x\n'%random.choice(V+[random.getrandbits(32)]*8) for _ in range(9))+'2: ldmia r8!,{r0-r7}\n ldr r9,[r8]\n and r9,r9,#0xf8000000\n msr apsr_nzcvq,r9')
    if it: 
        cc=random.randrange(14); print(' .hword 0x%x'%(0xBF08|cc<<4))
    print(' .hword '+','.join('0x%x'%x for x in o)); print(' bl out')
    if i%60==59: print(' b 3f\n .ltorg\n3:')
print(' b .\n .ltorg\n.thumb_func\nout: mrs r10,apsr\n and r10,r10,#0xf8000000\n push {r10,lr}\n push {r0-r7}\n mov r4,sp\n movs r5,#9\n4: ldr r6,[r4],#4\n movs r7,#8\n5: ror r6,r6,#28\n and r3,r6,#15\n cmp r3,#9\n ite gt\n addgt r3,#87\n addle r3,#48\n ldr r2,=0x40004000\n6: ldr r1,[r2,#4]\n lsls r1,r1,#31\n bmi 6b\n str r3,[r2]\n subs r7,#1\n bne 5b\n subs r5,#1\n bne 4b\n movs r3,#10\n str r3,[r2]\n add sp,#32\n pop {r10,pc}\n .ltorg')
