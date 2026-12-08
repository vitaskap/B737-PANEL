'use strict';
const $=s=>document.getElementById(s), canvas=$('canvas'), gl=canvas.getContext('webgl',{antialias:true,alpha:false,depth:true});
let program,loc,buf,fb,tex,depth,fw=0,fh=0,ready=false,az=0,el=0,zoom=1,focus=[0,0,0],scheduled=false,drag=null,orbitLocked=true,latchCommands=true,interactionMode='mouse',gpuPanelMessage='';
const I=[1,0,0,0,1,0,0,0,1];
const labelCanvas=$('panelLabels');
const labelContext=labelCanvas!==canvas?labelCanvas?.getContext('2d'):null;
const panelMarkings=[
 ['CIRCUIT BREAKER',0,.651,.016],
 ['OFF',-.054,.545,.013],['BRIGHT',.049,.614,.013],
 ['PANEL',0,.488,.016],
 ['OFF',-.054,.382,.013],['BRIGHT',.049,.451,.013],
 ['EQUIPMENT COOLING',0,.298,.015],
 ['SUPPLY',-.052,.255,.013],['EXHAUST',.052,.255,.013]
];
function drawPanelMarkings(){
 if(!labelContext)return;
 if(labelCanvas.width!==canvas.width||labelCanvas.height!==canvas.height){
  labelCanvas.width=canvas.width;
  labelCanvas.height=canvas.height;
 }
 const sx=canvas.width/canvas.clientWidth,sy=canvas.height/canvas.clientHeight;
 labelContext.setTransform(sx,0,0,sy,0,0);
 labelContext.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
 labelContext.textAlign='center';
 labelContext.textBaseline='middle';
 const gray=Math.round(237*live.lights.exposure);
 labelContext.fillStyle='rgb('+gray+' '+gray+' '+Math.round(gray*.93)+')';
 const scale=projection()[1]*canvas.clientHeight/2;
 for(const [label,x,y,height] of panelMarkings){
  const font=height*scale;
  if(font<4)continue;
  const [px,py]=project([x,y,.016]);
  labelContext.font='700 '+font+'px Arial, sans-serif';
  labelContext.fillText(label,px+canvas.clientWidth/2,py+canvas.clientHeight/2);
 }
}
const rad=d=>d*Math.PI/180;
let system=Electrical.initial(),live=Electrical.refresh(system);
const defaults=p=>p.default??p.steps.indexOf(0);
const parts=PARTS.map((p,i)=>({...p,id:i,current:rad(p.steps[defaults(p)]),target:rad(p.steps[defaults(p)]),step:defaults(p)}));
const byName=Object.fromEntries(parts.map(p=>[p.name,p]));
const fuelTempAngle=value=>rad(-2*(value??-65));
byName['FUEL TEMP needle'].current=byName['FUEL TEMP needle'].target=fuelTempAngle(live.fuel.indicatedTemp);

function matrix(axis,a){let c=Math.cos(a),s=Math.sin(a);return axis==='X'?[1,0,0,0,c,s,0,-s,c]:axis==='Y'?[c,0,-s,0,1,0,s,0,c]:[c,s,0,-s,c,0,0,0,1];}
function rot(){let ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);return [ca,sa*se,-sa*ce,0,ce,se,sa,-ca*se,ca*ce];}
function projection(){let a=canvas.width/canvas.height;return [.90*zoom*Math.min(1,1/a),.90*zoom*Math.min(1,a)];}
function shader(t,s){let a=gl.createShader(t);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a;}
function init(){program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,`attribute vec3 p,n,c;uniform mat3 camera,part;uniform vec3 pivot,focus,offset;uniform vec2 scale;varying vec3 vcolor,vnormal,vpos;void main(){vec3 x=part*(p-pivot)+pivot+offset;vec3 q=camera*(x-focus);gl_Position=vec4(q.xy*scale,-q.z*.90,1.);vnormal=camera*part*n;vpos=p;vcolor=c;}`));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`precision highp float;varying vec3 vcolor,vnormal,vpos;uniform float picking,exposure;uniform vec3 pickColor,emissive;void main(){if(picking>.5){gl_FragColor=vec4(pickColor,1.);return;}vec3 normal=normalize(vnormal);if(normal.z<0.)normal=-normal;vec3 light=normalize(vec3(-.42,.65,1.));float diffuse=.63+.37*max(0.,dot(normal,light));float spec=pow(max(0.,dot(normal,normalize(light+vec3(0.,0.,1.)))),25.);float grain=fract(sin(dot(floor(vpos*760.),vec3(12.9898,78.233,38.17)))*4375.8545)-.5;float paint=1.-smoothstep(.55,.82,max(vcolor.r,max(vcolor.g,vcolor.b)));vec3 col=vcolor*(diffuse+grain*.035*paint)+vec3(.045)*spec;gl_FragColor=vec4(clamp(col*exposure+emissive,0.,1.),1.);}`));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);loc={};for(let k of ['p','n','c'])loc[k]=gl.getAttribLocation(program,k);for(let k of ['camera','part','pivot','focus','scale','picking','pickColor','emissive','offset','exposure'])loc[k]=gl.getUniformLocation(program,k);buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);for(let [a,t,off] of [[loc.p,gl.SHORT,0],[loc.n,gl.BYTE,6],[loc.c,gl.UNSIGNED_BYTE,9]]){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,t,true,12,off)}gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);fb=gl.createFramebuffer();tex=gl.createTexture();depth=gl.createRenderbuffer();}
function size(){let d=Math.min(devicePixelRatio||1,1.5),w=Math.max(1,Math.round(canvas.clientWidth*d)),h=Math.max(1,Math.round(canvas.clientHeight*d));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}if(fw!==w||fh!==h){fw=w;fh=h;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Не удалось создать буфер выбора деталей');gl.bindFramebuffer(gl.FRAMEBUFFER,null);}}
function partOffset(p){return [0,0,p.kind==='push'?-p.current:0];}
function draw(pick=false){if(!ready)return;size();gl.bindFramebuffer(gl.FRAMEBUFFER,pick?fb:null);gl.viewport(0,0,canvas.width,canvas.height);if(pick){gl.disable(gl.DITHER);gl.clearColor(0,0,0,1)}else{gl.enable(gl.DITHER);gl.clearColor(.15*live.lights.exposure,.17*live.lights.exposure,.19*live.lights.exposure,1)}gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix3fv(loc.camera,false,rot());gl.uniform3fv(loc.focus,focus);gl.uniform2fv(loc.scale,projection());gl.uniform1f(loc.picking,pick?1:0);gl.uniform1f(loc.exposure,live.lights.exposure);for(const p of parts){if(p.kind==='segment'&&(pick||!segmentOn(p)))continue;let glow=[0,0,0];if(!pick&&p.kind==='lamp'&&live.lamp[p.lamp])glow=p.tint==='blue'?(p.surface==='text'?[.32,.64,1]:[.035,.14,.32]):p.tint==='green'?(p.surface==='text'?[.25,.84,.14]:[.08,.32,.035]):(p.surface==='text'?[1,.58,.12]:[.40,.16,.015]);if(!pick&&p.kind==='lamp'&&live.lamp[p.lamp]==='dim')glow=glow.map(v=>v*.32);if(!pick&&p.kind==='segment')glow=[.18,.25,.19];let off=partOffset(p);gl.uniform3fv(loc.emissive,glow);gl.uniform3f(loc.offset,off[0],off[1],off[2]);gl.uniformMatrix3fv(loc.part,false,p.id&&!['lamp','segment','push'].includes(p.kind)?matrix(p.axis,p.current):I);gl.uniform3fv(loc.pivot,p.pivot);gl.uniform3f(loc.pickColor,['lamp','needle','segment'].includes(p.kind)?0:(p.id&255)/255,['lamp','needle','segment'].includes(p.kind)?0:((p.id>>8)&255)/255,0);gl.drawArrays(gl.TRIANGLES,p.start,p.count)}gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
function tick(){scheduled=false;let changing=false;for(const p of parts){let diff=p.target-p.current;if(Math.abs(diff)>.001){p.current+=diff*.26;changing=true}else p.current=p.target}draw();drawPanelMarkings();if(changing)request();}
function request(){if(!scheduled){scheduled=true;requestAnimationFrame(tick)}}
function pick(x,y){if(!ready)return null;draw(true);const r=canvas.getBoundingClientRect(),px=Math.floor((x-r.left)*canvas.width/r.width),py=canvas.height-1-Math.floor((y-r.top)*canvas.height/r.height);if(px<0||py<0||px>=canvas.width||py>=canvas.height)return null;let a=new Uint8Array(4);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.readPixels(px,py,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);gl.bindFramebuffer(gl.FRAMEBUFFER,null);const id=a[0]+256*a[1];return parts[id]?.id&&['lever','cover','selector','push'].includes(parts[id].kind)?parts[id]:null;}
function say(t){$('status').textContent=t;}
function setInteractionMode(mode){
 interactionMode=mode==='panel'?'panel':'mouse';
 $('modeMouse').setAttribute('aria-pressed',String(interactionMode==='mouse'));
 $('modePanel').setAttribute('aria-pressed',String(interactionMode==='panel'));
 $('help').textContent=interactionMode==='mouse'?'Режим Мышь: ЛКМ — органы управления; ПКМ или Alt+ЛКМ — сдвиг; колесо — масштаб.':'Режим Панель: ЛКМ и перетаскивание — только сдвиг кадра; органы управления заблокированы. Колесо — масштаб.';
 say(interactionMode==='mouse'?'Режим Мышь: органы управления активны.':'Режим Панель: переключение органов управления отключено.');
}
function renderGpuPanel(){
 const visual=$('p19Visual');if(!visual)return;
 const source=!!system.gpu,connected=!!system.gpuConnected,doorOpen=!!system.gpuDoorOpen,available=source&&connected,underLoad=live.bus.includes('GPU');
 visual.dataset.door=doorOpen?'open':'closed';visual.dataset.connected=String(connected);visual.dataset.available=String(source);visual.dataset.underLoad=String(underLoad);
 const setState=(id,value,state)=>{const el=$(id);el.textContent=value;el.className=state?'state-'+state:'';};
 setState('gpuSourceState',source?'AVAILABLE':'NOT AVAILABLE',source?'ok':'off');
 setState('gpuCableState',connected?'CONNECTED':'DISCONNECTED',connected?'ok':'off');
 setState('gpuAvailableState',available?'AVAILABLE':'NOT AVAILABLE',available?'ok':source?'warn':'off');
 setState('gpuLoadState',underLoad?'UNDER LOAD':available?'STANDBY':'NO POWER',underLoad?'warn':'off');
 $('gpuDoorState').textContent='ACCESS DOOR: '+(doorOpen?'OPEN':'CLOSED');
 $('gpuDoorButton').textContent=doorOpen?'Закрыть лючок P19':'Открыть лючок P19';
 $('gpuDoorButton').disabled=connected;
 $('gpuConnectButton').textContent=connected?'Отсоединить кабель GPU':'Подключить кабель GPU';
 $('gpuPanelMessage').textContent=gpuPanelMessage||(underLoad?'GPU подключён и питает шины. Перед отсоединением отключи GRD PWR.':available?'GPU подключён к P19, но пока не выбран переключателем GRD PWR.':source?'Тележка GPU доступна. Открой лючок P19 и подключи кабель.':'Наземный источник недоступен или его качество вне допуска.');
}
const segs={'0':'012345','1':'12','2':'01643','3':'01236','4':'5612','5':'05623','6':'056234','7':'012','8':'0123456','9':'012356','-':'6',' ':''};
function segmentOn(p){if(!live.instrument)return false;const value=p.field==='fltAlt'?live.press.cruiseAlt:p.field==='landAlt'?live.press.landingAlt:live.meter[p.field];if(value==null||((p.field==='fltAlt'||p.field==='landAlt')&&!live.press.power))return false;let n=p.digits||3;let str=String(Math.round(value)).padStart(n,' ').slice(-n);return (segs[str[p.digit]]||'').includes(String(p.segment));}
function sync(){live=Electrical.refresh(system);for(const [name,key] of [['PANEL brightness','brightness'],['CIRCUIT BREAKER brightness','circuitBrightness']]){const p=byName[name];if(p){p.step=Math.round(system[key]*6/100);p.target=rad(p.steps[p.step]);}}if(typeof TrainerUI!=='undefined')TrainerUI.render(live);for(const el of document.querySelectorAll('[data-env^=eng]'))el.checked=system.eng[Number(el.dataset.env.slice(-1))-1]&&system.engines[Number(el.dataset.env.slice(-1))-1].phase==='OFF';byName['CAB DIFF needle'].target=rad(-36*Math.min(9.9,live.press.diffPsi));byName['CAB ALT needle'].target=rad(-6*Math.min(50000,live.press.cabinAlt)/1000);byName['CAB RATE needle'].target=rad(90-Math.sign(live.press.cabinRate)*Math.min(180,Math.abs(live.press.cabinRate)/1000*45));byName['OUTFLOW needle'].target=rad(90-180*live.press.valve);for(const [i,k] of ['DUCT L needle','DUCT R needle'].entries())byName[k].target=rad(135-270*live.air.pressure[i]/80);byName['AIR TEMP needle'].target=rad(135-270*Math.max(0,Math.min(200,live.air.selectedTempF))/200);$('airStatus').textContent='DUCT L '+Math.round(live.air.pressure[0])+' / R '+Math.round(live.air.pressure[1])+' PSI · ISO '+(live.air.isoOpen?'OPEN':'CLOSE')+' · PACK '+live.air.pack.map((v,i)=>v?(live.air.high[i]?'HIGH':'ON'):'OFF').join(' / ')+' · FAN '+live.air.fan.map(v=>v?'ON':'OFF').join(' / ')+' · CAB '+live.air.temp.map(v=>v.toFixed(1)).join(' / ')+' °C';const temp=byName['FUEL TEMP needle'];temp.target=fuelTempAngle(live.fuel.indicatedTemp);$('fuelStatus').textContent='FUEL: '+live.fuel.qty.join(' / ')+' kg · TEMP '+(live.fuel.indicatedTemp===null?'—':live.fuel.indicatedTemp+' °C')+' · CROSSFEED '+(live.fuel.transit?'TRANSIT':live.fuel.mismatch?'DISAGREE':live.fuel.crossfeed)+' · подача '+live.fuel.feed.map(x=>x?'YES':'—').join(' / ');$('hydStatus').textContent='HYD A '+Math.round(live.hydraulic.pressure[0])+' PSI · B '+Math.round(live.hydraulic.pressure[1])+' PSI';const needle=byName['APU EGT needle'];needle.target=rad(-270*Math.max(0,Math.min(1000,system.apuEGT))/1000);$('apuStatus').textContent=`ВСУ: ${system.apuPhase} · N ${Math.round(system.apuRPM)}% · EGT ${Math.round(system.apuEGT)} °C`; const labels=live.bus.map(v=>v||'—');$('systemStatus').textContent=`AC 1: ${labels[0]} · AC 2: ${labels[1]} | DC 1: ${live.dc[0]?'28 V':'—'} · DC 2: ${live.dc[1]?'28 V':'—'} | STBY: ${live.stbyAC?'ON':'OFF'}`;$('galleyStatus').textContent='CAB/UTIL '+(system.cabUtil?'ON':'OFF')+' / '+(live.services.poweredCabUtil?'ON':'OFF')+' · IFE/PASS '+(system.ifePass?'ON':'OFF')+' / '+(live.services.poweredIfePass?'ON':'OFF')+' · BAT '+(live.charging?'CHARGE':live.discharging?'DISCHARGE':'—');$('wiperStatus').textContent='L WIPER: '+live.wiper.mode+' · '+(live.wiper.active?'работает':live.wiper.powered?'остановлен':'нет питания DC BUS 1');$('meterStatus').textContent='DC: '+system.dcMeter+' · AC: '+system.acMeter+' · AUX FUEL (готовность) '+['FWD A','FWD B','AFT A','AFT B'].filter((n,i)=>[live.fuelTransfer.fwdA,live.fuelTransfer.fwdB,live.fuelTransfer.aftA,live.fuelTransfer.aftB][i]).join(', ');$('antiStatus').textContent='ANTI-ICE: WING '+live.anti.wing.map(v=>v?'ON':'OFF').join(' / ')+' · ENG '+live.anti.eng.map(v=>v?'ON':'OFF').join(' / ')+' · WINDOW '+live.anti.window.map(v=>v?'HEAT':'—').join(' / ')+' · PROBE '+live.anti.probe.filter(Boolean).length+'/8';$('pressStatus').textContent='PRESS '+live.press.mode+' · CAB '+Math.round(live.press.cabinAlt)+' ft · RATE '+Math.round(live.press.cabinRate)+' fpm · ΔP '+live.press.diffPsi.toFixed(1)+' psi · VALVE '+Math.round(live.press.valve*100)+'%'+(live.press.horn?' · ALT HORN':'')+' · PACK '+(live.press.flow?'AIR':'NO AIR');for(const e of document.querySelectorAll('[data-press]'))if(document.activeElement!==e)e.value=system[e.dataset.press];renderGpuPanel();request();}
function applyStep(p,i){
 if(!p||!p.id||['lamp','segment','needle'].includes(p.kind))return false;
 gpuPanelMessage='';
 let guard=p.guard&&byName[p.guard];if(guard&&(Math.abs(guard.target)<.1||Math.abs(guard.current)<Math.abs(guard.target)*.80)){say('Сначала полностью открой защитную крышку: '+guard.name+'.');return false;}
 i=Math.max(0,Math.min(p.steps.length-1,i));let lever=parts.find(x=>x.guard===p.name);
 if(p.kind==='cover'&&i===0&&lever&&lever.step!==0){say('Для закрытия крышки верни рычаг в '+(lever.labels?.[0]||'исходное положение')+'.');return false;}
 if(p.kind==='push'){p.target=.008;let msg=Electrical.command(system,p.role,'TEST');say(p.name+(msg?' — '+msg:''));sync();clearTimeout(p.timer);p.timer=setTimeout(()=>{p.target=0;request()},220);return true;}
 clearTimeout(p.timer);p.step=i;let dest=rad(p.steps[i]);if(p.kind==='selector'&&p.role){dest=p.current+Math.atan2(Math.sin(dest-p.current),Math.cos(dest-p.current));}p.target=dest;let label=p.labels?.[i]||(p.kind==='cover'?(i?'крышка открыта':'крышка закрыта'):p.kind==='selector'?'позиция '+(i+1)+' / '+p.steps.length:(i?'рычаг переключён':'исходное положение'));
 let message=p.role?Electrical.command(system,p.role,label):'';say(p.name+' — '+label+(message?' · '+message:''));sync();
 if(p.returnStep!==undefined&&i!==p.returnStep){p.timer=setTimeout(()=>{p.step=p.returnStep;p.target=rad(p.steps[p.step]);Electrical.command(system,p.role,p.labels[p.step]);sync()},650);}
 if((p.spring&&!latchCommands&&i!==1)||(p.springStart&&i===2)||(p.release&&i!==0)){clearTimeout(p.timer);p.timer=setTimeout(()=>{p.step=(p.spring||p.springStart)?1:0;p.target=rad(p.steps[p.step]);request()},320);}
 return true;
}
function project(v){let r=rot(),sc=projection(),q=v.map((x,i)=>x-focus[i]);return [(r[0]*q[0]+r[3]*q[1]+r[6]*q[2])*sc[0]*canvas.clientWidth/2,-(r[1]*q[0]+r[4]*q[1]+r[7]*q[2])*sc[1]*canvas.clientHeight/2];}
function tip(p,i){let m=matrix(p.axis,rad(p.steps[i])),v=p.tip||[0,0,.065];return project(p.pivot.map((x,j)=>x+m[j]*v[0]+m[j+3]*v[1]+m[j+6]*v[2]));}
function pointerLocal(x,y){const r=canvas.getBoundingClientRect();return [x-r.left-canvas.clientWidth/2,y-r.top-canvas.clientHeight/2];}
function nearestSelectorStep(p,x,y){const [px,py]=pointerLocal(x,y),c=project(p.pivot),angle=Math.atan2(px-c[0],c[1]-py);let best=p.step,bestD=Infinity;for(let i=0;i<p.steps.length;i++){let d=Math.abs(Math.atan2(Math.sin(angle-rad(p.dialAngles?.[i]??-p.steps[i])),Math.cos(angle-rad(p.dialAngles?.[i]??-p.steps[i]))));if(d<bestD){bestD=d;best=i;}}return best;}
// Picking the real printed dial positions; no DOM controls over the geometry.
function pickMeterMark(x,y){const [px,py]=pointerLocal(x,y);let best=null,dist=Infinity;for(const p of parts.filter(p=>p.dialAngles)){const c=project(p.pivot),r=Math.hypot(px-c[0],py-c[1]),unit=Math.abs(project([p.pivot[0]+1,p.pivot[1],p.pivot[2]])[0]-c[0]);if(r>=(p.markMin??.034)*unit&&r<=(p.markMax??.092)*unit&&r<dist){best=p;dist=r;}}return best;}
function interact(p,dx,dy,reverse,x,y){let moved=Math.hypot(dx,dy)>6;
 if(p.kind==='push')return applyStep(p,0);
 if(p.kind==='selector'){
  if(p.encoder){let dir=reverse?-1:moved?(dx<0?-1:1):1;p.step=(p.step+dir+p.steps.length)%p.steps.length;p.target=p.current+rad(dir*30);Electrical.command(system,p.role,dir);say(p.name+' — '+(p.role==='fltAltAdjust'?system.pressCruiseAlt:system.pressLandingAlt)+' ft');sync();return true;}
  if(p.role==='crossfeed'&&!moved&&x!=null){const c=project(p.pivot),[px,py]=pointerLocal(x,y),unit=Math.abs(project([p.pivot[0]+1,p.pivot[1],p.pivot[2]])[0]-c[0]);if(Math.hypot(px-c[0],py-c[1])<.040*unit)return applyStep(p,1-p.step);}
  if(p.role){if(x!=null&&y!=null){const [px,py]=pointerLocal(x,y),c=project(p.pivot);if(Math.hypot(px-c[0],py-c[1])<4){say(p.name+' — нажми на нужную маркировку.');return false;}return applyStep(p,nearestSelectorStep(p,x,y));}return applyStep(p,p.role==='wiper'?Math.max(0,Math.min(p.steps.length-1,p.step+(reverse?-1:1))):(p.step+(reverse?-1:1)+p.steps.length)%p.steps.length);}
  let d=moved?((Math.abs(dx)>Math.abs(dy)?dx:-dy)>=0?1:-1):(reverse?-1:1);return applyStep(p,(p.step+d+p.steps.length)%p.steps.length);
 }
 if(p.returnStep!==undefined){return applyStep(p,moved?(dy<0?0:2):(reverse?0:2));}
 if(p.springStart){return applyStep(p,moved?(dy>0?2:0):(reverse||p.step===1||p.step===2?0:2));}
 if(p.spring){return applyStep(p,moved?(dy>0?2:0):reverse?0:(latchCommands&&p.step===2?0:2));}
 if(p.kind==='cover')return applyStep(p,p.step?0:1);
 if(p.steps.length===3){if(!moved)return applyStep(p,(p.step+(reverse?2:1))%3);let a=tip(p,0),b=tip(p,2);return applyStep(p,Math.max(0,Math.min(2,p.step+((dx*(b[0]-a[0])+dy*(b[1]-a[1]))>0?1:-1))));}
 if(!moved)return applyStep(p,p.step?0:1);let a=tip(p,0),b=tip(p,1),vx=b[0]-a[0],vy=b[1]-a[1];return applyStep(p,Math.hypot(vx,vy)<1?(p.step?0:1):(dx*vx+dy*vy>0?1:0));
}
function frame(full){az=0;el=0;focus=full?[0,0,0]:[-.32,.12,.03];zoom=full?1:1.52;request();}
$('focus').onclick=()=>{orbitLocked=true;frame(false)};
$('full').onclick=()=>{orbitLocked=true;frame(true)};
for(const [id,y,z] of [['p513',.52,3.2],['p55',.055,4.5],['p54',-.32,4.1],['apu',-.705,3.8]])$(id).onclick=()=>{orbitLocked=true;az=el=0;focus=[-.322,y,.03];zoom=z;request()};
for(const [id,x,y,z] of [['fuel',-.754,-.413,2.7],['hyd',.322,.16,4.0],['air',.754,.34,1.8],['bleed',.754,.13,3.1],['temp',.754,.66,4.0],['ice',.322,.645,2.55],['press',.56,-.52,2.7],['doors',.322,-.07,4.0],['flightView',-.755,.64,3.5]])$(id).onclick=()=>{az=el=0;focus=[x,y,.03];zoom=z;request()};
$('front').onclick=()=>{orbitLocked=true;az=el=0;request()};
function panView(dx,dy){const scale=projection(),r=rot(),x=dx*2/(scale[0]*canvas.clientWidth)*140,y=dy*2/(scale[1]*canvas.clientHeight)*140;focus=focus.map((v,i)=>v+r[3*i]*x-r[3*i+1]*y);request()}
document.querySelectorAll('[data-pan]').forEach(b=>b.onclick=()=>{const [x,y]=b.dataset.pan.split(',').map(Number);panView(x,y)});
$('zoomIn').onclick=()=>{zoom=Math.min(15,zoom*1.25);request()};$('zoomOut').onclick=()=>{zoom=Math.max(.6,zoom/1.25);request()};
$('viewFront').onclick=()=>$('front').click();$('viewAll').onclick=()=>$('full').click();
$('viewFullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('canvas').parentElement.requestFullscreen()}catch(e){say('Полный экран недоступен в этом браузере.')}};
$('modeMouse').onclick=()=>setInteractionMode('mouse');$('modePanel').onclick=()=>setInteractionMode('panel');setInteractionMode('mouse');
$('p19').onclick=()=>{$('gpuPanel').hidden=!$('gpuPanel').hidden;if(!$('gpuPanel').hidden){gpuPanelMessage='';renderGpuPanel();}};document.querySelector('[data-close-gpu]').onclick=()=>{$('gpuPanel').hidden=true;};
$('gpuDoorButton').onclick=()=>{const opening=!system.gpuDoorOpen;const msg=Electrical.command(system,'gpuDoor',opening?'OPEN':'CLOSE');gpuPanelMessage=msg||(opening?'Лючок P19 открыт. Разъём доступен для подключения.':'Лючок P19 закрыт.');say(gpuPanelMessage);sync();};
$('gpuConnectButton').onclick=()=>{const connected=!!system.gpuConnected;const msg=Electrical.command(system,connected?'gpuDisconnect':'gpuConnect','');gpuPanelMessage=msg||(connected?'Кабель GPU отсоединён от P19.':'Кабель GPU подключён к P19.');say(gpuPanelMessage);sync();};
document.addEventListener('fullscreenchange',()=>{$('viewFullscreen').textContent=document.fullscreenElement?'⤢':'⛶';$('viewFullscreen').setAttribute('aria-label',document.fullscreenElement?'Выйти из полноэкранного режима':'Развернуть панель на весь экран');request()});
$('reset').onclick=()=>{gpuPanelMessage='';system=Electrical.initial();for(const p of parts){clearTimeout(p.timer);p.step=defaults(p);p.current=p.target=rad(p.steps[p.step]);}for(const el of document.querySelectorAll('[data-env]'))el.checked=envValue(el.dataset.env);$('apuFault').value='none';resetNewInputs();if(typeof TrainerUI!=='undefined')TrainerUI.reset();orbitLocked=true;say('Исходное состояние: GPU подключён, аккумулятор выключен. Камера зафиксирована во фронтальном режиме.');sync();byName['FUEL TEMP needle'].current=byName['FUEL TEMP needle'].target;};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{if(!ready)return;const p=e.button===0&&!e.altKey&&interactionMode==='mouse'?(pick(e.clientX,e.clientY)||pickMeterMark(e.clientX,e.clientY)):null;drag={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,button:e.button,p};canvas.setPointerCapture(e.pointerId);canvas.style.cursor=p?'pointer':e.button!==0||e.altKey?'grabbing':'default';if(p)say(p.name+' — щёлкни по детали или потяни её.');};
canvas.onpointermove=e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;if(drag.p){let p=drag.p,guard=p.guard&&byName[p.guard];if(p.kind==='lever'&&!p.spring&&p.steps.length===2&&(!guard||(Math.abs(guard.target)>.1&&Math.abs(guard.current)>=Math.abs(guard.target)*.80))){let dx0=e.clientX-drag.x0,dy0=e.clientY-drag.y0;if(Math.hypot(dx0,dy0)>6){let a=tip(p,0),b=tip(p,1),vx=b[0]-a[0],vy=b[1]-a[1],l=vx*vx+vy*vy;if(l>1){let f=Math.max(0,Math.min(1,p.step+(dx0*vx+dy0*vy)/l));p.target=rad(p.steps[0]+f*(p.steps[1]-p.steps[0]));drag.preview=true;request()}}}return;}
 let panOnly=true;
 if(panOnly){let sc=projection(),r=rot(),xx=-2*dx/canvas.clientWidth/sc[0],yy=2*dy/canvas.clientHeight/sc[1];focus=focus.map((v,i)=>v+r[3*i]*xx+r[3*i+1]*yy);request();return;}
 az=Math.max(-1.45,Math.min(1.45,az+dx*.006));el=Math.max(-1.4,Math.min(1.4,el+dy*.006));request();
};
canvas.onpointerup=e=>{if(!drag)return;const p=drag.p,dx=e.clientX-drag.x0,dy=e.clientY-drag.y0;if(drag.preview&&p&&!p.spring){p.target=rad(p.steps[p.step]);}if(p)interact(p,dx,dy,e.shiftKey,e.clientX,e.clientY);drag=null;canvas.style.cursor='default'};
canvas.onpointercancel=()=>{if(drag?.preview){drag.p.target=rad(drag.p.steps[drag.p.step]);request()}drag=null;canvas.style.cursor='default'};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.6,Math.min(15,zoom*Math.exp(-e.deltaY*.001)));request()},{passive:false});
new ResizeObserver(()=>{if(ready)request()}).observe(canvas);
async function load(){try{if(!gl)throw Error('WebGL недоступен. Включи аппаратное ускорение в Chrome или Edge.');init();let d=atob(DATA),u=new Uint8Array(d.length);for(let i=0;i<d.length;i++)u[i]=d.charCodeAt(i);let raw=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(raw.byteLength!==parts.reduce((n,p)=>n+p.count*12,0))throw Error('Некорректный размер геометрии');const dv=new DataView(raw);for(const p of parts){if(!p.id||['lamp','segment','push'].includes(p.kind))continue;let zmax=-Infinity;for(let i=p.start;i<p.start+p.count;i++){zmax=Math.max(zmax,dv.getInt16(i*12+4,true)/32767)}let sum=[0,0,0],num=0;for(let i=p.start;i<p.start+p.count;i++){let z=dv.getInt16(i*12+4,true)/32767;if(z<zmax-.012)continue;for(let k=0;k<3;k++)sum[k]+=dv.getInt16(i*12+2*k,true)/32767;num++;}if(num)p.tip=sum.map((x,k)=>x/num-p.pivot[k]);}gl.bufferData(gl.ARRAY_BUFFER,raw,gl.STATIC_DRAW);ready=true;$('loading').style.display='none';frame(false);sync();say('Модель готова. Камера зафиксирована как 2D; для работы используй клики по тумблерам и селекторам.');window.MODEL_READY=true;window.PANEL_PARTS=parts;}catch(e){$('loading').textContent='Ошибка: '+e.message;console.error(e)}}
function envValue(key){if(key==='gpu'||key==='apuMaint'||key==='batteryFault'||key==='standbyFault')return system[key];if(key.startsWith('eng'))return system.eng[Number(key.slice(-1))-1];return system.trFault[Number(key.slice(-1))-1];}
for(const el of document.querySelectorAll('[data-env]')){el.checked=envValue(el.dataset.env);el.onchange=()=>{let key=el.dataset.env,v=el.checked;if(key==='gpu')gpuPanelMessage='';if(key.startsWith('eng'))Electrical.command(system,key+'Preset',v?'ON':'OFF');else if(key.startsWith('tr'))system.trFault[Number(key.slice(-1))-1]=v;else system[key]=v;sync();};}
function resetNewInputs(){for(const e of document.querySelectorAll('[data-tank]'))e.value=system.fuelQty[+e.dataset.tank];$('fuelTemp').value=system.fuelTemp;for(const e of document.querySelectorAll('[data-press]'))e.value=system[e.dataset.press];for(const e of document.querySelectorAll('[data-fault]'))e.checked=false;}
for(const e of document.querySelectorAll('[data-tank]')){e.value=system.fuelQty[+e.dataset.tank];e.onchange=()=>{system.fuelQty[+e.dataset.tank]=Math.max(0,Math.min(+e.max,Number(e.value)||0));e.value=system.fuelQty[+e.dataset.tank];sync()}}
for(const e of document.querySelectorAll('[data-press]')){const k=e.dataset.press;e.value=system[k];e.onchange=()=>{system[k]=Number(e.value)||0;if(k==='pressCruiseAlt')system[k]=Math.max(0,Math.min(41000,system[k]));if(k==='pressAircraftAlt')system[k]=Math.max(0,Math.min(41000,system[k]));if(k==='pressLandingAlt')system[k]=Math.max(0,Math.min(14000,system[k]));e.value=system[k];sync();};}
$('fuelTemp').value=system.fuelTemp;$('fuelTemp').onchange=()=>{system.fuelTemp=Math.max(-60,Math.min(60,Number($('fuelTemp').value)||0));$('fuelTemp').value=system.fuelTemp;sync()};
for(const e of document.querySelectorAll('[data-fault]'))e.onchange=()=>{const [key,k]=e.dataset.fault.split(':');system[key][k]=e.checked;sync()};
$('service').onclick=()=>{if(system.eng.some(Boolean)){say('Учебное обслуживание IDG доступно после остановки обоих двигателей.');return;}system.drive=[true,true];sync();say('IDG восстановлены на земле.');};
$('apuFault').onchange=e=>{system.apuInject=e.target.value;sync()};$('latch').onchange=e=>{latchCommands=e.target.checked;if(!latchCommands)for(const p of parts.filter(p=>p.commandLever)){p.step=1;p.target=rad(p.steps[1]);}request()};setInterval(()=>{const prev=JSON.stringify([live.flight,live.lights,live.caution,live.engines.map(({at,...e})=>e),live.lamp,live.meter,live.fuel,live.hydraulic,live.air,live.anti,live.press,system.apuPhase,system.apuRPM,system.apuEGT]);live=Electrical.refresh(system);if(prev!==JSON.stringify([live.flight,live.lights,live.caution,live.engines.map(({at,...e})=>e),live.lamp,live.meter,live.fuel,live.hydraulic,live.air,live.anti,live.press,system.apuPhase,system.apuRPM,system.apuEGT])||Math.abs(byName['APU EGT needle'].target-rad(-270*system.apuEGT/1000))>.0001)sync();},100);document.addEventListener('visibilitychange',()=>{if(ready&&!document.hidden)sync();});
load();
