const E=require('./electrical.js'),assert=require('assert');let n=0,s=E.initial(),t=1000;const ck=(x,msg)=>{assert(x,msg);n++};const cmd=(r,v)=>E.command(s,r,v,t),d=()=>E.refresh(s,t),advance=ms=>{t+=ms;return d()};
ck(!d().instrument,'dark');
cmd('battery','ON');cmd('apuStart','START');advance(12000);cmd('apu1','ON');cmd('apu2','ON');
ck(d().bus.every(x=>x==='APU'),'APU on both buses');
const hot=s.apuEGT; cmd('apuStart','OFF');advance(1000);ck(s.apuEGT>0&&s.apuEGT<hot,'EGT drops after stop');advance(20000);ck(s.apuRPM===0&&s.apuEGT===0,'APU stops fully');
cmd('ground','ON');cmd('cabUtil','ON');cmd('ifePass','ON'); let live=d(); ck(live.services.poweredCabUtil&&live.services.poweredIfePass,'service loads powered');
cmd('fuelFwdA','AUTO');cmd('fuelFwdB','AUTO');live=d();ck(live.fuelTransfer.fwdA&&live.fuelTransfer.fwdB,'forward fuel transfer active');
for(const mode of ['PARK','INT','LOW','HIGH']){cmd('wiper',mode);ck(d().wiper.mode===mode,'wiper '+mode)}
console.log(n+' v7 assertions passed');
