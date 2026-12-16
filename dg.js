/* Interaktívne diagramy: Cytoscape (grafy, mindmapy) + vlastný krokový sekvenčný diagram */
window.DGUI=(function(){
 const D=window.DGDATA, ST={l:0,i:0,h:0};
 let cy=null, root=null, C={}, dark=false, seqK=1, collapsed=new Set(), kidsOf={}, tidy=null;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 function probe(v,prop){const e=document.createElement("div");e.style.cssText="position:absolute;visibility:hidden;pointer-events:none;"+prop+":var("+v+")";document.body.appendChild(e);const r=getComputedStyle(e)[prop==="color"?"color":"backgroundColor"];e.remove();return r}
 function colors(){
  C={ink:probe("--ink","color"),mute:probe("--mute","color"),line:probe("--line","background-color"),paper:probe("--paper","background-color"),
     accent:probe("--accent","background-color"),accentbg:probe("--accentbg","background-color"),fill:probe("--fill","background-color"),bg:probe("--bg","background-color")};
  const m=C.paper.match(/\d+/g)||[255,255,255];dark=(+m[0]*299+ +m[1]*587+ +m[2]*114)/1000<128;
  C.font=getComputedStyle(document.body).fontFamily;
 }
 const HUE=[210,150,28,280,350,175,48,320];
 const hsl=(h,s,l)=>`hsl(${h},${s}%,${l}%)`;
 function nodeColors(n){
  if(n.kind==="mm"){
   if(n.lvl===1)return{bg:C.accent,bd:C.accent,fg:"#fff"};
   const h=HUE[n.br%HUE.length];
   if(n.lvl===2)return dark?{bg:hsl(h,42,28),bd:hsl(h,55,55),fg:C.ink}:{bg:hsl(h,75,88),bd:hsl(h,55,52),fg:C.ink};
   return dark?{bg:hsl(h,28,20),bd:hsl(h,32,40),fg:C.ink}:{bg:hsl(h,65,96),bd:hsl(h,40,70),fg:C.ink};
  }
  if(n.kind==="box"&&n.lv!=null){const l=n.lv;return dark?{bg:hsl(210,50,18+l*6),bd:C.accent,fg:C.ink}:{bg:hsl(210,85,96-l*6),bd:C.accent,fg:C.ink}}
  switch(n.kind){
   case"actor":return{bg:C.accentbg,bd:C.accent,fg:C.ink};
   case"pkg":case"node":return{bg:C.paper,bd:C.mute,fg:C.ink};
   case"start":case"end":case"fork":return{bg:C.ink,bd:C.ink,fg:C.ink};
   default:return{bg:C.paper,bd:C.mute,fg:C.ink};
  }
 }
 function styles(){
  const lab={"font-family":C.font,"color":"data(fg)","text-wrap":"wrap","text-valign":"center","text-halign":"center"};
  return[
   {selector:"node",style:Object.assign({},lab,{label:"data(disp)","background-color":"data(bg)","border-color":"data(bd)","border-width":1.5,shape:"round-rectangle",width:"label",height:"label",padding:"11px","font-size":13,"text-max-width":"230px"})},
   {selector:"node[kind='mm'][lvl=1]",style:{"font-size":15,"font-weight":700,"text-max-width":"170px",padding:"13px"}},
   {selector:"node[kind='mm'][lvl=2]",style:{"font-weight":600,"border-width":2}},
   {selector:"node[kind='mm'][?kids]",style:{"border-width":2.5}},
   {selector:"node[kind='uc']",style:{shape:"ellipse",padding:"20px","border-color":C.accent,"text-max-width":"150px"}},
   {selector:"node[kind='actor']",style:{shape:"round-rectangle","border-color":C.accent,"border-width":2,"font-weight":600}},
   {selector:"node[kind='cls']",style:{shape:"rectangle","border-color":C.ink,"font-weight":600,padding:"14px"}},
   {selector:"node[kind='db']",style:{shape:"barrel",padding:"14px","text-max-width":"150px"}},
   {selector:"node[kind='comp']",style:{shape:"rectangle",padding:"12px"}},
   {selector:"node[kind='dec']",style:{shape:"hexagon",padding:"16px","text-max-width":"130px","font-size":12}},
   {selector:"node[kind='start']",style:{shape:"ellipse",width:20,height:20,label:""}},
   {selector:"node[kind='end']",style:{shape:"ellipse",width:24,height:24,label:"","border-width":4,"border-color":C.paper,"outline-width":2,"outline-color":C.ink,"outline-opacity":1}},
   {selector:"node[kind='fork']",style:{shape:"rectangle",width:90,height:7,label:"",padding:0}},
   {selector:"node:parent",style:{"background-opacity":.75,"border-width":1.5,"border-style":"solid","text-valign":"top","text-halign":"center",padding:"18px","font-weight":700,"font-size":13,width:"auto",height:"auto","text-margin-y":-2}},
   {selector:"edge",style:{width:1.6,"line-color":C.mute,"target-arrow-color":C.mute,"source-arrow-color":C.mute,"target-arrow-shape":"vee","arrow-scale":1.1,"curve-style":"bezier",label:"data(label)","font-size":11,"font-family":C.font,color:C.mute,"text-background-color":C.paper,"text-background-opacity":1,"text-background-padding":"2px","text-background-shape":"roundrectangle","source-label":"data(sl)","target-label":"data(tl)","source-text-offset":22,"target-text-offset":22,"edge-distances":"node-position"}},
   {selector:"edge[k='tree']",style:{width:1.4,"target-arrow-shape":"none","curve-style":"bezier",label:""}},
   {selector:"edge[k='line']",style:{"target-arrow-shape":"none"}},
   {selector:"edge[k='inc'],edge[k='ext'],edge[k='dash'],edge[k='dep']",style:{"line-style":"dashed","line-dash-pattern":[6,4]}},
   {selector:"edge[k='gen']",style:{"target-arrow-shape":"none","source-arrow-shape":"triangle","source-arrow-fill":"hollow","arrow-scale":1.6}},
   {selector:"edge[k='real']",style:{"line-style":"dashed","line-dash-pattern":[6,4],"target-arrow-shape":"triangle","target-arrow-fill":"hollow","arrow-scale":1.6}},
   {selector:"edge[k='agg']",style:{"target-arrow-shape":"none","source-arrow-shape":"diamond","source-arrow-fill":"hollow","arrow-scale":1.6}},
   {selector:"edge[k='comp']",style:{"target-arrow-shape":"none","source-arrow-shape":"diamond","source-arrow-fill":"filled","arrow-scale":1.6}},
   {selector:"edge[k='back']",style:{"curve-style":"unbundled-bezier","control-point-distances":"data(cp)","control-point-weights":[0.5],"edge-distances":"intersection"}},
   {selector:"edge[k='bi']",style:{"source-arrow-shape":"vee"}},
   {selector:".hid",style:{display:"none"}},
   {selector:".dim",style:{opacity:.22}},
   {selector:"node.hl",style:{"border-color":C.accent,"border-width":3.5}},
   {selector:"node:selected",style:{"border-color":C.accent,"border-width":3.5,"overlay-color":C.accent,"overlay-opacity":.14,"overlay-padding":4}},
   {selector:"edge.hl",style:{"line-color":C.accent,"target-arrow-color":C.accent,"source-arrow-color":C.accent,width:2.6,color:C.accent}}
  ];
 }
 function elements(d){
  kidsOf={};d.edges.forEach(e=>{if(d.type==="tree")(kidsOf[e.s]=kidsOf[e.s]||[]).push(e.t)});
  const nodes=d.nodes.map(n=>{const c=nodeColors(n);const x=Object.assign({},n,c,{disp:n.label,kids:!!(kidsOf[n.id]&&kidsOf[n.id].length)});return{data:x}});
  const edges=d.edges.map((e,i)=>({data:{id:"__edge"+i,source:e.s,target:e.t,label:e.label||"",k:d.type==="tree"?"tree":(e.k||""),sl:e.sl||"",tl:e.tl||"",cp:e.cp!=null?e.cp:0}}));
  return nodes.concat(edges);
 }
 function descendants(id){const out=[],st=[id];while(st.length){const x=st.pop();(kidsOf[x]||[]).forEach(c=>{out.push(c);st.push(c)})}return out}
 function layoutOpts(d,animate,fit){
  const tree=d.type==="tree";
  const L=d.lay||{};return{name:"dagre",rankDir:d.dir||"TB",nodeSep:tree?10:(L.ns||48),rankSep:tree?46:(L.rs||84),edgeSep:12,animate:!!animate,animationDuration:260,fit:fit!==false,padding:26,nodeDimensionsIncludeLabels:true};
 }
 function relayout(d,animate){const vis=cy.elements().not(".hid");vis.layout(layoutOpts(d,animate,true)).run()}
 function applyCollapse(d){
  cy.batch(()=>{
   cy.elements().removeClass("hid");
   collapsed.forEach(id=>{descendants(id).forEach(x=>cy.getElementById(x).addClass("hid"))});
   cy.edges().forEach(e=>{if(e.source().hasClass("hid")||e.target().hasClass("hid"))e.addClass("hid")});
   cy.nodes().forEach(n=>{const id=n.id();if(n.data("kids")){const c=collapsed.has(id);n.data("disp",n.data("label")+(c?"  ⊕ "+descendants(id).length:""))}});
  });
 }
 function mountGraph(d){
  const el=root.querySelector("#dgc");el.innerHTML="";
  collapsed=new Set();
  cy=cytoscape({container:el,elements:elements(d),style:styles(),wheelSensitivity:.25,minZoom:.15,maxZoom:3.2,boxSelectionEnabled:true,layout:{name:"preset"}});
  if(d.lay&&d.lay.preset){cy.nodes().forEach(n=>{if(n.data("x")!=null)n.position({x:n.data("x"),y:n.data("y")})});cy.fit(cy.elements(),30)}else cy.layout(layoutOpts(d,false,true)).run();
  if(d.type==="tree"){
   cy.on("tap","node",ev=>{if(ev.originalEvent&&ev.originalEvent.shiftKey)return;const n=ev.target,id=n.id();if(!n.data("kids"))return;collapsed.has(id)?collapsed.delete(id):collapsed.add(id);applyCollapse(d);relayout(d,true)});
  }else{
   cy.on("tap","node",ev=>{if(ev.originalEvent&&ev.originalEvent.shiftKey)return;const n=ev.target;cy.elements().removeClass("hl dim");const nb=n.closedNeighborhood();cy.elements().not(nb).addClass("dim");nb.addClass("hl");n.removeClass("dim")});
  }
  cy.on("tap",ev=>{if(ev.target===cy)cy.elements().removeClass("hl dim")});
  cy.on("mouseover","node",()=>{el.style.cursor="grab"});cy.on("mouseout","node",()=>{el.style.cursor=""});
 }
 /* ---------- sekvenčný diagram krok po kroku ---------- */
 function wrap(t,n){const w=t.split(" "),L=[];let c="";w.forEach(x=>{if((c+" "+x).trim().length>n){L.push(c);c=x}else c=(c+" "+x).trim()});if(c)L.push(c);return L}
 function seqSVG(d,k){
  const n=d.parts.length,W=Math.max(560,n*230),px=i=>W/n*(i+.5),bw=Math.min(170,W/n-24),top=14,bh=46;
  let y=top+bh+34;const pos=[];
  d.items.forEach(it=>{if(it[0]==="note"){const L=wrap(it[1],Math.floor((W-120)/7.2));pos.push({y:y+8,h:L.length*17+16,L});y+=L.length*17+36}else{pos.push({y:y+22});y+=56}});
  const H=y+10,col={actor:["#e8eaf0","#444"],boundary:[dark?"#10304f":"#dbeafe",C.accent],control:[dark?"#4a3410":"#ffedd5","#d97706"],entity:[dark?"#12401f":"#dcfce7","#16a34a"],box:[C.fill,C.mute]};
  let s=`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="${esc(C.font)}" style="width:100%;height:auto;max-height:70vh"><defs><marker id="sa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="${C.ink}"/></marker></defs>`;
  d.parts.forEach((p,i)=>{const x=px(i),c=col[p[2]]||col.box;
   s+=`<line x1="${x}" y1="${top+bh}" x2="${x}" y2="${H-6}" stroke="${C.mute}" stroke-dasharray="5 5"/><rect x="${x-bw/2}" y="${top}" width="${bw}" height="${bh}" rx="10" fill="${dark&&p[2]==="actor"?C.fill:c[0]}" stroke="${c[1]}" stroke-width="2"/>`+
   `<text x="${x}" y="${top+(p[2]==="box"?bh/2+5:bh/2-2)}" text-anchor="middle" font-size="14" font-weight="600" fill="${C.ink}">${esc(p[1])}</text>`+(p[2]==="box"?"":`<text x="${x}" y="${top+bh/2+14}" text-anchor="middle" font-size="11" fill="${C.mute}">«${p[2]==="actor"?"aktor":p[2]}»</text>`)});
  const idx={};d.parts.forEach((p,i)=>idx[p[0]]=i);
  d.items.forEach((it,j)=>{const cur=j===k-1,vis=j<k,o=vis?1:.0,P=pos[j],sw=cur?3:1.8,stc=cur?C.accent:C.ink;
   if(it[0]==="note"){const x0=px(0)-bw/2,x1=px(n-1)+bw/2;
    s+=`<g opacity="${o}"><rect x="${x0}" y="${P.y}" width="${x1-x0}" height="${P.h}" rx="8" fill="${dark?"#4a4320":"#fff6c2"}" stroke="${cur?C.accent:"#c9b03a"}" stroke-width="${cur?3:1.5}"/>`+P.L.map((l,q)=>`<text x="${(x0+x1)/2}" y="${P.y+20+q*17}" text-anchor="middle" font-size="13" font-weight="${cur?700:500}" fill="${C.ink}">${esc(l)}</text>`).join("")+`</g>`;
   }else{const a=px(idx[it[1]]),b=px(idx[it[2]]),dir=b>a?1:-1;
    s+=`<g opacity="${o}"><line x1="${a}" y1="${P.y}" x2="${b-dir*2}" y2="${P.y}" stroke="${stc}" stroke-width="${sw}" ${it[0]==="ret"?'stroke-dasharray="7 5"':""} marker-end="url(#sa)"/>`+
    `<text x="${(a+b)/2}" y="${P.y-8}" text-anchor="middle" font-size="13" font-weight="${cur?700:500}" fill="${cur?C.accent:C.ink}">${esc(it[3])}</text></g>`}});
  return s+"</svg>";
 }
 function mountSeq(d){
  const el=root.querySelector("#dgc");seqK=1;
  const draw=()=>{el.innerHTML=`<div class="dgseq">${seqSVG(d,seqK)}</div><div class="dgsteps"><button class="btn" data-dgs="-1" ${seqK<=1?"disabled":""}>◀ Späť</button><span class="stat">Krok <b>${seqK}</b> / ${d.items.length}</span><button class="btn" data-dgs="1" ${seqK>=d.items.length?"disabled":""}>Ďalej ▶</button><button class="btn" data-dgs="0">Od začiatku</button></div>`};
  el._seqdraw=()=>draw();el._seqd=d;draw();
 }
 /* ---------- UI ---------- */
 function ui(){
  return `<div class="row dgl" role="group" aria-label="Prednáška">${D.lect.map((l,i)=>`<button class="chip" data-dgl="${i}" aria-pressed="${i===ST.l}" title="${esc(l.name)}">${esc(l.tag)}</button>`).join("")}</div>
  <p class="dglname"></p>
  <div class="dgnav"><button class="btn" data-dgp="-1" aria-label="Predchádzajúci diagram">‹</button><select class="dgsel" aria-label="Diagram"></select><button class="btn" data-dgp="1" aria-label="Ďalší diagram">›</button></div>
  <div class="dgtools"></div>
  <div class="dgwrap"><div class="dgfloat"><div class="dgfl"><button class="chip" data-dgg="-1" aria-label="Predchádzajúci diagram">‹ Predošlý</button><button class="chip" data-dgg="1" aria-label="Ďalší diagram">Ďalší ›</button><span class="dgftitle"></span></div><div class="dgfr"><button class="chip" data-dga="in" aria-label="Priblížiť">＋</button><button class="chip" data-dga="out" aria-label="Oddialiť">－</button><button class="chip" data-dga="fit">Prispôsobiť</button><button class="chip" data-dga="full">Zavrieť ✕</button></div></div><div id="dgc" class="dgcanvas"></div><div class="dgresize" role="separator" aria-orientation="horizontal" aria-label="Zmeniť výšku okna s diagramom" tabindex="0" title="Ťahaním zmeníš výšku"><i></i></div></div>
  <div class="dgnotes"></div>`;
 }
 function cur(){const L=D.lect[ST.l];return D.d[L.ids[ST.i]]}
 function tools(d){
  const t=root.querySelector(".dgtools");
  if(d.type==="seq"){t.innerHTML=`<span class="muted">Prechádzaj správy krok po kroku.</span><button class="chip" data-dga="full">Celá obrazovka</button><button class="chip" data-dga="png">Obrázok</button>`;return}
  t.innerHTML=`<button class="chip" data-dga="in" aria-label="Priblížiť">＋</button><button class="chip" data-dga="out" aria-label="Oddialiť">－</button><button class="chip" data-dga="fit">Prispôsobiť</button><button class="chip" data-dga="lay">Rozložiť znova</button>`+
   (d.type==="tree"?`<button class="chip" data-dga="coll">Zbaliť</button><button class="chip" data-dga="exp">Rozbaliť všetko</button>`:"")+`<button class="chip" data-dga="full">Celá obrazovka</button><button class="chip" data-dga="png">Obrázok</button>`+
   `<span class="muted dghint">${d.type==="tree"?"Klikni na vetvu: zbalí sa alebo rozbalí. Uzly môžeš ťahať, Shift + ťahanie ich označí viac naraz.":"Uzly môžeš ťahať, Shift + ťahanie ich označí viac naraz, klikni na uzol pre zvýraznenie súvislostí."}</span>`;
 }
 function show(){
  const L=D.lect[ST.l];if(ST.i>=L.ids.length)ST.i=0;
  const d=cur();
  root.querySelectorAll(".dgl .chip").forEach((b,i)=>b.setAttribute("aria-pressed",i===ST.l));
  root.querySelector(".dglname").innerHTML=`<b>${esc(L.name)}</b>, ${L.ids.length} diagramov`;
  root.querySelectorAll(".dgsel").forEach(sel=>{sel.innerHTML=L.ids.map((id,i)=>`<option value="${i}">${i+1}. ${esc(D.d[id].title)}</option>`).join("");sel.value=ST.i});
  const ft=root.querySelector(".dgftitle");if(ft){ft.textContent=L.tag+", "+(ST.i+1)+"/"+L.ids.length+", "+d.title;ft.title=d.title}
  if(cy){cy.destroy();cy=null}
  const cv=root.querySelector("#dgc");cv.style.height=(ST.h&&d.type!=="seq")?ST.h+"px":"";
  tools(d);
  if(d.type==="seq")mountSeq(d);else mountGraph(d);
  const hint=d.type==="seq"?"":`<p class="muted dghint">${d.type==="tree"?"Klikni na vetvu: zbalí sa alebo rozbalí. Uzly môžeš ťahať, koliesko alebo dva prsty približujú. Shift + ťahanie označí viac uzlov, potom ich presunieš spolu.":"Uzly môžeš ťahať, koliesko alebo dva prsty približujú. Shift + ťahanie označí viac uzlov, potom ich presunieš spolu. Klikni na uzol pre zvýraznenie súvislostí."}</p>`;
  root.querySelector(".dgnotes").innerHTML=hint+(d.notes&&d.notes.length?`<ul>${d.notes.map(n=>`<li>${esc(n)}</li>`).join("")}</ul>`:"");
 }
 function setFull(on){
  const w=root&&root.querySelector(".dgwrap");if(!w)return;
  w.classList.toggle("dgfull",!!on);document.body.style.overflow=on?"hidden":"";
  if(cy){setTimeout(()=>{cy.resize();cy.fit(cy.elements().not(".hid"),26)},60)}
 }
 function step(dir){
  const flat=[];D.lect.forEach((L,li)=>L.ids.forEach((id,ii)=>flat.push([li,ii])));
  let k=flat.findIndex(p=>p[0]===ST.l&&p[1]===ST.i);k=(k+dir+flat.length)%flat.length;ST.l=flat[k][0];ST.i=flat[k][1];show();
 }
 function startResize(e){
  const h=e.target.closest&&e.target.closest(".dgresize");if(!h||!root||!root.contains(h))return;
  const cv=root.querySelector("#dgc");if(cv.querySelector(".dgseq"))return;
  e.preventDefault();const y0=e.clientY,h0=cv.getBoundingClientRect().height;h.setPointerCapture&&h.setPointerCapture(e.pointerId);h.classList.add("on");
  const mv=ev=>{const v=Math.round(Math.max(220,Math.min(innerHeight*2,h0+ev.clientY-y0)));ST.h=v;cv.style.height=v+"px";if(cy)cy.resize()};
  const up=()=>{h.classList.remove("on");h.removeEventListener("pointermove",mv);h.removeEventListener("pointerup",up);h.removeEventListener("pointercancel",up);if(cy)cy.resize()};
  h.addEventListener("pointermove",mv);h.addEventListener("pointerup",up);h.addEventListener("pointercancel",up);
 }
 function onKey(e){
  if(!root)return;
  if(e.key==="Escape"&&root.querySelector(".dgfull")){setFull(false);return}
  if(root.querySelector(".dgfull")&&(e.key==="ArrowRight"||e.key==="ArrowLeft")&&!/^(SELECT|INPUT|TEXTAREA)$/.test((e.target.tagName||""))&&!(e.target.classList&&e.target.classList.contains("dgresize"))){e.preventDefault();step(e.key==="ArrowRight"?1:-1);return}
  const h=e.target;if(h&&h.classList&&h.classList.contains("dgresize")&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();const cv=root.querySelector("#dgc");const v=Math.round(Math.max(220,cv.getBoundingClientRect().height+(e.key==="ArrowDown"?40:-40)));ST.h=v;cv.style.height=v+"px";if(cy)cy.resize()}
 }
 function lightbox(id){const o=document.createElement("div");o.className="dlb";o.innerHTML=`<img src="diagramy/${id}.png" alt="">`;o.onclick=()=>o.remove();document.body.appendChild(o)}
 function onClick(e){
  if(!root||!root.contains(e.target))return;
  const t=e.target.closest("[data-dgl],[data-dgp],[data-dga],[data-dgs],[data-dgg]");if(!t)return;
  const d=cur();
  if(t.dataset.dgg!=null){step(+t.dataset.dgg);return}
  if(t.dataset.dgl!=null){ST.l=+t.dataset.dgl;ST.i=0;show()}
  else if(t.dataset.dgp!=null){const L=D.lect[ST.l];ST.i=(ST.i+ +t.dataset.dgp+L.ids.length)%L.ids.length;show()}
  else if(t.dataset.dgs!=null){const v=+t.dataset.dgs,el=root.querySelector("#dgc");seqK=v===0?1:Math.min(d.items.length,Math.max(1,seqK+v));el._seqdraw()}
  else if(t.dataset.dga){const a=t.dataset.dga;
   if(a==="png"){lightbox(d.id);return}
   if(a==="full"){setFull(!root.querySelector(".dgwrap").classList.contains("dgfull"));return}
   if(!cy)return;
   if(a==="in"||a==="out"){const f=a==="in"?1.3:1/1.3;cy.zoom({level:Math.min(3.2,Math.max(.15,cy.zoom()*f)),renderedPosition:{x:cy.width()/2,y:cy.height()/2}})}
   else if(a==="fit")cy.fit(cy.elements().not(".hid"),26);
   else if(a==="lay"){cy.elements().removeClass("hl dim");if(d.lay&&d.lay.preset){cy.nodes().forEach(n=>{if(n.data("x")!=null)n.position({x:n.data("x"),y:n.data("y")})});cy.fit(cy.elements(),30)}else relayout(d,true)}
   else if(a==="coll"){collapsed=new Set();cy.nodes().forEach(n=>{if(n.data("kids")&&n.data("lvl")>=2)collapsed.add(n.id())});applyCollapse(d);relayout(d,true)}
   else if(a==="exp"){collapsed=new Set();applyCollapse(d);relayout(d,true)}
  }
 }
 function onChange(e){if(root&&e.target.classList&&e.target.classList.contains("dgsel")&&root.contains(e.target)){ST.i=+e.target.value;show()}}
 function mount(r){
  destroy();root=r;colors();
  if(!window.__dgBound){document.addEventListener("click",onClick);document.addEventListener("change",onChange);document.addEventListener("pointerdown",startResize);document.addEventListener("keydown",onKey);document.addEventListener("mousedown",e=>{if(cy)cy.nodes(":parent")[e.shiftKey||e.ctrlKey||e.metaKey?"panify":"unpanify"]()},true);window.__dgBound=true}
  r.innerHTML=ui();show();
 }
 function destroy(){if(cy){try{cy.destroy()}catch(e){}cy=null}root=null;document.body.style.overflow="";document.querySelectorAll(".dlb").forEach(x=>x.remove())}
 return{mount,destroy,get cy(){return cy}};
})();
