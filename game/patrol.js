function patrol({world,cam,player,solids,Mesh,Box,Mat,Group,Cylinder,Vec,canvas,wake}){
 const $=id=>document.getElementById(id), pos=cam.position, music=new Audio('./pulse.mp3'), touch=matchMedia('(pointer:coarse)').matches;
 music.loop=true;music.volume=.29;
 const game=window.patrol={active:false,ride:false,run:false}, radar=$('radar').getContext('2d');
 let queued=false,elapsed=0,last=-2,boost=0,health=100,stage='ready',sound=true,fire=false,gate=false,
     cooldown=0,alertUntil=0,audio,hit=0,drag=null,angle=.15,gunTime=0,droneList=[],items=[],bolts=[];
 const overhead=cam.clone(false);
 game.top=false;
 function changeView(){
   game.top=!game.top;
   $('pilot').hidden=!game.top;
   $('play').classList.toggle('aerial',game.top);
   $('viewBtn').textContent=game.top?'First person':'Top view';
   if(game.top){angle=0;player.pitch=0}
   alertMsg(game.top?'Top view  ·  Turn to aim':'First person',1.2)
 }
 $('viewBtn').onclick=changeView;
 game.camera=()=>{
   if(!game.top)return cam;
   const yaw=player.yaw;
   overhead.aspect=cam.aspect;overhead.fov=62;overhead.near=.3;overhead.far=300;
   overhead.position.set(pos.x-13.46*Math.sin(yaw),70,pos.z-13.46*Math.cos(yaw));
   overhead.rotation.set(-Math.PI/2,yaw,0,'YXZ');overhead.updateProjectionMatrix();
   return overhead
 };
 const targets=[[-250,76],[-199,52],[-104,18],[-24,39],[135,-25],[230,-16.5]];
 const loot=[[-252,53],[-159,49],[-100,24],[-43,41],[80,21],[125,-65]];
 const materials=new Map(),box=new Box(1,1,1),disc=new Cylinder(1,1,1,18);
 function mesh(parent,color,x,y,z,w,h,d,geom=box){
   if(!materials.has(color))materials.set(color,new Mat({color,toneMapped:false}));
   let m=new Mesh(geom,materials.get(color));m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m);return m
 }
 const dark=0x102835,white=0xd5e6e3,red=0xff4936,cyan=0x56ffdb,orange=0xffbd54;
 function group(parent){let g=new Group();parent.add(g);return g}
 world.add(cam);
 const weapon=group(cam),bike=group(cam);
 mesh(weapon,dark,0,0,0,.145,.14,.47);
 mesh(weapon,white,0,.032,-.07,.16,.08,.27);
 mesh(weapon,dark,0,.082,-.05,.083,.04,.18);
 mesh(weapon,cyan,0,.108,-.05,.04,.013,.12);
 for(let i of [-1,1])mesh(weapon,cyan,i*.075,.02,.06,.012,.023,.22);
 weapon.scale.setScalar(.78);let muzzle=mesh(weapon,cyan,0,0,-.29,.11,.11,.2);
 mesh(bike,dark,0,-.265,-.56,.84,.052,.058);
 mesh(bike,dark,0,-.25,-.49,.23,.1,.1);
 mesh(bike,cyan,0,-.23,-.435,.148,.022,.009);
 for(let i of [-1,1]){
  mesh(bike,white,i*.33,-.267,-.56,.2,.077,.091);
  mesh(bike,cyan,i*.25,-.265,-.56,.025,.081,.097);
  mesh(bike,dark,i*.19,-.34,-.6,.058,.21,.09).rotation.z=-i*.37;
 }
 targets.forEach(([x,z],i)=>{
  let g=group(world),p=player.free(x,z,1);
  g.position.set(p.x,2.5,p.z);
  mesh(g,dark,0,0,0,1.55,.7,.92);
  mesh(g,red,0,.02,0,1.62,.22,1);
  mesh(g,white,0,.4,0,1.14,.15,.8);
  mesh(g,0xffdb75,0,0,.52,.44,.29,.05);
  let blades=[];
  for(let a of [-1,1])for(let b of [-1,1]){
   mesh(g,dark,a*.9,.14,b*.48,.89,.15,.28);
   mesh(g,red,a*1.25,.23,b*.51,.26,.14,.26,disc);
   blades.push(mesh(g,dark,a*1.25,.36,b*.51,.92,.045,.11))
  }
  droneList.push({g,x:p.x,z:p.z,hp:3,blades,next:0})
 });
 loot.forEach(([x,z],i)=>{
   let p=player.free(x,z,.55),g=group(world),color=[cyan,orange,0xa5a1ff][i%3];
   mesh(g,dark,0,0,0,.95,.95,.95);
   for(let angle of [0,Math.PI/2]){let band=group(g);band.rotation.y=angle;mesh(band,color,0,0,0,.2,1.01,1.01)}
   mesh(g,color,0,0,0,1.02,.15,1.02);
   g.position.set(p.x,1,p.z);items.push(g)
 });
 function tone(freq,end,duration){
  if(!audio||!sound)return;let o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime;
  o.type='triangle';o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(end,t+duration);
  v.gain.value=.105;v.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(v).connect(audio.destination);o.start();o.stop(t+duration)
 }
 function alertMsg(msg,sec=2.3){$('alert').textContent=msg;$('alert').hidden=false;alertUntil=elapsed+sec}
 function aim(dx,dy){player.yaw-=dx*.0027;angle=game.top?0:Math.max(-1.25,Math.min(1.25,angle-dy*.0027));player.pitch=angle}
 function reset(){
  game.ride=game.run=gate=false;gunTime=-1;alertUntil=0;health=100;elapsed=boost=hit=cooldown=0;last=-2;
  for(let d of droneList){d.hp=3;d.g.visible=true;d.next=2}
  items.forEach(g=>g.visible=true);bolts.forEach(b=>world.remove(b.g));bolts=[];
  player.set('walk',{x:-250.5,z:121,yaw:0});angle=.17;player.pitch=angle;cam.fov=67;cam.updateProjectionMatrix();
  alertMsg('Go through First Gate to begin',3)
 }
 function begin(fresh){
   if(!audio&&window.AudioContext)audio=new AudioContext();audio?.resume();
   if(sound)music.play().catch(()=>{});
   if(fresh){if(game.top)changeView();reset()}else player.set('walk',{x:pos.x,z:pos.z,yaw:player.yaw});player.pitch=angle;
   $('veil').hidden=true;$('play').hidden=false;document.body.classList.add('active');
   game.active=true;stage='playing';$('enter').blur();if(!touch)canvas.requestPointerLock?.()?.catch(()=>{});wake()
 }
 function stop(state){
   if(!game.active)return;
   game.active=false;window.dispatchEvent(new Event('patrolstop'));stage=state;queued=fire=false;drag=null;game.run=false;$('sprintBtn').classList.remove('hot');music.pause();if(document.pointerLockElement)document.exitPointerLock?.();document.body.classList.remove('active');
   $('veil').hidden=false;$('play').hidden=true;
   $('titleGame').textContent=state==='paused'?'Paused':state==='win'?'Campus clear':'Shield down';
   $('mission').textContent=(6-droneList.filter(d=>d.hp).length)+' / 6 drones disabled   ·   '+items.filter(i=>!i.visible).length+' / 6 caches found   ·   '+Math.floor(elapsed)+'s';
   $('enter').textContent=state==='paused'?'Resume':'Play again';$('restart').hidden=state!=='paused'
 }
 function ride(){game.ride=!game.ride;alertMsg(game.ride?'Hoverbike online':'On foot',1.2)}
 function toggle(){sound=!sound;$('audioToggle').textContent=sound?'Sound on':'Sound off';if(sound)music.play().catch(()=>{});else music.pause()}
 $('enter').disabled=false;$('enter').textContent='Start patrol  →';$('enter').onclick=()=>begin(stage!=='paused');
 $('restart').onclick=()=>begin(true);$('pauseBtn').onclick=()=>stop('paused');$('audioToggle').onclick=toggle;
 $('sprintBtn').onclick=()=>{game.run=!game.run;$('sprintBtn').classList.toggle('hot',game.run)};$('rideBtn').onclick=ride;
 if(touch)$('tips').textContent='Move with the left stick. Drag to aim. Hold FIRE to shoot. Tap Top view to switch cameras.';
 if(touch)$('tips').style.display='block';
 const hold=e=>{queued=fire=true;e.currentTarget.setPointerCapture?.(e.pointerId)};
 $('blast').onpointerdown=hold;
 canvas.addEventListener('pointerdown',e=>{if(!game.active)return;
   if(e.pointerType==='touch'||!document.pointerLockElement){drag=[e.clientX,e.clientY,e.pointerId];canvas.setPointerCapture(e.pointerId)}
   if(e.pointerType!=='touch'&&e.button===0)queued=fire=true
 });
 window.addEventListener('pointermove',e=>{
  if(!game.active)return;
  if(document.pointerLockElement===canvas)aim(e.movementX,e.movementY);
  else if(drag&&drag[2]===e.pointerId){aim((e.clientX-drag[0])*1.6,(e.clientY-drag[1])*1.6);drag=[e.clientX,e.clientY,e.pointerId]}
 });
 for(let ev of ['pointerup','pointercancel'])window.addEventListener(ev,e=>{if(drag?.[2]===e.pointerId)drag=null;if(e.pointerType!=='touch'||e.target===$('blast'))fire=false});
 document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&game.active)stop('paused')});
 window.addEventListener('blur',()=>stop('paused'));
 window.addEventListener('keydown',e=>{
   if(!game.active)return;
   if(['Escape','KeyP','KeyC','KeyR','KeyM','Space'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
    if(e.code==='KeyP'||e.code==='Escape')stop('paused');if(e.code==='KeyC')changeView();if(e.code==='KeyR')ride();if(e.code==='KeyM')toggle();if(e.code==='Space')queued=fire=true}
   if(e.shiftKey||e.code.startsWith('Shift'))game.run=true
 },true);
 window.addEventListener('keyup',e=>{if(e.code==='Space')fire=false;if(e.code.startsWith('Shift'))game.run=false});

 const barriers=solids.filter(b=>b.y1>1.5&&b.y0<3.6).flatMap(b=>b.p.map(([x,z],i)=>{let [u,v]=b.p[(i+1)%b.p.length];return [x,z,u-x,v-z]}));
 function clear(v){
   let dx=v.x-pos.x,dz=v.z-pos.z;
   for(let [x,z,a,b] of barriers){
     let det=dx*b-dz*a;if(Math.abs(det)<1e-6)continue;
     let t=((x-pos.x)*b-(z-pos.z)*a)/det;if(t<=.005||t>=.995)continue;
     let u=((x-pos.x)*dz-(z-pos.z)*dx)/det;if(u>=0&&u<=1)return false
   }return true
 }
 function dot(v,color,size){
   let x=v.x-pos.x,z=v.z-pos.z,c=Math.cos(player.yaw),s=Math.sin(player.yaw),k=Math.min(2.2,122/(Math.hypot(x,z)||1));
   radar.fillStyle=color;radar.beginPath();radar.arc(140+(x*c-z*s)*k,140+(z*c+x*s)*k,size,0,7);radar.fill()
 }
 function bolt(a,b,color,speed){
   let g=mesh(world,color,a.x,a.y,a.z,.12,.12,speed>80?2.2:.85);g.lookAt(b);
   bolts.push({g,vel:b.clone().sub(a).normalize().multiplyScalar(speed),life:a.distanceTo(b)/speed,hostile:speed<80})
 }
 game.tick=dt=>{if(!game.active)return;
   elapsed+=dt;let forward=cam.getWorldDirection(new Vec()),best=null,dist=Infinity,target=null,score=.0;
   if(!gate&&pos.z<102&&Math.abs(pos.x+250.5)<9){gate=true;alertMsg('Sher-e-Bangla Agricultural University',4);tone(340,710,.35)}
   $('alert').hidden=elapsed>alertUntil;
   bike.visible=!game.top&&game.ride;weapon.visible=!game.top&&!game.ride;
   weapon.position.set(.238,-.193,-.56+Math.max(0,.09-elapsed+gunTime));muzzle.visible=elapsed-gunTime<.075;
   radar.clearRect(0,0,280,280);radar.strokeStyle='#629387';radar.beginPath();radar.arc(140,140,76,0,7);radar.stroke();
   radar.fillStyle='#93ffe6';radar.beginPath();radar.moveTo(140,126);radar.lineTo(150,150);radar.lineTo(140,145);radar.lineTo(130,150);radar.fill();
   items.forEach((g,i)=>{if(!g.visible)return;g.rotation.y+=dt;g.position.y=1+Math.sin(elapsed*2+i)*.18;
     let range=g.position.distanceTo(pos);if(range<28)dot(g.position,'#70ffdf',6);
     if(range<3.6){g.visible=false;tone(510,1120,.25);
       if(i%3===0){health=Math.min(100,health+45);alertMsg('Shield cell  +45')}
       if(i%3===1){boost=elapsed+21;alertMsg('Rapid pulse  ·  21 seconds')}
       if(i%3===2){cooldown=elapsed+18;alertMsg('Phase shield  ·  18 seconds')}
     }
   });
   droneList.forEach((d,i)=>{
     if(!d.hp)return;let v=d.g.position;v.x=d.x+Math.sin(elapsed*1.2+i)*1.15;v.y=2.75+.38*Math.cos(elapsed*2+i);
     d.g.rotation.y=Math.atan2(pos.x-v.x,pos.z-v.z);d.blades.forEach(b=>b.rotation.y+=dt*28);
     dot(v,'#ff795e',8);let range=v.distanceTo(pos);
     if(range<dist){best=v;dist=range}
     if(!gate||range>66)return;
     let ray=v.clone().sub(pos);if(game.top)ray.y=0;let bearing=ray.normalize().dot(forward);
     if(bearing>Math.cos(Math.atan(1.35/range)+(touch?.055:.025))&&bearing>score&&clear(v)){target=d;score=bearing}
     if(range<32&&elapsed>d.next&&clear(v)){d.next=elapsed+2.5;bolt(v,pos.clone(),red,14);tone(230,95,.15)}
   });
   $('aim').style.borderColor=target?'#ff6a41':'white';
   if((queued||fire)&&elapsed-last>(boost>elapsed?.105:.255)){
     queued=false;last=gunTime=elapsed;tone(810,120,.12);
     let origin=pos.clone().add(new Vec(.18,-.14,-.64).applyQuaternion(cam.quaternion));
     bolt(origin,target?target.g.position:pos.clone().addScaledVector(forward,55),cyan,150);
     if(target){target.hp--;if(!target.hp){target.g.visible=false;tone(150,43,.25);alertMsg('Drone offline',1)}else alertMsg('Hit  ·  '+target.hp+' pulses left',.45)}
   }
   bolts=bolts.filter(b=>{b.g.position.addScaledVector(b.vel,dt);b.life-=dt;
     if(b.hostile&&b.g.position.distanceTo(pos)<1.05){b.life=0;if(cooldown<elapsed){health=Math.max(0,health-13);hit=.6;tone(100,38,.19)}}
     if(b.life<=0)world.remove(b.g);return b.life>0});
   hit=Math.max(0,hit-dt*1.9);$('flash').style.opacity=hit;
   $('shield').textContent='SHIELD  '+health+(cooldown>elapsed?'  ◇ '+Math.ceil(cooldown-elapsed)+'s':'');$('power').style.width=health+'%';
   let alive=droneList.filter(d=>d.hp).length;
   $('score').textContent=(6-alive)+' / 6 drones   ·   '+items.filter(g=>!g.visible).length+' / 6 caches';
   $('actions').textContent=(game.ride?'HOVERBIKE':game.run?'SPRINT':'WALK')+'   ·   R '+(game.ride?'Dismount':'Ride')+'   ·   C Camera   ·   Space Fire   ·   M Sound   ·   P Pause';
   $('rideBtn').textContent=game.ride?'Off':'Ride';
   if(!gate){best=new Vec(-250.5,2,102);dist=best.distanceTo(pos)}
   if(best){let theta=Math.atan2(best.x-pos.x,pos.z-best.z)+player.yaw;
    $('marker').textContent=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(theta*4/Math.PI)%8+8)%8]+'  '+(gate?'DRONE':'FIRST GATE')+'  '+Math.round(dist)+' m'}
   if(!alive||!health)stop(alive?'lost':'win')
 };
}
