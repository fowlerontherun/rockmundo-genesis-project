export type PerformanceStyle = {
  id:string; travelEvery:number; travelScale:number; maxRoamers:number; exchanges:boolean; spins:boolean;
  jump:boolean; groove:number; head:number; sway:number; gesture:number; singer:'punch'|'reach'|'wave'|'mixed';
};

const profiles:Record<string,PerformanceStyle>={
  rock:{id:'rock',travelEvery:1,travelScale:1,maxRoamers:2,exchanges:true,spins:true,jump:true,groove:1,head:1,sway:1,gesture:1,singer:'mixed'},
  metal:{id:'metal',travelEvery:1,travelScale:.84,maxRoamers:2,exchanges:true,spins:false,jump:true,groove:1.15,head:1.2,sway:.75,gesture:1,singer:'punch'},
  punk:{id:'punk',travelEvery:1,travelScale:1,maxRoamers:2,exchanges:true,spins:true,jump:true,groove:1.18,head:1.1,sway:.9,gesture:1,singer:'reach'},
  indie:{id:'indie',travelEvery:2,travelScale:.72,maxRoamers:1,exchanges:false,spins:false,jump:false,groove:.72,head:.65,sway:.9,gesture:.65,singer:'reach'},
  pop:{id:'pop',travelEvery:1,travelScale:.85,maxRoamers:2,exchanges:true,spins:true,jump:true,groove:.92,head:.55,sway:1.2,gesture:.9,singer:'wave'},
  dance:{id:'dance',travelEvery:2,travelScale:.8,maxRoamers:1,exchanges:false,spins:false,jump:true,groove:1.06,head:.55,sway:1.2,gesture:.85,singer:'wave'},
  acoustic:{id:'acoustic',travelEvery:0,travelScale:.3,maxRoamers:1,exchanges:false,spins:false,jump:false,groove:.35,head:.35,sway:.55,gesture:.4,singer:'reach'},
  jazz:{id:'jazz',travelEvery:3,travelScale:.45,maxRoamers:1,exchanges:false,spins:false,jump:false,groove:.48,head:.5,sway:.8,gesture:.45,singer:'reach'}
};
export function performanceStyle(genre:string|null|undefined):PerformanceStyle{
  const label=(genre??'').toLowerCase().replace(/[_-]/g,' ');
  if(/acoustic|folk|classical|country|singer.songwriter/.test(label))return profiles.acoustic;
  if(/jazz|soul|blues/.test(label))return profiles.jazz;
  if(/metal|grindcore|hardcore/.test(label))return profiles.metal;
  if(/punk|ska/.test(label))return profiles.punk;
  if(/britpop|indie|alternative|shoegaze/.test(label))return profiles.indie;
  if(/electronic|dance|techno|house|trance|disco/.test(label))return profiles.dance;
  if(/pop|r&b|hip hop|rap/.test(label))return profiles.pop;
  return profiles.rock;
}
export function genreTravelAllowed(style:PerformanceStyle,cycle:number):boolean{
  return Number.isFinite(cycle)&&style.travelEvery>0&&cycle%style.travelEvery===0;
}
