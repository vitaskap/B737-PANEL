'use strict';

const TrainerUI=(()=>{
 const root=document.getElementById('trainerTools');
 const status=document.getElementById('trainerCaution');
 const tabs=[...document.querySelectorAll('[data-trainer-tab]')];
 const panes=[...root.querySelectorAll('[data-trainer-pane]')];
 const lightLabels={
  landingL:'LANDING L',landingR:'LANDING R',retractL:'RETRACTABLE L',retractR:'RETRACTABLE R',
  taxi:'TAXI',turnoffL:'RUNWAY TURNOFF L',turnoffR:'RUNWAY TURNOFF R',position:'POSITION',
  strobe:'STROBE',beacon:'ANTI COLLISION',wing:'WING',wheel:'WHEEL WELL',logo:'LOGO'
 };
 let diagram='Пуск',selected=0,activePane='',lastDiagram='';
 const describe=(title,active,value,detail,focus)=>({title,active,value,detail,focus});
 const yes=v=>v?'ВКЛ':'ВЫКЛ';
 const psi=p=>Math.round(p)+' psi';
 const phaseNames={OFF:'Остановлен',PRESET:'Задан сценарием',MOTORING:'Раскрутка',IGNITION:'Розжиг',ACCEL:'Разгон после отсечки стартера',RUNNING:'Работает',SHUTDOWN:'Выбег',ABORT:'Прерван'};
 function node(tag,text,className){
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(text)element.textContent=text;
  return element;
 }
 function command(role,value){
  const result=Electrical.command(system,role,value);
  const feedback=document.getElementById('trainerFeedback');
  feedback.textContent=result;
  sync();
 }
 function open(name){
  activePane=activePane===name?'':name;
  root.hidden=!activePane;
  tabs.forEach(tab=>tab.setAttribute('aria-expanded',String(tab.dataset.trainerTab===activePane)));
  panes.forEach(pane=>pane.hidden=pane.dataset.trainerPane!==activePane);
  if(activePane)render(live);
 }
 tabs.forEach(tab=>tab.onclick=()=>open(tab.dataset.trainerTab));
 root.querySelector('[data-close]').onclick=()=>open(activePane);
 root.querySelectorAll('[data-command]').forEach(input=>{
  input.onchange=()=>command(input.dataset.command,input.type==='checkbox'?(input.checked?'ON':'OFF'):input.value);
 });
 root.querySelectorAll('[data-action]').forEach(button=>{
  button.onclick=()=>command(button.dataset.action,button.dataset.value);
 });
 status.onclick=()=>command('ackCaution','');
 const lightOptions=root.querySelector('.trainer-light-grid');
 for(const [key,label] of Object.entries(lightLabels)){
  const tile=node('label','','trainer-light');
  const input=node('input');
  input.type='checkbox';
  input.dataset.light=key;
  input.onchange=()=>command(key,input.checked?'ON':'OFF');
  tile.append(input,node('span',label),node('i'));
  lightOptions.append(tile);
 }
 function diagrams(d){
  const n=describe;
  const source=(key,i)=>n(key,!!d.bus[i],d.bus[i]||'Нет питания','Подключённый источник переменного тока.','focus');
  const pumpGroups=[Electrical.FUEL_KEYS.slice(0,2),Electrical.FUEL_KEYS.slice(2,4),Electrical.FUEL_KEYS.slice(4)];
  const tank=(i,label)=>n(label,pumpGroups[i].some(k=>d.fuel.pumpPressure[k]),d.fuel.qty[i]+' кг',pumpGroups[i].map(k=>k+' '+yes(d.fuel.pumpPressure[k])).join(' · '),'fuel');
  const duct=i=>n('DUCT '+['L','R'][i],d.air.ductAvailable[i],psi(d.air.pressure[i]),'Коллектор пневматики. Пусковой воздух доступен при достаточном давлении.','bleed');
  const packs=i=>n('PACK '+['L','R'][i],d.air.pack[i],yes(d.air.pack[i]),'Потребитель воздуха и источник подачи воздуха в кабину.','bleed');
  const hyd=i=>n('HYD '+['A','B'][i],d.flight.pressureOK[i],psi(d.hydraulic.pressure[i]),'Давление соответствующей основной системы.','hyd');
  const flight=i=>n('FLT CONTROL '+['A','B'][i],d.flight.main[i],[system.fltA,system.fltB][i],d.flight.main[i]?'Основной контур под давлением.':'Основной контур не подаёт давление к приводам.','flightView');
  const stby=n('STBY HYD',d.flight.ready,psi(d.flight.standbyPressure),d.flight.automatic?'Автоматическая команда на резерв.':d.flight.manual?'Ручная команда STBY RUD.':d.flight.alternate?'Команда ALTERNATE FLAPS.':'Запроса на резервный насос нет.','flightView');
  return {
   'Пуск':d.engines.map((e,i)=>[
    n(i===0?'ВСУ / ENG BLEED':'Пневматика',d.air.apuValve||d.air.engValve.some(Boolean),d.air.apuValve?'APU BLEED':'ENG BLEED',d.air.engValve.map(yes).join(' / '),'bleed'),
    duct(i),n('Стартер '+(i+1),e.phase==='MOTORING'||e.phase==='IGNITION',e.air?'Воздух готов':'Ожидание', 'Питание батарейной шины, доступный коллектор и отключённые PACK.'),
    n('Двигатель '+(i+1),system.eng[i],phaseNames[e.phase],Math.round(e.n2)+'% N2 · '+Math.round(e.egt)+' °C EGT')
   ]),
   'Электрика':[0,1].map(i=>[
    source('AC BUS '+(i+1),i),n('TR '+(i+1),d.tr[i],yes(d.tr[i]),'Выпрямитель переменного тока.','focus'),
    n('DC BUS '+(i+1),d.dc[i],d.dc[i]?'28 V':'Нет питания','Возможна подпитка через межшинную связь.','focus'),
    n(i?'BAT BUS':'STBY AC',i?d.batBus:d.stbyAC,yes(i?d.batBus:d.stbyAC),'Шины питания резервных потребителей.','focus')
   ]),
   'Топливо':[
    [tank(0,'Бак 1'),n('Левый коллектор',d.fuel.feed[0],yes(d.fuel.feed[0]),'Получает топливо от левых насосов или через CROSSFEED.','fuel'),n('ENG 1',system.eng[0],phaseNames[d.engines[0].phase],'Подача топлива '+yes(d.fuel.feed[0]))],
    [tank(1,'Центральный бак'),n('Центральные насосы',pumpGroups[1].some(k=>d.fuel.pumpPressure[k]),pumpGroups[1].map(k=>yes(d.fuel.pumpPressure[k])).join(' / '),'Левый насос подаёт топливо в левый коллектор, правый — в правый.','fuel')],
    [tank(2,'Бак 2'),n('Правый коллектор',d.fuel.feed[1],yes(d.fuel.feed[1]),'Получает топливо от правых насосов или через CROSSFEED.','fuel'),n('ENG 2',system.eng[1],phaseNames[d.engines[1].phase],'Подача топлива '+yes(d.fuel.feed[1]))],
    [n('CROSSFEED',d.fuel.crossfeed==='OPEN',d.fuel.crossfeed,'Соединяет левый и правый коллекторы после открытия.','fuel')]
   ],
   'Воздух':[
    [n('APU BLEED / ENG 1',d.air.apuValve||d.air.engValve[0],[d.air.apuValve,d.air.engValve[0]].map(yes).join(' / '),'Подача в левый коллектор.','bleed'),duct(0),packs(0)],
    [n('ENG 2 BLEED',d.air.engValve[1],yes(d.air.engValve[1]),'Подача в правый коллектор.','bleed'),duct(1),packs(1)],
    [n('ISOLATION',d.air.isoOpen,yes(d.air.isoOpen),'Соединяет левый и правый коллекторы.','bleed')],
    [n('Кабина',d.press.flow,Math.round(d.press.cabinAlt)+' ft','Подача воздуха от PACK. Перепад '+d.press.diffPsi.toFixed(1)+' psi.','press')]
   ],
   'Гидравлика':[[hyd(0),flight(0)],[hyd(1),flight(1),n('Закрылки',d.flight.flapDrive!=='NONE',d.flight.flapDrive,'Задняя кромка: '+d.flight.flaps.toFixed(1)+'°.','flightView')],[stby,n('Руль направления',d.flight.rudder!=='UNPOWERED',d.flight.rudder,'Источник давления на привод.','flightView'),n('LE DEVICES',d.flight.leading>.01,Math.round(d.flight.leading*100)+'%','При резервном приводе возможно выдвижение передней кромки.','flightView')]],
   'Освещение':[
    ...[
     ['AC BUS 1',d.ac[0],['landingL','retractL','turnoffL','position','beacon']],
     ['AC BUS 2',d.ac[1],['landingR','retractR','turnoffR','wing','strobe','logo']],
     ['DC BUS 1',d.dc[0],['taxi']],['DC BUS 2',d.dc[1],['wheel']]
    ].map(([label,power,keys])=>[n(label,power,power?'Питание в норме':'Нет питания','Шина питания группы внешних огней.','focus'),n(keys.map(key=>lightLabels[key]).join(' / '),keys.some(key=>d.lights.active[key]),keys.filter(key=>d.lights.active[key]).length+' из '+keys.length+' горит',keys.map(key=>lightLabels[key]+' · '+(d.lights.active[key]?'горит':system.lightSwitch[key]?'нет питания':'выкл')).join(' | '))]),
    [n('Панель',d.lights.exposure>.2,d.lights.night?'НОЧЬ':'ДЕНЬ','В ночном режиме подсветка зависит от питания.')]
   ],
   'Предупреждения':[[n('MASTER CAUTION',d.caution.master,yes(d.caution.master),'Кнопка MASTER CAUTION подтверждает накопленные события.')],...Object.entries(d.caution.causes).filter(([,causes])=>causes.length).map(([group,causes])=>[n(group,true,String(causes.length),causes.join(' · '))])]
  };
 }
 const diagramNav=root.querySelector('.diagram-tabs');
 const diagramRows=root.querySelector('.diagram-rows');
 const diagramDetail=root.querySelector('.diagram-detail');
 for(const name of Object.keys(diagrams(live))){
  const button=node('button',name);
  button.onclick=()=>{diagram=name;selected=0;lastDiagram='';renderDiagram(live);};
  diagramNav.append(button);
 }
 function renderDiagram(d){
  const rows=diagrams(d)[diagram];
  const data=rows.flat();
  selected=Math.min(selected,data.length-1);
  const next=JSON.stringify([diagram,rows,selected]);
  if(next===lastDiagram)return;
  lastDiagram=next;
  for(const tab of diagramNav.children)tab.setAttribute('aria-pressed',String(tab.textContent===diagram));
  const active=document.activeElement;
  const previous=active?.dataset?.diagramIndex;
  const followFocused=active===diagramDetail.lastElementChild;
  let index=0;
  diagramRows.replaceChildren(...rows.map(row=>{
   const lane=node('div','','diagram-lane');
   for(const [step,item] of row.entries()){
    const i=index++;
    const button=node('button','','diagram-node'+(item.active?' diagram-live':'')+(step>0&&item.active&&row[step-1].active?' diagram-flow':''));
    button.dataset.diagramIndex=i;
    button.setAttribute('aria-pressed',String(i===selected));
    button.append(node('strong',item.title),node('span',item.value));
    button.onclick=()=>{selected=i;renderDiagram(live);};
    lane.append(button);
   }
   return lane;
  }));
  const item=data[selected];
  diagramDetail.replaceChildren(node('strong',item.title),node('p',item.detail));
  if(item.focus){
   const button=node('button','Показать на 3D-панели');
   button.onclick=()=>{open(activePane);document.getElementById(item.focus).click();};
   diagramDetail.append(button);
  }
  if(previous!==undefined)diagramRows.querySelector('[data-diagram-index="'+previous+'"]')?.focus({preventScroll:true});
  if(followFocused&&item.focus)diagramDetail.lastElementChild.focus({preventScroll:true});
 }
 function set(id,value){
  const element=document.getElementById(id);
  if(element.textContent!==value)element.textContent=value;
 }
 function render(d){
  status.classList.toggle('caution-lit',d.caution.master);
  status.setAttribute('aria-label',d.caution.master?'MASTER CAUTION включён. Подтвердить':'MASTER CAUTION выключен');
  set('trainerGroups',d.caution.groups.join(' · '));
  if(!activePane)return;
  if(activePane==='schemes'){renderDiagram(d);return;}
  for(const [i,e] of d.engines.entries()){
   set('engine'+(i+1)+'Readout',phaseNames[e.phase]+' · N2 '+Math.round(e.n2)+'% · EGT '+Math.round(e.egt)+' °C');
   set('engine'+(i+1)+'Inputs','START AIR '+yes(e.air)+' · FUEL '+yes(e.fuel)+(e.reason?' · '+e.reason:''));
   set('engine'+(i+1)+'Selector',e.selector);
  }
  set('trainerFlightState','A '+psi(d.hydraulic.pressure[0])+' · B '+psi(d.hydraulic.pressure[1])+' · STBY '+psi(d.flight.standbyPressure)+(d.flight.automatic?' · AUTO STBY':''));
  set('trainerFlightSurfaces','Элероны / РВ '+d.flight.primary+' · РН '+d.flight.rudder+' · YAW '+(d.flight.yaw||'OFF')+' · SPOILERS '+d.flight.spoilers.map(yes).join(' / '));
  const surface=d.flight.surfaces;
  set('trainerSurfaceTravel','Команда приводов, % · элероны '+surface.aileron+' · РВ '+surface.elevator+' · РН '+surface.rudder+' · спойлеры '+surface.spoiler.join(' / '));
  set('trainerFlapsState','Закрылки '+d.flight.flaps.toFixed(1)+'° · LE '+Math.round(d.flight.leading*100)+'% · привод '+d.flight.flapDrive);
  for(const input of lightOptions.querySelectorAll('input')){
   const key=input.dataset.light;
   input.checked=!!system.lightSwitch[key];
   const state=d.lights.active[key]?'Горит':input.checked?'Нет питания':'Выкл';
   input.parentElement.dataset.active=String(d.lights.active[key]);
   input.parentElement.lastElementChild.textContent=state;
  }
  for(const input of root.querySelectorAll('[data-command]')){
   if(document.activeElement===input&&input.type==='range')continue;
   const role=input.dataset.command;
   const match=/^eng([12])(Lever|Fault)$/.exec(role);
   const value=match?d.engines[Number(match[1])-1][match[2].toLowerCase()]:role==='forceFight'?!!system.flightFault.forceFight:system[role];
   if(input.type==='checkbox')input.checked=!!value;
   else input.value=value;
  }
  const faults=Object.entries(d.caution.causes).flatMap(([group,items])=>items.map(item=>group+' · '+item));
  set('trainerCautionList',d.instrument?(faults.join('\n')||'Активных причин нет'):'Индикация обесточена');
 }
 return {render,reset(){document.getElementById('trainerFeedback').textContent='';}};
})();
