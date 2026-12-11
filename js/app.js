"use strict";
/* Signal Rescue: an explorer is found by trilateration. Questions live in questions.js. */
const POINTS={"Recall/Understand":4,"Application":6,"HOTS":10};
const TOTAL=QUESTIONS.length;                 // 18
const PER_ILM=3,ILMS=TOTAL/PER_ILM;           // 6 ILMs
const PER_MILESTONE=6;
const READ_LONG=8000,READ_SHORT=5000,LONG_QUESTION=85;   // reading time before the options open

const $=id=>document.getElementById(id);
const stage=$("stage"),nextBtn=$("nextBtn");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const topic=i=>ILM_NAMES[i].split(":")[1].trim().replace(/^The /,"");
const plain=t=>t.replace(/^\s*[A-C][).]\s*/i,"");        // options show no A, B, C
// Maths text: coordinates never split across lines, and symbols use a font that draws them clearly.
const maths=t=>esc(t).replace(/\([^()]{1,14}\)/g,m=>m.replace(/ /g,"\u00a0")).replace(/[√θₙ∠π]+/g,'<span class="sym">$&</span>');
let screen="intro",index=0,answers=[],order=[],sound=false,readTimer=null;

const map=$("map"),radio=$("radio");
const REWARDS=["Compass","Rescue Jeep","Rescue Boat","Rescue Helicopter"];

/* ---------- Map geometry: every circle passes through Maya's position ---------- */
const MAYA={x:470,y:436};
const STATIONS=[{x:270,y:316},{x:660,y:306},{x:440,y:641}].map(s=>({...s,r:Math.hypot(MAYA.x-s.x,MAYA.y-s.y),a:Math.atan2(MAYA.y-s.y,MAYA.x-s.x)}));
// Circles 1 and 2 also cross at Maya's mirror image over the line between the two stations.
const OTHER=(()=>{
  const [p,q]=STATIONS,dx=q.x-p.x,dy=q.y-p.y,t=((MAYA.x-p.x)*dx+(MAYA.y-p.y)*dy)/(dx*dx+dy*dy);
  return {x:2*(p.x+t*dx)-MAYA.x,y:2*(p.y+t*dy)-MAYA.y};
})();
const on=(s,k)=>({x:s.x+s.r*Math.cos(s.a+k*Math.PI/3),y:s.y+s.r*Math.sin(s.a+k*Math.PI/3)});

const LAND=(()=>{
  const blob=(cx,cy,rx,ry,seed)=>{             // smooth closed shape from 14 points
    let v=seed;
    const rnd=()=>(v=v*16807%2147483647)/2147483647;
    const p=Array.from({length:14},(_,i)=>{const a=i/14*Math.PI*2,k=.88+rnd()*.2;return [cx+Math.cos(a)*rx*k,cy+Math.sin(a)*ry*k];});
    const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
    return "M"+mid(p[13],p[0])+p.map((c,i)=>`Q${c} ${mid(c,p[(i+1)%14])}`).join("")+"Z";
  };
  const tree=(x,y)=>`<path d="M${x} ${y}l15 30h-30Z" fill="#5f9a56"/><path d="M${x} ${y+16}l19 34h-38Z" fill="#4f8849"/>`;
  let grid="";
  for(let i=90;i<900;i+=90)grid+=`M${i} 0V860M0 ${i}H900`;
  return `<path d="${blob(452,440,442,424,11)}" fill="#a6dfee"/><path d="${blob(452,440,408,392,11)}" fill="#f2dfa4"/>
    <g stroke="#8aa85a" stroke-width="2.5"><path d="${blob(452,438,376,360,11)}" fill="#cfe39b"/><path d="${blob(420,400,290,262,29)}" fill="#bcd888"/>
    <path d="${blob(380,380,200,176,5)}" fill="#dfd992"/><path d="${blob(352,366,124,104,17)}" fill="#efe2ac"/><path d="${blob(336,356,58,46,3)}" fill="#fbf3d5"/><path d="${blob(660,590,100,76,23)}" fill="#bcd888"/></g>
    <path d="${blob(612,448,56,34,41)}" fill="#7fcde4"/>
    ${[[182,480],[222,516],[170,546],[724,420],[764,452],[700,470],[560,700],[604,722],[300,690],[336,726],[560,130],[600,154]].map(p=>tree(...p)).join("")}
    <path d="${grid}" stroke="#fff" stroke-width="2" opacity=".38"/>
    <g transform="translate(832 796)"><circle r="46" fill="#fff6e3"/><path d="M0-38L12 0H-12Z" fill="#e8480c"/><path d="M0 38L12 0H-12Z" fill="#0c2c3a"/><path d="M-40 0h13M40 0H27" stroke="#0c2c3a" stroke-width="4"/></g>`;
})();

function maya(mood){
  const waving=mood==="found";
  return `<path d="M62 246h30v96H62ZM108 246h30v96h-30Z" fill="#2f5d73"/><path d="M52 330h42v24H46q0-18 6-24ZM106 330h42q6 6 6 24h-48Z" fill="#5b3420"/>
    <rect x="34" y="128" width="46" height="104" rx="20" fill="#1b7794"/>
    <path d="M56 252v-84q0-44 44-44t44 44v84Z" fill="#ff7a3d"/><path d="M100 124q44 0 44 44v84h-30v-84q0-34-14-44Z" fill="#e8480c"/>
    <path d="M74 130v118M126 130v118" stroke="#0c2c3a" stroke-width="9"/>
    <path d="M62 146Q24 176 34 226" fill="none" stroke="#ff7a3d" stroke-width="24" stroke-linecap="round"/><circle cx="35" cy="236" r="14" fill="#b9713f"/>
    ${waving?`<g class="wavearm"><path d="M140 146Q178 120 176 70" fill="none" stroke="#e8480c" stroke-width="24" stroke-linecap="round"/><circle cx="176" cy="56" r="15" fill="#b9713f"/></g>`
      :`<path d="M138 146Q176 176 166 226" fill="none" stroke="#e8480c" stroke-width="24" stroke-linecap="round"/><circle cx="165" cy="236" r="14" fill="#b9713f"/>`}
    <path d="M58 74q-6 60 10 66h64q16-6 10-66Z" fill="#2b1710"/><rect x="88" y="108" width="24" height="26" fill="#a4602f"/><ellipse cx="100" cy="82" rx="36" ry="40" fill="#b9713f"/>
    <path d="M28 66q72 20 144 0-8-14-30-16-4-40-42-40T58 50q-22 2-30 16Z" fill="#e9c46a"/><path d="M58 50q42 12 84 0l2 10q-44 12-88 0Z" fill="#8a4b1c"/>
    <circle cx="86" cy="86" r="5" fill="#2b1710"/><circle cx="114" cy="86" r="5" fill="#2b1710"/>${waving?`<path d="M84 99q16 18 32 0Z" fill="#fff"/>`:`<path d="${mood==="lost"?"M88 106q12-8 24 0":"M86 101q14 10 28 0"}" fill="none" stroke="#2b1710" stroke-width="4" stroke-linecap="round"/>`}`;
}
const mayaFigure=mood=>`<svg class="maya" viewBox="10 4 190 352" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${maya(mood)}</svg>`;

// done: questions answered. Each one traces 1/6 of the current station's circle.
function drawMap(done,note,fresh){
  let rings="",towers="",marks="";
  STATIONS.forEach((s,i)=>{
    const parts=Math.max(0,Math.min(6,done-i*6)),live=screen==="question"&&Math.floor(done/6)===i;
    if(parts===6)rings+=`<circle class="disc" cx="${s.x}" cy="${s.y}" r="${s.r}"/>`;
    for(let k=0;k<parts;k++){
      const a=on(s,k),b=on(s,k+1);
      rings+=`<path class="ring${fresh&&i*6+k===done-1?" fresh":""}" pathLength="1" d="M${a.x} ${a.y}A${s.r} ${s.r} 0 0 1 ${b.x} ${b.y}"/>`;
    }
    if(live){
      const t=on(s,parts);
      rings+=`<path class="beam" d="M${s.x} ${s.y}L${t.x} ${t.y}"/><circle class="tip" cx="${t.x}" cy="${t.y}" r="13"/>`;
      towers+=`<circle class="ping" cx="${s.x}" cy="${s.y-42}" r="26"/>`;
    }
    towers+=`<g transform="translate(${s.x} ${s.y})"><path d="M-20 18L0-38 20 18M-13 0H13M-7-18H7M-16 10L10-6M16 10L-10-6" fill="none" stroke="#0c2c3a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cy="-42" r="10" fill="#ff7a3d" stroke="#0c2c3a" stroke-width="5"/></g>
      <text class="station" x="${s.x}" y="${s.y+48}">Station ${i+1}</text>`;
  });
  const pin=(p,t)=>`<g transform="translate(${p.x} ${p.y})"><path d="M0 0Q-38-42-38-68a38 38 0 0 1 76 0Q38-42 0 0Z" fill="#0c2c3a"/><text class="maybe" y="-66">${t}</text></g>`;
  if(done>=12&&done<18)marks=pin(MAYA,"?")+pin(OTHER,"?");
  if(done>=18)marks=`<circle cx="${MAYA.x}" cy="${MAYA.y}" r="20" fill="#0c2c3a"/><circle cx="${MAYA.x}" cy="${MAYA.y}" r="9" fill="#fff"/><g transform="translate(${MAYA.x-50} ${MAYA.y-188}) scale(.5)">${maya("found")}</g>`;
  map.innerHTML=`<svg viewBox="0 0 900 860" aria-hidden="true">${LAND}${rings}${towers}${marks}</svg>${note?`<div class="note">${note}</div>`:""}`;
  map.setAttribute("aria-label",`Island map with three radio stations. ${Math.floor(done/6)} of 3 circles complete.`);
}

/* ---------- Reward drawings ---------- */
const PRIZE=[
  `<circle cx="130" cy="106" r="84" fill="#0c2c3a"/><circle cx="130" cy="106" r="68" fill="#fff"/><rect x="116" y="4" width="28" height="24" rx="8" fill="#e8480c"/><path d="M130 46v12M130 154v12M70 106h12M178 106h12" stroke="#0c2c3a" stroke-width="7" stroke-linecap="round"/><path d="M164 62L142 118 118 94Z" fill="#e8480c"/><path d="M96 150L118 94 142 118Z" fill="#1b87a8"/><circle cx="130" cy="106" r="8" fill="#0c2c3a"/>`,
  `<path d="M20 148V96q0-12 12-12h44l28-46h84q12 0 12 12v34h22q18 0 18 18v46Z" fill="#ff7a3d"/><path d="M20 122h220v26H20Z" fill="#e8480c"/><path d="M92 84l20-32h30v32ZM154 52h32v32h-32Z" fill="#bfe8f4"/><rect x="118" y="22" width="50" height="14" rx="7" fill="#1b87a8"/><rect x="226" y="100" width="18" height="16" rx="6" fill="#ffe08a"/><path d="M8 140h30v14H8ZM222 140h30v14h-30Z" fill="#0c2c3a"/><g fill="#0c2c3a"><circle cx="72" cy="154" r="32"/><circle cx="190" cy="154" r="32"/></g><g fill="#fff6e3"><circle cx="72" cy="154" r="13"/><circle cx="190" cy="154" r="13"/></g>`,
  `<path d="M0 172q22-14 44 0t44 0 44 0 44 0 44 0 44 0V200H0Z" fill="#1b87a8"/><path d="M14 112H250Q238 168 196 172H60Q26 160 14 112Z" fill="#ff7a3d"/><path d="M14 112H250l-5 18H19Z" fill="#e8480c"/><path d="M74 112V62q0-10 10-10h78l30 60Z" fill="#fff" stroke="#0c2c3a" stroke-width="6" stroke-linejoin="round"/><path d="M90 68h26v24H90ZM128 68h24l12 24h-36Z" fill="#7fcde4"/><path d="M110 52V14" stroke="#0c2c3a" stroke-width="7"/><path d="M110 14h42l-12 12 12 12h-42Z" fill="#e8480c"/><circle cx="52" cy="148" r="11" fill="none" stroke="#fff" stroke-width="7"/>`,
  `<path d="M34 22H226" stroke="#0c2c3a" stroke-width="11" stroke-linecap="round"/><path d="M130 22V50" stroke="#0c2c3a" stroke-width="11"/><path d="M150 84L26 72V56H12v52h14V96l130 30Z" fill="#e8480c"/><circle cx="20" cy="82" r="22" fill="none" stroke="#0c2c3a" stroke-width="6"/><path d="M82 104q0-58 66-58h22q72 6 78 68 0 38-46 38h-70q-50 0-50-48Z" fill="#ff7a3d"/><path d="M174 60q52 8 58 48h-58Z" fill="#bfe8f4"/><rect x="112" y="68" width="44" height="40" rx="8" fill="#bfe8f4"/><path d="M84 126h162q-8 26-44 26h-70q-38 0-48-26Z" fill="#fff"/><path d="M122 152v22M198 152v22M88 180H226q14 0 18-12" fill="none" stroke="#0c2c3a" stroke-width="9" stroke-linecap="round"/>`
].map(d=>`<svg viewBox="0 0 260 200" aria-hidden="true">${d}</svg>`);

const WAVE=(()=>{
  let v=77,d="";
  for(let i=0;i<64;i++){v=v*16807%2147483647;const h=8+34*(v/2147483647)*(.45+.55*Math.abs(Math.sin(i/5)));d+=`<rect x="${i*10}" y="${23-h/2}" width="6" height="${h}" rx="3"/>`;}
  return `<svg viewBox="0 0 640 46" preserveAspectRatio="none">${d}</svg>`;
})();
const CHANNEL=`<svg viewBox="0 0 58 58" aria-hidden="true"><path d="M13 47h.1M13 30a16 16 0 0 1 16 16M13 13a33 33 0 0 1 33 33"/></svg>`;

/* ---------- Screens ---------- */
function talk(html,mood){
  radio.className="radio";
  radio.innerHTML=`<div class="talk"><div>${html}</div>${mayaFigure(mood)}</div>`;
}
function intro(){
  show("intro","","Start assessment");
  drawMap(0,"");
  talk(`<p class="sub">End of Skill assessment</p>
    <h1>Signal Rescue</h1>
    <p>Welcome back! Now that you have explored the world of Maths, it’s time for the final challenge.</p>
    <p>Maya the explorer is lost on an island. Each radio station knows how far away Maya is, but not the direction.</p>
    <p>Answer 18 questions to trace a circle around each station. Maya is where all 3 circles meet.</p>
    <p class="sub">About 20 minutes</p>`,"lost");
}
function question(){
  const q=QUESTIONS[index],ilm=Math.floor(index/PER_ILM);
  show("question",`ILM ${ilm+1}`,"Next");
  drawMap(index,`Tracing circle ${Math.floor(index/6)+1} of 3`,index%6>0);
  radio.className="radio";
  radio.innerHTML=`<div class="dial"><span>Question ${index+1} of ${TOTAL}</span><span>${esc(ILM_NAMES[ilm])}</span></div>
    <div class="screen"><div class="qtext" id="qtext" tabindex="-1">${maths(q.question)}</div></div>
    <div class="signal"><span id="status">Receiving signal</span><div class="wave" aria-hidden="true">${WAVE}<div class="in">${WAVE}</div></div></div>
    <div class="options" role="radiogroup" aria-labelledby="qtext">${order[index].map(o=>
      `<button class="option" role="radio" aria-checked="false" disabled>${CHANNEL}<span class="text">${maths(plain(o.text))}</span></button>`).join("")}</div>`;
  const time=openAfterReading(()=>{$("status").textContent="Choose a channel";});
  radio.querySelector(".in").animate([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0 0 0)"}],{duration:time,easing:"linear"});
}
function milestone(n){
  show("milestone",`Milestone ${n} of 3`,"Continue");
  drawMap(n*PER_MILESTONE,["Maya is somewhere on this circle","Two circles cross at two points","Three circles meet at one point"][n-1],true);
  talk(`<p class="sub">Milestone ${n} of 3</p>
    <h1>${n===3?"Fantastic!":"Well done!"}</h1>
    <p>You’ve completed ${n*PER_MILESTONE} questions.</p>
    <p>${["The first circle is complete. Maya is somewhere on it, but where? We need another station.",
      "The two circles cross at two points. Maya is at one of them. One more circle will show which.",
      "All three circles meet at only one point. Maya is found! This is how trilateration works."][n-1]}</p>`,n===3?"found":"calm");
}
function confirmScreen(){
  show("confirm","Final submission","Confirm submit");
  drawMap(TOTAL,"Maya is found");
  talk(`<p class="sub">Assessment complete</p>
    <h1>Ready to submit?</h1>
    <p>You have answered all 18 questions. Once submitted, your answers are locked and cannot be changed.</p>
    <p>Your result summary will be displayed after submission.</p>`,"found");
}
function report(){
  const s=score();
  show("report","Result report","End");
  drawMap(TOTAL,"Maya is found");
  radio.className="radio result";
  radio.innerHTML=`<div><h1>You scored ${s.pct.toFixed(1)}%</h1><p class="lead">Maya is safe. Here is your rescue report.</p></div>
    <div class="card prize"><div class="award">${PRIZE[s.reward-1]}<div><strong>${REWARDS[s.reward-1]}</strong><span>Rescue gear ${s.reward} of 4</span></div></div>
      <div class="points"><strong>${s.points}/${s.max}</strong><span>Rank points</span></div></div>
    <div class="card tables"><div><h2>Results by thinking level</h2>${levelBars(s)}</div>
      <div><h2>Results by ILM</h2>${s.ilm.map((p,i)=>`<div class="row"><span>${esc(topic(i))}</span><em>${p}/20</em></div>`).join("")}</div></div>`;
}
function end(){
  show("end","","");
  drawMap(TOTAL,"Maya is found");
  talk(`<h1>Thank you!</h1><p>You have completed the End of Skill assessment. Maya is on the way home.</p>`,"found");
}

/* ================= Assessment engine =================
   Scoring, shuffle seed, reward limits and reading times match Y3_L3_MA_EOS_V1. */
function fit(){                               // fixed 1920 x 1080 stage, scaled to fit the window
  const s=Math.min(innerWidth/1920,innerHeight/1080);
  stage.style.transform=`translate(-50%,-50%) scale(${s})`;
}
function setSound(on){
  sound=on;
  $("soundBtn").textContent=`Sound: ${on?"On":"Off"}`;
  $("soundBtn").setAttribute("aria-pressed",on);
  const b=$("bgm");
  if(!on){b.pause();return;}
  b.volume=.16;
  const p=b.play();
  if(p)p.catch(()=>{if(sound)setSound(false);});
}
function show(name,label,button){
  clearTimeout(readTimer);
  screen=name;
  stage.dataset.screen=name;
  $("ilmIndicator").textContent=label;
  nextBtn.hidden=!button;
  nextBtn.textContent=button;
  nextBtn.disabled=false;
}
function shuffle(list,seed){
  const a=list.slice();
  let x=(seed>>>0)||123456789;
  for(let i=a.length-1;i>0;i--){x=(1664525*x+1013904223)>>>0;const j=x%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function start(){
  index=0;
  answers=Array(TOTAL).fill(null);
  order=QUESTIONS.map((q,i)=>shuffle(q.options.map((text,original)=>({text,original})),(i+1)*997+q.question.length));
  setSound(true);
  question();
}
// Wires up the options that question() has just drawn, and opens them after the reading time.
function openAfterReading(onOpen){
  const list=[...document.querySelectorAll(".option")],length=QUESTIONS[index].question.length;
  const time=length>LONG_QUESTION?READ_LONG:READ_SHORT;
  nextBtn.disabled=true;
  list.forEach((b,i)=>{b.onclick=()=>choose(i);});
  $("qtext").focus({preventScroll:true});
  readTimer=setTimeout(()=>{list.forEach(b=>{b.disabled=false;});onOpen();},time);
  return time;
}
function choose(i){
  const list=[...document.querySelectorAll(".option")];
  if(screen!=="question"||!list[i]||list[i].disabled)return;
  answers[index]=order[index][i].original;
  list.forEach((b,n)=>{b.classList.toggle("selected",n===i);b.setAttribute("aria-checked",n===i);});
  nextBtn.disabled=false;
}
function score(){
  const level={},ilm=Array.from({length:ILMS},()=>0);
  Object.keys(POINTS).forEach(k=>{level[k]={p:0,max:0};});
  let points=0,correct=0,max=0;
  QUESTIONS.forEach((q,i)=>{
    const v=POINTS[q.thinking];
    max+=v;
    level[q.thinking].max+=v;
    if(q.options[answers[i]]!==q.answer)return;
    points+=v;correct++;level[q.thinking].p+=v;ilm[Math.floor(i/PER_ILM)]+=v;
  });
  const pct=Math.round(points/max*1000)/10;
  return {level,ilm,points,correct,max,pct,reward:pct>=85?4:pct>=70?3:pct>=50?2:1};
}
function levelBars(s){
  return Object.entries(s.level).map(([k,v])=>
    `<div class="bar"><span>${esc(k)}</span><em>${v.p}/${v.max}</em><i><b style="width:${v.p/v.max*100}%"></b></i></div>`).join("");
}
function next(){
  if(nextBtn.disabled||nextBtn.hidden)return;
  if(screen==="intro")start();
  else if(screen==="question"){
    index++;
    if(index%PER_MILESTONE===0)milestone(index/PER_MILESTONE);else question();
  }
  else if(screen==="milestone"){if(index>=TOTAL)confirmScreen();else question();}
  else if(screen==="confirm"){setSound(false);report();}
  else if(screen==="report"){end();$("helpBtn").disabled=true;$("soundBtn").disabled=true;}
}
function help(open){
  $("overlay").hidden=!open;
  (open?$("closeDialog"):$("helpBtn")).focus();
}
nextBtn.onclick=next;
$("helpBtn").onclick=()=>help(true);
$("closeDialog").onclick=()=>help(false);
$("soundBtn").onclick=()=>setSound(!sound);
addEventListener("keydown",e=>{
  if(!$("overlay").hidden){
    if(e.key==="Escape")help(false);
    if(e.key==="Tab")e.preventDefault();
    return;
  }
  const pick={1:0,2:1,3:2}[e.key];
  if(pick!==undefined&&!e.ctrlKey&&!e.metaKey&&!e.altKey)choose(pick);
  else if(e.key==="Enter"&&!e.repeat&&!(e.target.closest&&e.target.closest("button"))){e.preventDefault();next();}
});
addEventListener("resize",fit);
fit();
intro();
