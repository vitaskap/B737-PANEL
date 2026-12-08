'use strict';
// Educational, ground-based B737 NG dual-battery electrical model. No operating approval.
const Electrical=(()=>{
const FUEL_KEYS=['fuelL_AFT','fuelL_FWD','fuelC_L','fuelC_R','fuelR_FWD','fuelR_AFT'];
const HYD_KEYS=['hydEng1','hydElec2','hydElec1','hydEng2'];
const AIR_DEFAULT={packL:"OFF",packR:"OFF",iso:"AUTO",bleed1:"OFF",bleed2:"OFF",apuBleed:"OFF",recircL:"OFF",recircR:"OFF",trimAir:"OFF",airSource:"CONT CAB",zone0:"24",zone1:"24",zone2:"24"};
const ICE_DEFAULT={wingAnti:"OFF",engAnti1:"OFF",engAnti2:"OFF",probeA:"OFF",probeB:"OFF",win0:"OFF",win1:"OFF",win2:"OFF",win3:"OFF"};
const PRESS_DEFAULT={pressMode:"AUTO",outflow:"NEUTRAL",pressAircraftAlt:0,pressLandingAlt:0,pressCruiseAlt:35000,cabinAlt:0,cabinRate:0,diffPsi:0,outflowValve:1,pressAt:null,pressPeak:0,pressLastAlt:0,pressDescent:false,hornMuted:false};
function psiAt(altFt){altFt=Math.max(0,Math.min(41000,altFt||0));return altFt<=36089?14.696*Math.pow(1-6.87535e-6*altFt,5.2561):3.282*Math.exp(-(altFt-36089)/20806);}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
const initial=()=>({...expanded(),...AIR_DEFAULT,...ICE_DEFAULT,...PRESS_DEFAULT,fltA:'ON',fltB:'ON',spoilerA:'ON',spoilerB:'ON',altFlaps:'OFF',altFlapDrive:'OFF',yawDamper:'OFF',equipSupply:'NORM',equipExhaust:'NORM',emerLights:'ARMED',flightFault:{},equipFault:{},cvrUntil:0,pressFault:{},doors:{},windowTrip:[false,false,false,false],windowTemp:[15,15,15,15],valvePosition:[0,0,0,0],iceAt:null,windowTestUntil:0,windowTestMode:"NEUTRAL",tatUntil:0,airFault:{},airTrip:{},antiFault:{},airPressure:[0,0],airTemp:[24,24,24],airAt:null,airTestUntil:0,fuelPumps:{},fuelQty:[3200,1200,3200],fuelTemp:15,fuelFault:{},filterFault:[false,false],crossfeed:'CLOSED',crossfeedPosition:'CLOSED',crossfeedProgress:0,crossfeedAt:null,hydPumps:{hydEng1:false,hydEng2:false,hydElec1:false,hydElec2:false},hydFault:{},hydOverheat:{},hydPressure:[0,0],hydAt:null,battery:false,standby:'AUTO',tie:false,galley:false,cabUtil:false,ifePass:false,fuelFwdA:false,fuelFwdB:false,fuelAftA:false,fuelAftB:false,wiper:'PARK',dcMeter:'BAT',acMeter:'GRD PWR',gpu:true,gpuConnected:true,gpuDoorOpen:true,apu:false,apuSwitch:'OFF',apuPhase:'OFF',apuSince:0,apuRPM:0,apuEGT:0,apuFault:null,apuInject:'none',apuMaint:false,apuOffAt:null,eng:[false,false],drive:[true,true],trFault:[false,false,false],standbyFault:false,batteryFault:false,manual:[null,null],dischargeSince:null,maintUntil:0});
// Accelerated teaching model, not an engine dynamics model. 5x simulation time.
const SPEED=5;
function phase(s,p,now){s.apuPhase=p;s.apuSince=now;}
function startAPU(s,now){if(!s.battery||s.batteryFault){s.apuSwitch='ON';return 'APU: требуется доступное питание аккумулятора.';}if(s.apuPhase!=='OFF')return 'APU: цикл уже выполняется.';s.apuSwitch='ON';s.apuFault=null;s.apuOffAt=null;phase(s,'STARTING',now);return '';}
function beginStop(s,now){s.apuStopRPM=s.apuRPM;s.apuStopEGT=s.apuEGT;phase(s,'STOPPING',now);}
function stopAPU(s,now){s.apuSwitch='OFF';s.apu=false;s.manual=s.manual.map(k=>k==='APU'?null:k);s.apuOffAt=now;if(s.apuPhase==='RUNNING'){s.apuCoolEGT=s.apuEGT;phase(s,'COOLDOWN',now);}else if(s.apuPhase==='STARTING')beginStop(s,now);}
function updateAPU(s,now){
 const elapsed=()=>Math.max(0,(now-s.apuSince)/1000*SPEED);let t=elapsed();
 if(['STARTING','RUNNING','COOLDOWN'].includes(s.apuPhase)&&(!s.battery||s.batteryFault)){s.apu=false;s.apuSwitch='OFF';beginStop(s,now);t=0;}
 if(s.apuPhase==='STARTING'){let f=Math.max(0,Math.min(1,(t-4)/56));s.apuRPM=100*f;s.apuEGT=f<.1?0:f<.45?800*(f-.1)/.35:800-380*(f-.45)/.55;if(t>=60){s.apuRPM=100;s.apuEGT=420;phase(s,'RUNNING',s.apuSince+60000/SPEED);}}
 if(s.apuPhase==='RUNNING'){s.apuRPM=100;s.apuEGT=420+70*s.manual.filter(k=>k==='APU').length+(s.apuBleed==='ON'?55:0);}
 if(['STARTING','RUNNING','COOLDOWN'].includes(s.apuPhase)&&s.apuInject!=='none'){s.apuFault=s.apuInject;beginStop(s,now);}
 if(s.apuPhase==='COOLDOWN'){t=elapsed();s.apuRPM=100;let hot=s.apuCoolEGT??420;s.apuEGT=300+(hot-300)*Math.max(0,1-t/60);if(t>=60)beginStop(s,s.apuSince+60000/SPEED);}
 if(s.apuPhase==='STOPPING'){t=elapsed();let f=Math.max(0,1-t/20);s.apuRPM=(s.apuStopRPM??0)*f;s.apuEGT=(s.apuStopEGT??0)*f;if(f===0){phase(s,'OFF',now);s.apuRPM=s.apuEGT=0;}}
 if(s.apuPhase==='OFF'){s.apuRPM=0;s.apuEGT=0;}
 s.apu=s.apuPhase==='RUNNING'&&s.apuSwitch==='ON';
}
const available=(s,k)=>k==='GPU'?s.gpu&&s.gpuConnected:k==='APU'?s.apu:k==='IDG1'?s.eng[0]&&s.drive[0]:k==='IDG2'?s.eng[1]&&s.drive[1]:false;
function reconcile(s){for(let i=0;i<2;i++)if(s.manual[i]&&!available(s,s.manual[i]))s.manual[i]=null;}
const LIGHT_BUSES={landingL:'ac0',landingR:'ac1',retractL:'ac0',retractR:'ac1',taxi:'dc0',turnoffL:'ac0',turnoffR:'ac1',position:'ac0',strobe:'ac1',beacon:'ac0',wing:'ac1',wheel:'dc1',logo:'ac1'};
const newEngine=()=>({phase:'OFF',selector:'OFF',lever:'CUTOFF',n2:0,egt:20,at:null,elapsed:0,reason:'',fault:'none'});
const expanded=()=>({engines:[newEngine(),newEngine()],airborne:false,wheelSpeed:0,flapDemand:0,rollInput:0,pitchInput:0,yawInput:0,speedBrake:0,flaps:0,leading:0,standbyPressure:0,controlAt:null,lightSwitch:{},night:false,brightness:0,circuitBrightness:0,cautionSeen:[],cautionLatched:[],recallUntil:0});
function startReady(d,i){
 return d.batBus&&d.air.ductAvailable[i]&&d.air.pressure[i]>=25&&!d.air.pack.some(Boolean);
}
function engineCommand(s,d,i,key,value,now){
 const e=s.engines[i];
 if(key==='fault'){e.fault=value;return '';}
 if(key==='lever'){e.lever=value;return '';}
 if(value==='OFF'){e.selector=value;return '';}
 if(s.eng[i]||!['OFF','ABORT'].includes(e.phase)||e.n2>1)return 'Стартер недоступен до остановки двигателя.';
 if(e.lever!=='CUTOFF')return 'Перед включением стартера переведите рычаг топлива в CUTOFF.';
 if(!startReady(d,i))return 'Для стартера нужны питание, давление в коллекторе и отключённые PACK.';
 Object.assign(e,{phase:'MOTORING',selector:'GRD',elapsed:0,at:now,reason:''});
 return '';
}
function updateEngines(s,d,now){
 for(const [i,e] of s.engines.entries()){
  const dt=e.at===null?0:Math.min(1,Math.max(0,(now-e.at)/1000));
  e.at=now;
  const starting=e.phase==='MOTORING'||e.phase==='IGNITION';
  const abort=reason=>{e.phase='ABORT';e.reason=reason;e.selector='OFF';e.lever='CUTOFF';};
  if(starting){
   e.elapsed+=dt;
   if(e.selector==='OFF')abort('Стартер отключён');
   else if(!startReady(d,i))abort('Потеря питания или пускового воздуха');
   else if(e.elapsed>=24)abort('Превышено время запуска');
   else if(e.phase==='MOTORING'){
    if(e.lever==='IDLE'){
     if(e.n2<25)abort('Преждевременная подача топлива');
     else if(!d.fuel.feed[i])abort('Нет подачи топлива');
     else {e.phase='IGNITION';e.elapsed=0;}
    }else e.n2=Math.min(30,e.n2+10*dt);
   }else if(e.lever==='CUTOFF'||!d.fuel.feed[i])abort('Прекращена подача топлива');
   else {
    if(e.fault!=='noLight')e.egt=Math.min(e.fault==='hot'?800:525,e.egt+dt*(e.fault==='hot'?280:115));
    if(e.egt>=750)abort('Горячий запуск');
    else if(e.elapsed>=4&&e.fault==='noLight')abort('Нет роста EGT');
    else if(e.fault==='none'){
     e.n2=Math.min(60,e.n2+8*dt);
     if(e.n2>=56){e.selector='OFF';e.phase='ACCEL';}
    }
   }
  }else if(e.phase==='ACCEL'){
   if(e.lever==='CUTOFF'||!d.fuel.feed[i])abort('Прекращена подача топлива');
   else {
    e.n2=Math.min(60,e.n2+4*dt);
    if(e.n2===60){e.phase='RUNNING';s.eng[i]=true;}
   }
  }else if(e.phase==='RUNNING'){
   if(e.lever==='CUTOFF'||!d.fuel.feed[i]){
    s.eng[i]=false;e.selector='OFF';e.phase='SHUTDOWN';
   }else {e.n2=Math.min(60,e.n2+4*dt);e.egt+= (440-e.egt)*Math.min(1,dt);}
  }else{
   e.n2=Math.max(0,e.n2-12*dt);
   e.egt=Math.max(20,e.egt-75*dt);
   if(e.phase==='SHUTDOWN'&&e.n2===0)e.phase='OFF';
  }
 }
}
function flightState(s,ac,dc,batBus){
 const pressureOK=s.hydPressure.map(p=>p>=1300);
 const switches=[s.fltA,s.fltB];
 const main=switches.map((v,i)=>v==='ON'&&pressureOK[i]);
 const manual=switches.includes('STBY RUD');
 const automatic=!!s.flightFault.forceFight||((s.airborne||s.wheelSpeed>60)&&(s.flaps>.1||s.leading>.1)&&switches.some((v,i)=>v==='ON'&&!pressureOK[i]));
 const alternate=s.altFlaps==='ARM';
 const demand=manual||automatic||alternate;
 const powered=demand&&ac.some(Boolean)&&batBus&&!s.flightFault.stbyPress&&!s.flightFault.stbyQty;
 const ready=powered&&s.standbyPressure>=1300;
 const standbyRudder=ready&&(manual||automatic);
 const yaw=s.yawDamper==='ON'&&dc[1]&&!s.flightFault.yaw&&(main[1]?'MAIN':standbyRudder&&switches.every(v=>v==='STBY RUD')?'STBY':false);
 const spoilers=[s.spoilerA==='ON'&&pressureOK[0],s.spoilerB==='ON'&&pressureOK[1]];
 const spoilerTravel=spoilers.map((powered,i)=>powered?Math.max(s.speedBrake,i===0?-s.rollInput:s.rollInput):0);
 const rudder=standbyRudder?'STBY':main.some(Boolean)?'MAIN':'UNPOWERED';
 const surfaces={aileron:s.rollInput,elevator:s.pitchInput,rudder:rudder==='UNPOWERED'?0:s.yawInput,spoiler:spoilerTravel};
 return {surfaces,pressureOK,main,manual,automatic,alternate,demand,powered,ready,standbyRudder,yaw,spoilers,primary:main.some(Boolean)?'HYD':'MANUAL REVERSION',rudder,flaps:s.flaps,leading:s.leading,standbyPressure:s.standbyPressure,flapDrive:alternate?(ac.some(Boolean)&&dc.some(Boolean)?'ELECTRIC':'NONE'):pressureOK[1]?'HYD B':'NONE'};
}
function updateFlight(s,f,now){
 const dt=s.controlAt===null?0:Math.max(0,(now-s.controlAt)/1000);
 s.controlAt=now;
 const move=(value,target,speed)=>value+Math.sign(target-value)*Math.min(Math.abs(target-value),dt*speed);
 s.standbyPressure=move(s.standbyPressure,f.powered?3000:0,1800);
 if(f.flapDrive==='HYD B'){
  s.flaps=move(s.flaps,s.flapDemand,7);
  s.leading=move(s.leading,s.flapDemand>0?1:0,.7);
 }else if(f.alternate){
  if(f.flapDrive==='ELECTRIC'&&s.altFlapDrive!=='OFF')s.flaps=move(s.flaps,s.altFlapDrive==='DOWN'?40:0,2);
  if(f.ready&&s.altFlapDrive==='DOWN')s.leading=move(s.leading,1,.5);
 }
}
function lightsState(s,ac,dc,instrument){
 const power={ac0:ac[0],ac1:ac[1],dc0:dc[0],dc1:dc[1]};
 const active=Object.fromEntries(Object.entries(LIGHT_BUSES).map(([key,bus])=>[key,!!s.lightSwitch[key]&&power[bus]]));
 return {active,night:s.night,brightness:s.brightness,exposure:s.night?.16+(instrument?s.brightness/100*.56:0):1};
}
function cautionCauses(s,lamp,flight){
 const groups={
  'FLT CONT':['FEEL_DIFF','SPEED_TRIM','MACH_TRIM','AUTO_SLAT','STBY_QTY','STBY_PRESS',...(flight.automatic?['STBY_RUD']:[]),...(s.yawDamper==='ON'?['YAW_DAMPER']:[]),...(s.eng.some(Boolean)?['FLT_LOW_A','FLT_LOW_B']:[])],
  ELEC:['ELEC','BAT_DISCHARGE',...(s.eng.some(Boolean)?['DRIVE_1','DRIVE_2','TRANSFER_1','TRANSFER_2'].filter(k=>s.eng[Number(k.slice(-1))-1]):[])],
  FUEL:[...FUEL_KEYS.filter(k=>s.fuelPumps[k]).map(k=>k+'_LOW'),'FILTER_1','FILTER_2'],
  HYD:[...HYD_KEYS.filter(k=>s.hydPumps[k]&&(k.includes('Elec')||s.eng[Number(k.slice(-1))-1])).map(k=>k+'_LOW'),'hydElec1_OVERHEAT','hydElec2_OVERHEAT'],
  APU:['APU_FAULT','APU_OVERSPEED','APU_MAINT',...(s.apuFault==='oil'?['APU_LOW_OIL']:[])],
  'AIR COND':['PACK_0','PACK_1','BLEED_TRIP_0','BLEED_TRIP_1','WING_BODY_0','WING_BODY_1','ZONE_0','ZONE_1','ZONE_2','PRESS_FAIL'],
  'ANTI-ICE':['COWL_ANTI_0','COWL_ANTI_1','ICE_DET',...Array.from({length:4},(_,i)=>'WIN_OVHT_'+i)],
  DOORS:['DOOR_EQUIP',...Array.from({length:8},(_,i)=>'DOOR_'+i)],
  OVERHEAD:['EQUIP_SUPPLY','EQUIP_EXHAUST'].filter(()=>s.eng.some(Boolean))
 };
 const active=Object.fromEntries(Object.entries(groups).map(([group,keys])=>[group,keys.filter(k=>lamp[k])]));
 active.ENGINE=s.engines.flatMap((e,i)=>e.phase==='ABORT'?['ENG '+(i+1)+' · '+e.reason]:[]);
 return active;
}
function updateCaution(s,d){
 if(!d.instrument){s.cautionSeen=[];s.cautionLatched=[];s.recallUntil=0;return;}
 const active=Object.entries(d.caution.causes).flatMap(([group,keys])=>keys.map(key=>group+'|'+key));
 s.cautionLatched=Array.from(new Set([...s.cautionLatched,...active.filter(k=>!s.cautionSeen.includes(k))]));
 s.cautionSeen=active;
}
function derive(s,now=Date.now()){
 const selected=s.manual.map(k=>available(s,k)?k:null);let bus=selected.slice();
 if(s.tie){if(!bus[0])bus[0]=bus[1];if(!bus[1])bus[1]=bus[0];}
 else {
  if(!bus[0]&&['GPU','APU'].includes(bus[1]))bus[0]=bus[1];if(!bus[1]&&['GPU','APU'].includes(bus[0]))bus[1]=bus[0];
 }
 const ac=bus.map(Boolean),tr=[ac[0]&&!s.trFault[0],ac[1]&&!s.trFault[1],(ac[1]||ac[0])&&!s.trFault[2]];
 let dc=[tr[0],tr[1]];if(s.tie){const any=tr.some(Boolean);dc=[any,any];}else if(!dc[1]&&tr[2])dc[1]=true;
 const batOK=!s.batteryFault, normalStandby=ac[0]&&dc[0]&&!s.standbyFault;
 const alt=s.standby==='BAT'?batOK:s.standby==='AUTO'&&!normalStandby&&s.battery&&batOK;
 const stbyAC=s.standby!=='OFF'&&(s.standby==='BAT'?alt:normalStandby||alt)&&!s.standbyFault;
 const stbyDC=stbyAC, batBus=s.standby==='BAT'?batOK:s.battery&&(tr[2]||batOK), switchedHot=s.battery&&batOK,hot=batOK||ac[1];
 const instrument=s.battery&&batOK||ac.some(Boolean)||s.standby==='BAT'&&batOK;
 const charging=ac[1]&&batOK, discharging=batOK&&(alt||s.battery&&!tr[2])&&!charging;
 const batAmps=charging?-4:discharging?12:0;const elapsed=s.dischargeSince===null?0:now-s.dischargeSince;
 const cabUtilPowered=s.cabUtil&&ac.some(Boolean), ifePassPowered=s.ifePass&&ac.some(Boolean), galleyPowered=s.galley&&ac.some(Boolean);
 const fuelTransfer={fwdA:s.fuelFwdA&&dc[0],fwdB:s.fuelFwdB&&dc[0],aftA:s.fuelAftA&&dc[0],aftB:s.fuelAftB&&dc[0]};
 const lamp={BAT_DISCHARGE:s.battery&&discharging&&elapsed>=95000,TR_UNIT:s.trFault.some(Boolean),ELEC:s.trFault.some(Boolean)||s.standbyFault||s.batteryFault,STANDBY_OFF:!stbyAC||!stbyDC||!batBus,DRIVE_1:!s.eng[0]||!s.drive[0],DRIVE_2:!s.eng[1]||!s.drive[1],GROUND_AVAILABLE:s.gpu&&s.gpuConnected,TRANSFER_1:!ac[0],TRANSFER_2:!ac[1],SOURCE_1:!selected[0],SOURCE_2:!selected[1],GEN_1_OFF:bus[0]!=='IDG1',GEN_2_OFF:bus[1]!=='IDG2',APU_OFF:s.apu&&!bus.includes('APU')};
 for(const k of Object.keys(lamp))if(k!=='GROUND_AVAILABLE')lamp[k]=instrument&&lamp[k];
 const apuInd=s.battery&&!s.batteryFault&&(s.apuSwitch!=='OFF'||s.apuOffAt!==null&&now-s.apuOffAt<300000/SPEED);
 lamp.APU_MAINT=apuInd&&s.apuSwitch!=='OFF'&&s.apuMaint;
 lamp.APU_LOW_OIL=apuInd&&((s.apuPhase==='STARTING'&&s.apuRPM<55)||s.apuFault==='oil');
 lamp.APU_FAULT=apuInd&&s.apuFault==='fault';lamp.APU_OVERSPEED=apuInd&&s.apuFault==='overspeed';
 // Fuel and hydraulic subsystems; bus assignments are a teaching approximation except the documented EMDP buses.
 const fuelPumpPower={},fuelPumpPressure={},fuelBus=[0,1,0,1,0,1];
 const indication=instrument;
 for(let i=0;i<FUEL_KEYS.length;i++){const k=FUEL_KEYS[i],tank=i<2?0:i<4?1:2;fuelPumpPower[k]=!!s.fuelPumps[k]&&ac[fuelBus[i]];fuelPumpPressure[k]=fuelPumpPower[k]&&s.fuelQty[tank]>0&&!s.fuelFault[k];lamp[k+'_LOW']=indication&&!fuelPumpPressure[k]&&(tank!==1||!!s.fuelPumps[k]);}
 const crossfeedTarget=s.crossfeed==='OPEN'?1:0,crossfeedMismatch=Math.abs(s.crossfeedProgress-crossfeedTarget)>.001;
 const crossfeedTransit=batBus&&crossfeedMismatch;lamp.crossfeed_OPEN=indication&&(crossfeedMismatch?'bright':s.crossfeedPosition==='OPEN'?'dim':false);
 for(let i=0;i<2;i++){lamp['ENG_VALVE_'+(i+1)]=indication&&!s.eng[i]&&!['IGNITION','ACCEL'].includes(s.engines[i].phase)?'dim':false;lamp['SPAR_VALVE_'+(i+1)]=indication&&!s.eng[i]&&!['IGNITION','ACCEL'].includes(s.engines[i].phase)?'dim':false;lamp['FILTER_'+(i+1)]=indication&&s.filterFault[i];}
 const hydMotor={hydElec2:!!s.hydPumps.hydElec2&&ac[1]&&dc[1]&&!s.hydOverheat.hydElec2,hydElec1:!!s.hydPumps.hydElec1&&ac[0]&&dc[0]&&!s.hydOverheat.hydElec1};
 const hydPumpPressure={hydEng1:!!s.hydPumps.hydEng1&&s.eng[0]&&!s.hydFault.hydEng1,hydEng2:!!s.hydPumps.hydEng2&&s.eng[1]&&!s.hydFault.hydEng2,hydElec2:hydMotor.hydElec2&&!s.hydFault.hydElec2,hydElec1:hydMotor.hydElec1&&!s.hydFault.hydElec1};
 for(const k of HYD_KEYS){lamp[k+'_LOW']=indication&&!hydPumpPressure[k];if(k.includes('Elec'))lamp[k+'_OVERHEAT']=indication&&!!s.hydOverheat[k];}
 const hydTarget=[hydPumpPressure.hydEng1||hydPumpPressure.hydElec2?3000:0,hydPumpPressure.hydEng2||hydPumpPressure.hydElec1?3000:0];
 const leftFeed=fuelPumpPressure.fuelL_AFT||fuelPumpPressure.fuelL_FWD||fuelPumpPressure.fuelC_L,rightFeed=fuelPumpPressure.fuelR_AFT||fuelPumpPressure.fuelR_FWD||fuelPumpPressure.fuelC_R;
 const joined=s.crossfeedPosition==='OPEN'&&!crossfeedMismatch;
 const fuel={pumpPower:fuelPumpPower,pumpPressure:fuelPumpPressure,qty:s.fuelQty.slice(),temp:s.fuelTemp,indicatedTemp:ac[0]?s.fuelTemp:null,crossfeed:s.crossfeedPosition,transit:crossfeedTransit,mismatch:crossfeedMismatch,feed:[leftFeed||joined&&rightFeed,rightFeed||joined&&leftFeed]};
 const hydraulic={pumpPressure:hydPumpPressure,motor:hydMotor,target:hydTarget,pressure:s.hydPressure.slice()};
 // Pneumatic network, ground-based teaching model. GPU supplies electricity, not bleed air.
 const airControl=instrument&&batOK||dc.some(Boolean), packMode=[s.packL,s.packR], engSwitch=[s.bleed1,s.bleed2].map(v=>v==='ON');
 const wingDemand=[s.wingAnti==='ON',s.wingAnti==='ON'], engAntiDemand=[s.engAnti1==='ON',s.engAnti2==='ON'];
 const probeDemand=[s.probeA==='ON',s.probeB==='ON'], windowDemand=[0,1,2,3].map(i=>s['win'+i]==='ON');
 const isoOpen=airControl&&(s.iso==='OPEN'||s.iso==='AUTO'&&(!engSwitch.every(Boolean)||packMode.includes('OFF')));
 const engValve=engSwitch.map((v,i)=>airControl&&v&&s.eng[i]&&!s.airTrip['bleed'+i]);
 const apuValve=airControl&&s.apu&&s.apuBleed==='ON';
 const local=[engValve[0]||apuValve,engValve[1]],ductAvailable=local.map((v,i)=>v||isoOpen&&local[1-i]);
 const pack=packMode.map((v,i)=>airControl&&v!=='OFF'&&ductAvailable[i]&&!s.airTrip['pack'+i]);
 const high=pack.map((v,i)=>v&&(packMode[i]==='HIGH'||apuValve&&!engSwitch.some(Boolean)&&pack.filter(Boolean).length===1));
 const fan=[s.recircL==='AUTO'&&ac[0]&&!(packMode.every(v=>v==='HIGH')),s.recircR==='AUTO'&&ac[1]];
 const trim=airControl&&s.trimAir==='ON'&&ductAvailable.some(Boolean);
 const pressureTarget=ductAvailable.map((v,i)=>v?(apuValve&&(!engValve[i]||isoOpen&&!engValve.some(Boolean))?40:45)-(high[i]?5:pack[i]?2:0)-(engAntiDemand[i]&&s.eng[i]&&!s.antiFault['cowl'+i]?4:0)-(wingDemand[i]&&!s.antiFault['wing'+i]?8:0):0);
 const targets=[s.zone0,s.zone1,s.zone2].map(v=>v==='OFF'?24:v==='COOL'?18:v==='WARM'?30:Number(v));
 const mean=targets.reduce((a,b)=>a+b,0)/3;const tempTarget=targets.map((v,i)=>!pack.some(Boolean)?24:s.airTrip['zone'+i]?18:trim?v:mean);
 const testAir=now<s.airTestUntil;
 lamp.DUAL_BLEED=instrument&&apuValve&&(engSwitch[0]||engSwitch[1]&&isoOpen);
 for(let i=0;i<2;i++){lamp['RAM_'+(i?'R':'L')]=instrument&&pack[i];lamp['PACK_'+i]=instrument&&!!s.airTrip['pack'+i];lamp['BLEED_TRIP_'+i]=instrument&&!!s.airTrip['bleed'+i];lamp['WING_BODY_'+i]=instrument&&(testAir||!!s.airFault['wing'+i]);}
 for(let i=0;i<3;i++)lamp['ZONE_'+i]=instrument&&!!s.airTrip['zone'+i];
 const selectedTemp={'CONT CAB':s.airTemp[0],'PASS FWD':s.airTemp[1],'PASS AFT':s.airTemp[2],'SUP FWD':pack.some(Boolean)?tempTarget[1]:s.airTemp[1],'SUP AFT':pack.some(Boolean)?tempTarget[2]:s.airTemp[2],'PACK L':pack[0]?16:24,'PACK R':pack[1]?16:24}[s.airSource]??24;
 const iceInd=instrument;
 const probePower=[ac[0],ac[1]], probeActive=Array.from({length:8},(_,i)=>probeDemand[i<4?0:1]&&probePower[i<4?0:1]&&!s.antiFault['probe'+i]);
 const windowPower=[ac[0],ac[0],ac[1],ac[1]], winTest=now<s.windowTestUntil?s.windowTestMode:'NEUTRAL';
 const windowActive=windowDemand.map((v,i)=>v&&windowPower[i]&&!s.windowTrip[i]&&!s.antiFault['win'+i]&&(s.windowTemp[i]<38||winTest==='PWR TEST'));
 const engAntiTarget=engAntiDemand.map((v,i)=>v&&s.eng[i]&&airControl&&!s.antiFault['cowl'+i]);
 const wingAntiTarget=wingDemand.map((v,i)=>v&&ductAvailable[i]&&!s.antiFault['wing'+i]&&!s.airFault['wing'+i]);
 const valveTargets=[...wingAntiTarget,...engAntiTarget], wingAnti=s.valvePosition.slice(0,2).map((v,i)=>v>.98&&ductAvailable[i]), engAnti=s.valvePosition.slice(2).map((v,i)=>v>.98&&s.eng[i]);
 const valveLamp=(pos,cmd)=>!iceInd?false:Math.abs(pos-Number(cmd))>.025?'bright':pos>.98?'dim':false;
 for(let i=0;i<4;i++){lamp['WIN_OVHT_'+i]=iceInd&&windowPower[i]&&s.windowTrip[i];lamp['WIN_ON_'+i]=iceInd&&windowActive[i];}
 for(let i=0;i<8;i++)lamp['PROBE_'+i]=iceInd&&!probeActive[i]&&!(i===3&&now<s.tatUntil&&probePower[0]&&!s.antiFault.probe3);
 for(let i=0;i<2;i++){lamp['WING_VALVE_'+i]=valveLamp(s.valvePosition[i],wingDemand[i]);lamp['COWL_VALVE_'+i]=valveLamp(s.valvePosition[i+2],engAntiDemand[i]);lamp['COWL_ANTI_'+i]=iceInd&&!!s.antiFault['cowlPress'+i];}
 lamp.ICE_DET=iceInd&&!!s.antiFault.icing;
 const anti={wingDemand,wing:wingAnti,engDemand:engAntiDemand,eng:engAnti,probeDemand,probe:probeActive,windowDemand,window:windowActive,windowTemp:s.windowTemp.map(x=>Math.round(x*10)/10),valveTargets,valvePosition:s.valvePosition.slice()};
 const air={isoOpen,engValve,apuValve,ductAvailable,pack,high,fan,trim,pressureTarget,pressure:s.airPressure.slice(),temp:s.airTemp.slice(),tempTarget,selectedTempF:instrument?selectedTemp*1.8+32:0};
 const pressPower=dc.some(Boolean)||batBus, failA=!!s.pressFault.auto,failB=!!s.pressFault.altn;
 const pressManual=s.pressMode==='MAN', useAlt=s.pressMode==='ALTN'||s.pressMode==='AUTO'&&failA&&!failB,autoOK=!pressManual&&pressPower&&(useAlt?!failB:!failA);
 const flow=pack.some(Boolean), aircraft=Math.max(0,s.pressAircraftAlt), ground=aircraft<=Math.max(0,s.pressLandingAlt)+100;
 const scheduled=Math.min(8000,Math.max(s.pressLandingAlt,aircraft*8000/Math.max(16000,s.pressCruiseAlt)));
 // Teaching approximation: altitude corresponding to external pressure + maximum cabin differential.
 const relief=Math.max(0,(1-Math.pow(Math.min(14.696,psiAt(aircraft)+8.35)/14.696,1/5.2561))/6.87535e-6);
 const pressTargetCabin=ground?aircraft:Math.min(aircraft,Math.max(relief,scheduled));
 lamp.PRESS_FAIL=pressPower&&!pressManual&&(s.pressMode==='AUTO'?failA:failB);lamp.PRESS_DESC=pressPower&&autoOK&&s.pressDescent;lamp.PRESS_ALTN=pressPower&&!pressManual&&useAlt&&!failB;lamp.PRESS_MAN=pressPower&&pressManual;
 for(let i=0;i<8;i++)lamp['DOOR_'+i]=instrument&&!!s.doors[i];lamp.DOOR_EQUIP=instrument&&!!s.doors.equip;
 const flight=flightState(s,ac,dc,batBus);
 lamp.STBY_QTY=instrument&&!!s.flightFault.stbyQty;
 lamp.STBY_PRESS=instrument&&flight.demand&&!flight.ready;
 lamp.STBY_RUD=instrument&&(flight.manual||flight.automatic);
 lamp.FLT_LOW_A=instrument&&s.fltA==='ON'&&!flight.pressureOK[0];
 lamp.FLT_LOW_B=instrument&&s.fltB==='ON'&&!flight.pressureOK[1];
 lamp.FEEL_DIFF=instrument&&!!s.flightFault.feelDiff;
 lamp.SPEED_TRIM=instrument&&!!s.flightFault.speedTrim;
 lamp.MACH_TRIM=instrument&&!!s.flightFault.machTrim;
 lamp.AUTO_SLAT=instrument&&!!s.flightFault.autoSlat;
 lamp.YAW_DAMPER=instrument&&!flight.yaw;
 lamp.EQUIP_SUPPLY=instrument&&(!ac[0]||!!s.equipFault['supply'+s.equipSupply]);lamp.EQUIP_EXHAUST=instrument&&(!ac[1]||!!s.equipFault['exhaust'+s.equipExhaust]);lamp.CALL=instrument&&!!s.equipFault.call;lamp.CVR_STATUS=ac.some(Boolean)&&now<s.cvrUntil&&!s.equipFault.cvr;

 const press={mode:s.pressMode,manual:pressManual,power:pressPower,autoOK,flow,ground,aircraftAlt:aircraft,landingAlt:s.pressLandingAlt,cruiseAlt:s.pressCruiseAlt,cabinAlt:s.cabinAlt,cabinRate:s.cabinRate,diffPsi:s.diffPsi,valve:s.outflowValve,targetCabin:pressTargetCabin,outflow:s.outflow,horn:s.cabinAlt>10000&&!s.hornMuted};
 const dcReading={BAT:[batOK?(charging?28:24):0,batAmps],'AUX BAT':[batOK?(ac[0]?28:24):0,ac[0]?-3:alt?6:0],'BAT BUS':[batBus?(tr[2]&&s.standby!=='BAT'?28:24):0,null],'STBY PWR':[stbyDC?(alt?24:28):0,null],TR1:[tr[0]?28:0,tr[0]?36:0],TR2:[tr[1]?28:0,tr[1]?34:0],TR3:[tr[2]?28:0,tr[2]?9:0],TEST:[null,null]};
 const source={'GRD PWR':'GPU','APU GEN':'APU','GEN 1':'IDG1','GEN 2':'IDG2'};const src=source[s.acMeter],acLive=src?available(s,src):s.acMeter==='INV'?alt&&stbyAC:s.acMeter==='STBY PWR'?stbyAC:false;
 const baseLoad=24 + (galleyPowered?36:0) + (cabUtilPowered?18:0) + (ifePassPowered?22:0) + (fuelTransfer.fwdA?2:0) + (fuelTransfer.fwdB?2:0) + (fuelTransfer.aftA?2:0) + (fuelTransfer.aftB?2:0);
 const extraLoad=fan.map(v=>v?5:0);for(let i=0;i<4;i++)if(windowActive[i])extraLoad[i<2?0:1]+=8;for(let i=0;i<8;i++)if(probeActive[i])extraLoad[i<4?0:1]+=1;for(let i=0;i<FUEL_KEYS.length;i++)if(fuelPumpPower[FUEL_KEYS[i]])extraLoad[fuelBus[i]]+=4;if(hydMotor.hydElec1)extraLoad[0]+=12;if(hydMotor.hydElec2)extraLoad[1]+=12;const load=bus.reduce((n,k,i)=>n+(k&&k===src?baseLoad+extraLoad[i]:0),0);const test=instrument&&now<s.maintUntil;
 const [dv,da]=dcReading[s.dcMeter]||[0,0];const meter={dcVolts:dv,dcAmps:da,acVolts:acLive?115:0,acAmps:['APU','IDG1','IDG2'].includes(src)?(acLive?load:0):null,freq:acLive?400:0};
 if(s.acMeter==='TEST'){meter.acVolts=null;meter.freq=null;}if(s.dcMeter==='TEST'&&test){meter.dcVolts=888;meter.dcAmps=888;}if(s.acMeter==='TEST'&&test){meter.acVolts=888;meter.acAmps=888;meter.freq=888;}
 const lights=lightsState(s,ac,dc,instrument);
 const causes=cautionCauses(s,lamp,flight);
 const recall=instrument&&now<s.recallUntil;
 const groups=instrument?Object.keys(causes).filter(group=>recall?causes[group].length:s.cautionLatched.some(key=>key.startsWith(group+'|'))):[];
 const caution={master:instrument&&s.cautionLatched.length>0,groups,causes,recall};
 const engines=s.engines.map((e,i)=>({...e,phase:s.eng[i]&&e.phase==='OFF'?'PRESET':e.phase,air:startReady({batBus,air,fuel},i),fuel:fuel.feed[i]}));
 return {flight,lights,caution,engines,air,anti,press,fuel,hydraulic,selected,bus,ac,tr,dc,batBus,switchedHot,hot,stbyAC,stbyDC,alt,charging,discharging,instrument,lamp,meter,galley:ac.map(v=>v&&s.galley),services:{cabUtil:s.cabUtil,poweredCabUtil:cabUtilPowered,ifePass:s.ifePass,poweredIfePass:ifePassPowered,galley:s.galley,poweredGalley:galleyPowered},fuelTransfer,wiper:{mode:s.wiper,powered:dc[0],active:dc[0]&&s.wiper!=='PARK'},test};
}
function command(s,role,value,now=Date.now()){
 let message='';const before=refresh(s,now);
 const engineRole=/^eng([12])(Selector|Lever|Fault)$/.exec(role);
 if(engineRole)message=engineCommand(s,before,Number(engineRole[1])-1,engineRole[2].toLowerCase(),value,now);
 else if(role==='ackCaution'){s.cautionLatched=[];s.recallUntil=0;}
 else if(role==='recallCaution'){if(before.instrument)s.recallUntil=now+3000;}
 else if(Object.hasOwn(LIGHT_BUSES,role))s.lightSwitch[role]=value==='ON';
 else if(role==='night')s.night=value==='ON';
 else if(role==='brightness'||role==='circuitBrightness')s[role]=clamp(Number(value)||0,0,100);
 else if(['rollInput','pitchInput','yawInput'].includes(role))s[role]=clamp(Number(value)||0,-100,100);
 else if(role==='speedBrake')s.speedBrake=clamp(Number(value)||0,0,100);
 else if(role==='flapDemand')s.flapDemand=clamp(Number(value)||0,0,40);
 else if(role==='forceFight')s.flightFault.forceFight=value==='ON';
 else if(/^eng[12]Preset$/.test(role)){const i=Number(role[3])-1;s.engines[i]=newEngine();s.eng[i]=value==='ON';}
 else if(role==='airborne')s.airborne=value==='ON';
 else if(role==='wheelSpeed')s.wheelSpeed=clamp(Number(value)||0,0,250);
 else if(role==='apuStart'){if(value==='START')message=startAPU(s,now);else if(value==='OFF')stopAPU(s,now);else s.apuSwitch='ON';}
 else if(role==='battery')s.battery=value==='ON';
 else if(role==='standby')s.standby=value;
 else if(role==='tie')s.tie=value==='AUTO';
 else if(role==='galley')s.galley=value==='ON';
 else if(role==='cabUtil')s.cabUtil=value==='ON';
 else if(role==='ifePass')s.ifePass=value==='ON';
 else if(role==='fuelFwdA')s.fuelFwdA=value==='AUTO';
 else if(role==='fuelFwdB')s.fuelFwdB=value==='AUTO';
 else if(role==='fuelAftA')s.fuelAftA=value==='AUTO';
 else if(role==='fuelAftB')s.fuelAftB=value==='AUTO';
 else if(FUEL_KEYS.includes(role))s.fuelPumps[role]=value==='ON';
 else if(HYD_KEYS.includes(role))s.hydPumps[role]=value==='ON';
 else if(role==='crossfeed')s.crossfeed=value;
 else if(['fltA','fltB','spoilerA','spoilerB','altFlaps','altFlapDrive','yawDamper','equipSupply','equipExhaust','emerLights'].includes(role))s[role]=value;
 else if(role==='cvrTest'){if(before.ac.some(Boolean))s.cvrUntil=now+2500;}
 else if(role==='cvrErase'){message='Учебный орган управления: запись и удаление аудио не моделируются.';}
 else if(role==='fltAltAdjust')s.pressCruiseAlt=clamp(s.pressCruiseAlt+Number(value)*500,0,41000);
 else if(role==='landAltAdjust')s.pressLandingAlt=clamp(s.pressLandingAlt+Number(value)*50,0,14000);
 else if(role==='hornCutout'){s.hornMuted=true;}
 else if(role==='winTest'){if(value!=='NEUTRAL'&&before.instrument){s.windowTestMode=value;s.windowTestUntil=now+1800;if(value==='OVHT')for(let i=0;i<4;i++)if(s['win'+i]==='ON'&&before.ac[i<2?0:1])s.windowTrip[i]=true;}}
 else if(role==='tatTest'){if(before.instrument)s.tatUntil=now+1800;}
 else if(Object.hasOwn(ICE_DEFAULT,role)){s[role]=value;if(/^win[0-3]$/.test(role)&&value==='OFF'&&!s.antiFault[role+'Overheat'])s.windowTrip[Number(role.slice(-1))]=false;}
 else if(Object.hasOwn(AIR_DEFAULT,role)||Object.hasOwn(PRESS_DEFAULT,role))s[role]=value;
 else if(role==='ovhtTest'){if(before.instrument)s.airTestUntil=now+1800;}
 else if(role==='tripReset'){if(before.instrument){for(const k of Object.keys(s.airTrip))if(!s.airFault[k])s.airTrip[k]=false;}}
 else if(role==='wiper')s.wiper=value;
 else if(role==='dcMeter'||role==='acMeter')s[role]=value;
 else if(role==='maint'){if(before.instrument&&s.dcMeter==='TEST'&&s.acMeter==='TEST'){s.maintUntil=now+2000;message='Учебный тест сегментов (не полный BITE).';}else message='MAINT: учебный тест доступен при питании и обоих селекторах TEST.';}
 else if(role==='drive1'||role==='drive2'){let i=role==='drive1'?0:1;if(value==='DISCONNECT'){if(before.instrument&&s.eng[i]){s.drive[i]=false;message='IDG механически отсоединён; восстановление только при сбросе/на земле.';}else message='DISCONNECT не выполнен: двигатель не работает или нет питания.';}}
 else if(role==='ground'){if(value==='ON'){if(available(s,'GPU')){s.manual=['GPU','GPU'];}else message='Наземное питание недоступно: проверь источник GPU и подключение кабеля P19.';}else if(value==='OFF')s.manual=s.manual.map(k=>k==='GPU'?null:k);}
 else if(role==='gpuDoor'){if(value==='OPEN')s.gpuDoorOpen=true;else if(value==='CLOSE'){if(s.gpuConnected)message='Сначала отсоедини кабель GPU от разъёма P19.';else s.gpuDoorOpen=false;}}
 else if(role==='gpuConnect'){if(!s.gpu)message='Подключение запрещено: наземный источник недоступен или качество вне допуска.';else if(!s.gpuDoorOpen)message='Открой лючок P19 перед подключением кабеля.';else if(s.gpuConnected)message='Кабель GPU уже подключён.';else{s.gpuConnected=true;message='Кабель GPU подключён к разъёму P19.';}}
 else if(role==='gpuDisconnect'){if(!s.gpuConnected)message='Кабель GPU уже отсоединён.';else if(s.manual.includes('GPU'))message='Сначала переведи GRD PWR в OFF: источник сейчас питает шины.';else{s.gpuConnected=false;message='Кабель GPU отсоединён от P19.';}}
 else if(['gen1','gen2','apu1','apu2'].includes(role)){let i=role.endsWith('1')?0:1,k=role.startsWith('gen')?'IDG'+(i+1):'APU';if(value==='ON'){if(!available(s,k))message='Источник недоступен: проверь состояние двигателя / ВСУ.';else {if(k==='APU')s.manual=s.manual.map(v=>v==='GPU'?null:v);s.manual[i]=k;}}else if(value==='OFF'&&s.manual[i]===k)s.manual[i]=null;}
 reconcile(s);return message;
}
function refresh(s,now=Date.now()){updateAPU(s,now);reconcile(s);const pre=derive(s,now);if(pre.instrument)for(const k of Object.keys(s.airFault))if(s.airFault[k]&&!k.startsWith("wing"))s.airTrip[k]=true;const d=derive(s,now);const adt=s.airAt===null?0:Math.max(0,(now-s.airAt)/1000);s.airAt=now;for(let i=0;i<2;i++)s.airPressure[i]=d.air.pressureTarget[i]+(s.airPressure[i]-d.air.pressureTarget[i])*Math.exp(-adt*1.2);for(let i=0;i<3;i++)s.airTemp[i]=d.air.tempTarget[i]+(s.airTemp[i]-d.air.tempTarget[i])*Math.exp(-adt*.07);const dt=s.hydAt===null?0:Math.max(0,(now-s.hydAt)/1000);s.hydAt=now;for(let i=0;i<2;i++)s.hydPressure[i]=d.hydraulic.target[i]+(s.hydPressure[i]-d.hydraulic.target[i])*Math.exp(-dt*1.6);const delta=s.crossfeedAt===null?0:Math.max(0,now-s.crossfeedAt);s.crossfeedAt=now;if(d.batBus){const target=s.crossfeed==='OPEN'?1:0;s.crossfeedProgress+=Math.sign(target-s.crossfeedProgress)*Math.min(Math.abs(target-s.crossfeedProgress),delta/1200);if(s.crossfeedProgress===1)s.crossfeedPosition='OPEN';else if(s.crossfeedProgress===0)s.crossfeedPosition='CLOSED';else s.crossfeedPosition='TRANSIT';}
const iceDt=s.iceAt===null?0:Math.min(60,Math.max(0,(now-s.iceAt)/1000));s.iceAt=now;
for(let i=0;i<4;i++){if(s.antiFault['win'+i+'Overheat']&&s['win'+i]==='ON'&&d.ac[i<2?0:1])s.windowTrip[i]=true;const temp=d.anti.window[i]?42:15;s.windowTemp[i]+= (temp-s.windowTemp[i])*(1-Math.exp(-iceDt*.12));const targ=Number(d.anti.valveTargets[i]);if(d.instrument)s.valvePosition[i]+=Math.sign(targ-s.valvePosition[i])*Math.min(Math.abs(targ-s.valvePosition[i]),iceDt/1.1);}
const dtp=s.pressAt===null?0:Math.min(120,Math.max(0,(now-s.pressAt)/1000));s.pressAt=now;
if(dtp>0){const p=d.press; if(s.pressAircraftAlt<s.pressLastAlt-200&&s.pressPeak<s.pressCruiseAlt-500&&s.pressPeak>2000)s.pressDescent=true;if(p.ground)s.pressDescent=false;s.pressPeak=p.ground?0:Math.max(s.pressPeak,s.pressAircraftAlt);s.pressLastAlt=s.pressAircraftAlt;
 // Substep for deterministic smooth response. Simulation time accelerated x20 for cabin dynamics only.
 let remain=dtp;while(remain>0){let dt=Math.min(.25,remain);remain-=dt;let target=s.outflowValve;
 if(p.power){if(p.manual){if(s.outflow==='OPEN')target=1;else if(s.outflow==='CLOSE')target=0;}else if(p.autoOK){target=p.ground||!p.flow?1:clamp(.28+(p.targetCabin-s.cabinAlt)/1800,0,1);}}
 if(p.power&&!(p.manual&&s.outflow==='NEUTRAL'))s.outflowValve+=(target-s.outflowValve)*Math.min(1,dt*1.5);
 const cabinTarget=!p.flow?p.aircraftAlt:p.autoOK?p.targetCabin:Math.max(0,p.aircraftAlt-(1-s.outflowValve)*30000);
 const desired=clamp((cabinTarget-s.cabinAlt)*.9,p.autoOK&&p.flow?-500:-1800,p.autoOK&&p.flow?650:2200);
 s.cabinRate+=(desired-s.cabinRate)*Math.min(1,dt*2);s.cabinAlt=clamp(s.cabinAlt+s.cabinRate*dt*20/60,0,41000);
 // Pressure relief constraint prevents unrealistic differential; no actual flight model.
 const minAlt=Math.max(0,(1-Math.pow(Math.min(14.696,psiAt(p.aircraftAlt)+8.6)/14.696,1/5.2561))/6.87535e-6);s.cabinAlt=Math.max(minAlt,s.cabinAlt);
 }s.diffPsi=Math.max(0,psiAt(s.cabinAlt)-psiAt(p.aircraftAlt));if(s.cabinAlt<9500)s.hornMuted=false;
}
if(d.discharging){if(s.dischargeSince===null)s.dischargeSince=now;}else s.dischargeSince=null;
const current=derive(s,now);
updateEngines(s,current,now);
updateFlight(s,current.flight,now);
reconcile(s);
updateCaution(s,derive(s,now));
return derive(s,now);
}
return {initial,available,derive,command,refresh,SPEED,FUEL_KEYS,HYD_KEYS};})();
if(typeof module!=='undefined')module.exports=Electrical;
