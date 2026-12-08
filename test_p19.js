'use strict';
const assert=require('node:assert/strict');
const E=require('./electrical');

const s=E.initial();
assert.equal(s.gpu,true);
assert.equal(s.gpuConnected,true);
assert.equal(s.gpuDoorOpen,true);
assert.equal(E.available(s,'GPU'),true);

// External power can be selected only when the GPU cart and P19 cable are both available.
assert.equal(E.command(s,'ground','ON'),'');
assert(E.derive(s).bus.includes('GPU'));
assert.match(E.command(s,'gpuDisconnect',''),/GRD PWR/);
assert.equal(s.gpuConnected,true);

E.command(s,'ground','OFF');
assert.equal(E.command(s,'gpuDisconnect',''),'Кабель GPU отсоединён от P19.');
assert.equal(s.gpuConnected,false);
assert.equal(E.available(s,'GPU'),false);
assert.equal(E.derive(s).lamp.GROUND_AVAILABLE,false);
assert.match(E.command(s,'ground','ON'),/P19/);

assert.equal(E.command(s,'gpuDoor','CLOSE'),'');
assert.equal(s.gpuDoorOpen,false);
assert.match(E.command(s,'gpuConnect',''),/Открой лючок/);
assert.equal(s.gpuConnected,false);
assert.equal(E.command(s,'gpuDoor','OPEN'),'');
assert.equal(E.command(s,'gpuConnect',''),'Кабель GPU подключён к разъёму P19.');
assert.equal(s.gpuConnected,true);
assert.equal(E.available(s,'GPU'),true);
assert.match(E.command(s,'gpuDoor','CLOSE'),/отсоедини кабель/);

s.gpu=false;
assert.equal(E.available(s,'GPU'),false);
E.command(s,'ground','OFF');
E.command(s,'gpuDisconnect','');
assert.match(E.command(s,'gpuConnect',''),/недоступен/);
console.log('P19: доступность GPU, подключение кабеля, блокировки под нагрузкой и состояние GRD POWER — OK');
