/* WiseMoney mascot: one SVG rig, every pose is a set of numbers moved by springs. No library. */
(function(){
var NS='http://www.w3.org/2000/svg',mq=matchMedia('(prefers-reduced-motion: reduce)'),calm={get matches(){return mq.matches||!!window.LIEVRE_FIXE}};
var DEFS='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'
+'<radialGradient id="lv-fur" cx=".42" cy=".28" r=".85"><stop offset="0" stop-color="#d8a86c"/><stop offset=".5" stop-color="#b17b47"/><stop offset="1" stop-color="#6f4525"/></radialGradient>'
+'<linearGradient id="lv-ear" x2="0" y2="1"><stop offset="0" stop-color="#17100b"/><stop offset=".2" stop-color="#17100b"/><stop offset=".38" stop-color="#9c6a3c"/><stop offset="1" stop-color="#b17b47"/></linearGradient>'
+'<linearGradient id="lv-in" x2="0" y2="1"><stop offset="0" stop-color="#4d3022"/><stop offset=".35" stop-color="#cf9b7d"/><stop offset="1" stop-color="#94593f"/></linearGradient>'
+'<radialGradient id="lv-cream" cx=".45" cy=".25" r=".85"><stop offset="0" stop-color="#fffaf0"/><stop offset=".7" stop-color="#eedcbf"/><stop offset="1" stop-color="#cfae83"/></radialGradient>'
+'<radialGradient id="lv-iris" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#e09a3e"/><stop offset="1" stop-color="#8a4714"/></radialGradient>'
+'<linearGradient id="lv-straw"><stop offset="0" stop-color="#f5daa3"/><stop offset=".45" stop-color="#dfb163"/><stop offset="1" stop-color="#a06d28"/></linearGradient>'
+'<linearGradient id="lv-shade"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>'
+'<linearGradient id="lv-under" x2="0" y2="1"><stop offset="0" stop-color="#1a0d05" stop-opacity=".5"/><stop offset="1" stop-color="#1a0d05" stop-opacity="0"/></linearGradient>'
+'<pattern id="lv-dan" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#173f66"/><path d="M3 0v20M6 0v20" stroke="#f4efe2" stroke-width="1.3"/><rect x="12" width="4.500" height="20" fill="#f4efe2"/><path d="M14.200 0v20" stroke="#173f66" stroke-width="1.300"/></pattern></defs></svg>';
var seed=7,rnd=function(){seed=(seed*16807)%2147483647;return seed/2147483647};
function hairs(n,cx,cy,rx,ry,skip){var d='';for(var i=0;i<n;i++){var a=rnd()*6.283,r=Math.sqrt(rnd()),x=cx+Math.cos(a)*rx*r,y=cy+Math.sin(a)*ry*r;if(skip&&skip(x,y))continue;var ox=(x-100)*.09,oy=(y-108)*.07+1.500,l=1+rnd();d+='M'+x.toFixed(1)+' '+y.toFixed(1)+'l'+(ox*l).toFixed(1)+' '+(oy*l).toFixed(1)}return d}
var face=function(x,y){return Math.hypot((x-100)/29,(y-119)/21)<1||Math.hypot(x-80,y-96)<15||Math.hypot(x-120,y-96)<15};
var H1=hairs(150,100,99,42,38,face),H2=hairs(110,100,99,42,38,face);
var REST={lx:58,ly:176,lhx:63,lhy:197,rx:142,ry:176,rhx:137,rhy:197,el:-27,er:27,hd:0,hx:0,px:0,py:0,wide:1,happy:0,bl:0,br:0,bt:0,mw:11,mc:4,mo:0,lean:0};
var POSE={rest:{},hello:{mo:.55,mw:13,mc:5,hd:3,bl:-2,br:-2},
ask:{rx:152,ry:168,rhx:170,rhy:152,hd:5,mo:.2,mw:11,mc:4,px:2,lean:2,bl:-1,br:-1},
think:{rx:154,ry:178,rhx:115,rhy:140,lx:62,ly:190,lhx:112,lhy:182,hd:-6,px:3.500,py:-4,er:44,el:-22,bl:2,br:-5,bt:4,mw:7,mc:-1.500,lean:-2},
warn:{lx:46,ly:170,lhx:42,lhy:140,rx:154,ry:170,rhx:158,rhy:140,el:-13,er:13,wide:1.160,bl:-5,br:-5,mw:6,mc:0,mo:.62,hd:0},
kind:{rx:150,ry:174,rhx:160,rhy:166,lx:62,ly:176,lhx:86,lhy:170,hd:-7,mo:.1,mw:11,mc:4,bl:-3,br:-1,bt:-3,el:-34,er:32},
bravo:{lx:46,ly:158,lhx:38,lhy:112,rx:154,ry:158,rhx:162,rhy:112,happy:1,mw:15,mc:6,mo:.9,el:-34,er:34,bl:-3,br:-3}};
var SOFT={el:1,er:1},KEYS=Object.keys(REST),all=[],raf=0,last=0,mouse=null;
function arm(sx,sy,cx,cy,hx,hy){var t=.5,ax=sx+(cx-sx)*t,ay=sy+(cy-sy)*t,bx=cx+(hx-cx)*t,by=cy+(hy-cy)*t,mx=ax+(bx-ax)*t,my=ay+(by-ay)*t;return['M'+mx+' '+my+'Q'+bx+' '+by+' '+hx+' '+hy,'M'+sx+' '+sy+'Q'+ax+' '+ay+' '+mx+' '+my,Math.atan2(hy-cy,hx-cx)*57.300+90]}
function limb(n){return '<g><path data-p="'+n+'a" stroke="#5a371d" stroke-width="15" stroke-linecap="round" fill="none"/><path data-p="'+n+'b" stroke="#b17b47" stroke-width="12.500" stroke-linecap="round" fill="none"/><g data-p="'+n+'h"><path d="M-8 4C-10 -6 -6 -11 0 -11C6 -11 10 -6 8 4C6 9 -6 9 -8 4z" fill="url(#lv-cream)" stroke="#8a5c33" stroke-width="1"/><path d="M-3 -10v6M3 -10v6" stroke="#8a5c33" stroke-width="1.300" stroke-linecap="round"/></g><path data-p="'+n+'c" stroke="#0a2740" stroke-width="25" fill="none"/><path data-p="'+n+'d" stroke="url(#lv-dan)" stroke-width="23" fill="none"/></g>'}
function ear(n,x){return '<g data-p="'+n+'"><path d="M-9 4C-17 -20 -17 -62 -8 -76C-4 -82 4 -82 8 -76C17 -62 17 -20 9 4z" fill="url(#lv-ear)" stroke="#c0925f" stroke-width="1.500"/><path d="M-4 -2C-9 -24 -10 -54 -4 -66C-2 -70 2 -70 4 -66C10 -54 9 -24 4 -2z" fill="url(#lv-in)"/><path d="M-7 -8l5 -9M-8 -20l5 -9M7 -8l-5 -9M8 -20l-5 -9" stroke="#e5c79c" stroke-width="1.400" stroke-linecap="round" opacity=".8"/></g>'}
function eye(n){return '<g data-p="'+n+'"><ellipse rx="14" ry="15" fill="#e8cda3" opacity=".8"/><ellipse rx="11" ry="12.500" fill="#fffaf0"/><g data-p="'+n+'p"><ellipse rx="8.600" ry="10" fill="url(#lv-iris)"/><ellipse rx="5.600" ry="7.500" fill="#120904"/><circle cx="2.800" cy="-4" r="2.900" fill="#fff"/><circle cx="-2.600" cy="4" r="1.300" fill="#fff" opacity=".75"/></g><path d="M-11.500 -4C-8 -13 8 -13 11.500 -4" fill="none" stroke="#1d110a" stroke-width="2.600" stroke-linecap="round"/></g>'}
var ART='<ellipse data-p="sh" cx="100" cy="236" rx="46" ry="6" fill="#000" opacity=".2"/><g data-p="all"><path d="M86 198v28M114 198v28" stroke="#8f5f36" stroke-width="15" stroke-linecap="round"/><g data-p="fl"><path d="M64 235C62 223 72 219 84 219C95 219 98 226 97 235z" fill="url(#lv-fur)"/><path d="M71 234v-5M78 234v-6" stroke="#5a371d" stroke-width="1.500" stroke-linecap="round"/></g><g data-p="fr"><path d="M136 235C138 223 128 219 116 219C105 219 102 226 103 235z" fill="url(#lv-fur)"/><path d="M129 234v-5M122 234v-6" stroke="#5a371d" stroke-width="1.500" stroke-linecap="round"/></g>'
+'<g data-p="up"><path d="M80 138Q100 146 120 138Q134 146 139 205Q100 217 61 205Q66 146 80 138z" fill="url(#lv-dan)"/><path d="M61 205Q100 217 139 205L139.500 210.500Q100 223 60.500 210.500z" fill="#e6a62f"/><path d="M80 138Q100 146 120 138Q134 146 139 205L139.500 210.500Q100 223 60.500 210.500L61 205Q66 146 80 138z" fill="url(#lv-shade)"/><path d="M78 176q-3 18 -6 32M96 186q0 14 -1 28M121 178q4 16 6 30" stroke="#06192b" stroke-width="2" opacity=".35" fill="none" stroke-linecap="round"/><path d="M84 139L100 166L116 139z" fill="url(#lv-cream)"/><path d="M83 139L100 167L117 139" fill="none" stroke="#e6a62f" stroke-width="4.500" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="100" cy="143" rx="25" ry="7" fill="#1a0d05" opacity=".28"/>'
+'<g data-w="learn"><path d="M80 138L93 143L95 178L95 214Q77 213 60 209.500Q65 146 80 138zM120 138L107 143L105 178L105 214Q123 213 140 209.500Q135 146 120 138z" fill="#1f5a4c"/><path d="M80 138L93 143L95 178L95 214Q77 213 60 209.500Q65 146 80 138zM120 138L107 143L105 178L105 214Q123 213 140 209.500Q135 146 120 138z" fill="url(#lv-shade)"/><path d="M82 138L95 178L83 164L87 159L76 154Q77 143 82 138zM118 138L105 178L117 164L113 159L124 154Q123 143 118 138z" fill="#143d33"/><path d="M116 172h12v3h-12z" fill="#143d33"/><path d="M118 172l2 -6l3 4l3 -3l1 5z" fill="#e6a62f"/><circle cx="91" cy="188" r="2" fill="#e6a62f"/><circle cx="91" cy="200" r="2" fill="#e6a62f"/></g>'
+'<g data-w="help"><path d="M80 138L92 142L95 214Q77 213 60 209.500Q63 172 71 150zM120 138L108 142L105 214Q123 213 140 209.500Q137 172 129 150z" fill="#0077b6"/><path d="M80 138L92 142L95 214Q77 213 60 209.500Q63 172 71 150zM120 138L108 142L105 214Q123 213 140 209.500Q137 172 129 150z" fill="url(#lv-shade)"/><path d="M92 143L95 213M108 143L105 213" stroke="#e6a62f" stroke-width="2.200"/><circle cx="121" cy="170" r="8.500" fill="#fff"/><path d="M118.200 168a2.900 2.900 0 1 1 3.700 2.800q-.9 .4 -.9 1.700M121 175v.1" stroke="#005f91" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M66 190h20v14h-21z" fill="none" stroke="#005280" stroke-width="1.600"/></g>'
+'<g data-p="hd">'+ear('el')+ear('er')+'<path d="M56 108l-6 5l7 0l-4 7l8 -2l-2 7l10 -5zM144 108l6 5l-7 0l4 7l-8 -2l2 7l-10 -5z" fill="#94643a"/><path d="M100 56C132 56 149 76 147 98C146 112 138 122 128 130C120 138 110 141 100 141C90 141 80 138 72 130C62 122 54 112 53 98C51 76 68 56 100 56z" fill="url(#lv-fur)"/><path d="'+H1+'" stroke="#4e2f17" stroke-width="1.100" stroke-linecap="round" opacity=".5"/><path d="'+H2+'" stroke="#f0cf9c" stroke-width="1" stroke-linecap="round" opacity=".6"/><path d="M58 76Q100 64 142 76L144 92Q100 78 56 92z" fill="url(#lv-under)"/>'
+'<path d="M100 103C114 103 127 110 126 121C125 133 112 139 100 139C88 139 75 133 74 121C73 110 86 103 100 103z" fill="url(#lv-cream)"/><path d="M84 117h.1M80 121h.1M86 123h.1M116 117h.1M120 121h.1M114 123h.1" stroke="#7a5433" stroke-width="2" stroke-linecap="round"/><path d="M82 118Q64 113 48 115M82 121Q64 121 50 127M118 118Q136 113 152 115M118 121Q136 121 150 127" stroke="#fff4df" stroke-width="1.100" fill="none" stroke-linecap="round" opacity=".85"/>'
+eye('e1')+eye('e2')+'<g data-p="hp" fill="none" stroke="#1d110a" stroke-width="4.600" stroke-linecap="round"><path d="M70 99q10 -13 20 0M110 99q10 -13 20 0"/></g><path data-p="b1" d="M-10 1Q-1 -5 9 -1" fill="none" stroke="#3f2411" stroke-width="4" stroke-linecap="round"/><path data-p="b2" d="M-9 -1Q1 -5 10 1" fill="none" stroke="#3f2411" stroke-width="4" stroke-linecap="round"/>'
+'<path data-p="mo" stroke="#3a1c10" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round"/><path data-p="tt" d="M95 0h4.500v5.500q-2.300 1.200 -4.500 0zM100.500 0h4.500v5.500q-2.200 1.200 -4.500 0z" fill="#fff"/><path d="M100 113v6" stroke="#3a1c10" stroke-width="2"/><g data-p="no"><path d="M92.500 107q7.500 -4.500 15 0q-2 7.500 -7.500 8.500q-5.500 -1 -7.500 -8.500z" fill="#38190f"/><path d="M96 107.500q3 -1.800 6 -.6" stroke="#b98a72" stroke-width="1.600" fill="none" stroke-linecap="round"/></g>'
+'<g data-w="learn"><path d="M63 94L52 90M137 94L148 90M97 94q3 -3.500 6 0" stroke="#17171c" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#fff" fill-opacity=".1" stroke="#17171c" stroke-width="3.400"><circle cx="80" cy="97" r="17"/><circle cx="120" cy="97" r="17"/></g><path d="M69 91q2.500 -6 8 -7.500M109 91q2.500 -6 8 -7.500" stroke="#fff" stroke-width="2.200" opacity=".85" fill="none" stroke-linecap="round"/></g>'
+'<g data-w="help"><path d="M54 98C50 62 150 62 146 98" stroke="#17171c" stroke-width="4.500" fill="none"/><path d="M53 108Q56 134 78 134" stroke="#17171c" stroke-width="2.800" fill="none"/><ellipse cx="81" cy="133.500" rx="5.500" ry="3.600" fill="#17171c"/><rect x="45" y="89" width="13" height="23" rx="6" fill="#0077b6" stroke="#17171c" stroke-width="2"/><rect x="142" y="89" width="13" height="23" rx="6" fill="#0077b6" stroke="#17171c" stroke-width="2"/></g>'
+'<g data-p="hat"><path d="M52 67Q100 48 148 67Q100 84 52 67z" fill="#a8752f"/><path d="M100 2Q120 38 134 63Q100 76 66 63Q80 38 100 2z" fill="url(#lv-straw)"/><path d="M90 20Q100 25 110 20M83 33Q100 41 117 33M76 45Q100 55 124 45M95 14L78 56M100 14V60M105 14L122 56" stroke="#96662a" stroke-width="1.200" fill="none" opacity=".65"/><path d="M100 -4Q108 8 113 19Q100 25 87 19Q92 8 100 -4z" fill="#74301f"/><path d="M71 54Q100 66 129 54L134 63Q100 76 66 63z" fill="#74301f"/><path d="M75 61Q100 71 125 61" stroke="#f3d59a" stroke-width="1.800" stroke-dasharray="3.500 3.500" fill="none"/><path d="M52 67Q100 84 148 67" stroke="#74301f" stroke-width="3.500" stroke-linecap="round" fill="none"/></g></g>'
+limb('L')+limb('R')+'</g></g>';
function Lievre(mood){
 if(!document.getElementById('lv-fur'))document.body.insertAdjacentHTML('afterbegin',DEFS);
 var el=document.createElementNS(NS,'svg');el.setAttribute('viewBox','0 -8 200 252');el.setAttribute('class','lievre');el.setAttribute('role','img');el.setAttribute('aria-label','Le lièvre de WiseMoney');el.innerHTML=ART;
 var p={};el.querySelectorAll('[data-p]').forEach(function(n){p[n.dataset.p]=n});
 var h={el:el,p:p,x:Object.assign({},REST),v:{},y:0,vy:0,sq:0,sv:0,t:rnd()*9,mt:0,next:1+rnd()*2,blink:1+rnd()*3,look:2,gx:0,gy:0,talk:0,seen:true,hops:0,tm:0};
 KEYS.forEach(function(k){h.v[k]=0});
 h.set=function(m){clearTimeout(h.tm);h.mood=m;h.mt=0;h.next=3+rnd()*2;h.to=Object.assign({},REST,POSE[m]);
  if(calm.matches){Object.assign(h.x,h.to,m==='hello'?{rx:152,ry:164,rhx:164,rhy:120}:{});draw(h);return h}
  if(m==='bravo'){h.hops=3;hop(h,215)}else if(m==='warn'){hop(h,130);h.v.hd-=60;h.v.el+=300;h.v.er-=300}else h.v.hd+=(rnd()-.5)*50;
  return h};
 h.wear=function(w){h.wears=w||'';el.querySelectorAll('[data-w]').forEach(function(n){n.style.display=n.dataset.w===h.wears?'':'none'});['L','R'].forEach(function(s){p[s+'d'].setAttribute('stroke',w==='learn'?'#1f5a4c':'url(#lv-dan)');p[s+'c'].setAttribute('stroke',w==='learn'?'#0f2f27':'#0a2740')});return h};h.wear('');
 h.tell=function(){h.set('kind');h.talk=2.200;return h};
 h.ask=function(){h.set('ask');h.talk=1.500;if(calm.matches)return h.set('think');h.tm=setTimeout(function(){h.set('think')},1900);return h};
 h.wrong=function(){h.set('warn');if(!calm.matches)h.tm=setTimeout(function(){h.set('kind');h.talk=1.400},1100);return h};
 h.poke=function(){if(calm.matches)return;var back=h.mood;h.hops=1;hop(h,190);h.v.el-=420;h.v.er+=420;h.to=Object.assign({},h.to,{happy:1,mo:.8,mw:14,mc:6});setTimeout(function(){if(h.mood===back)h.to=Object.assign({},REST,POSE[back])},850)};
 el.addEventListener('pointerdown',h.poke);
 if(window.IntersectionObserver)new IntersectionObserver(function(e){h.seen=e[e.length-1].isIntersecting;wake()}).observe(el);
 all.push(h);h.set(mood||'rest');draw(h);wake();return h}
function hop(h,s){if(h.y<=0){h.vy=s;h.sv-=1.200}}
function step(h,dt){
 h.t+=dt;h.mt+=dt;h.blink-=dt;h.look-=dt;h.talk=Math.max(0,h.talk-dt);
 if(h.blink<-.14)h.blink=rnd()<.2?.12:2+rnd()*3;
 if(h.look<0){h.look=1.200+rnd()*2.500;h.gx=rnd()<.5?0:(rnd()-.5)*7;h.gy=rnd()<.6?0:(rnd()-.5)*4;if(rnd()<.45)h.v[rnd()<.5?'el':'er']+=(rnd()<.5?-1:1)*260}
 if(h.mt>h.next){h.next=h.mt+4+rnd()*3;if(h.mood==='bravo'){h.hops=1;hop(h,185)}}
 var g=Object.assign({},h.to),s=Math.sin;
 if(h.mood==='hello'&&(h.mt%6.500)<2.700){g.rx=152;g.ry=164;g.rhx=162+s(h.mt*13)*9;g.rhy=120+Math.abs(s(h.mt*13))*3;g.hd=6}
 if(h.mood==='think'){g.rhy+=s(h.t*5)*1.200;g.hd+=s(h.t*.9)*2}
 if(h.mood==='bravo'){g.lhx+=s(h.t*9)*4;g.rhx-=s(h.t*9)*4;g.hd=s(h.t*4.500)*4}
 if(h.mood==='ask'||h.mood==='kind')g.rhy+=s(h.t*6)*(h.talk?5:1);
 g.hd+=s(h.t*.8)*1.200;g.lean+=s(h.t*.6)*1;g.lhy+=s(h.t*2)*1;
 if(h.talk>0)g.mo=.15+Math.abs(s(h.t*11)*s(h.t*4.300))*.7;
 var gx=h.gx,gy=h.gy;if(mouse&&mouse.t>performance.now()-2500){if(!h.box||h.t-h.bt0>.3){h.box=h.el.getBoundingClientRect();h.bt0=h.t}var b=h.box,dx=mouse.x-b.left-b.width/2,dy=mouse.y-b.top-b.height*.4,d=Math.hypot(dx,dy)||1,f=Math.min(1,d/90);gx=dx/d*4.500*f;gy=dy/d*4*f;g.hd+=dx/d*4*f;g.px=0;g.py=0}
 g.px=Math.max(-4.500,Math.min(4.500,g.px+gx));g.py=Math.max(-4,Math.min(4,g.py+gy));
 var fly=h.vy*.05;g.el+=fly;g.er-=fly;
 KEYS.forEach(function(k){var a=SOFT[k]?130:k==='px'||k==='py'?420:k==='happy'||k==='mo'?380:190,c=SOFT[k]?9:k==='px'||k==='py'||k==='mo'||k==='happy'?34:17;h.v[k]+=((g[k]-h.x[k])*a-h.v[k]*c)*dt;h.x[k]+=h.v[k]*dt});
 h.vy-=1150*dt;h.y+=h.vy*dt;if(h.y<=0){if(h.vy<-60){h.sv-=Math.min(2.600,-h.vy*.011);if(--h.hops>0)setTimeout(function(){hop(h,170)},90)}h.y=0;if(h.vy<0)h.vy=0}
 h.sv+=(-h.sq*260-h.sv*15)*dt;h.sq+=h.sv*dt}
function draw(h){
 var x=h.x,p=h.p,n=function(v){return v.toFixed(2)},T=function(k,v){p[k].setAttribute('transform',v)},br=calm.matches?0:Math.sin(h.t*2.200)*.009,q=Math.max(-.22,Math.min(.18,h.sq)),sy=1+q+br+Math.min(.05,Math.abs(h.vy)*.0002),sx=1/sy;
 T('all','translate(100 '+n(235-h.y)+') scale('+n(sx)+' '+n(sy)+') translate(-100 -235)');
 var k=Math.max(.6,1-h.y/90);p.sh.setAttribute('rx',n(46*k));p.sh.setAttribute('opacity',n(.2*k));
 T('up','rotate('+n(x.lean)+' 100 210)');T('hd','rotate('+n(x.hd)+' 100 138)');
 T('hat','translate(0 '+n(Math.max(-1,Math.min(7,-h.vy*.022))*-1)+')');
 T('fr',h.mood==='think'&&!calm.matches?'rotate('+n(-Math.max(0,Math.sin(h.t*7))*9)+' 103 235)':'');
 T('el','translate(72 76) rotate('+n(x.el)+')');T('er','translate(128 76) rotate('+n(x.er)+')');
 var lid=!calm.matches&&h.blink<0?.06:1,o=Math.max(.02,lid*(1-Math.max(0,Math.min(1,x.happy))))*x.wide;
 T('e1','translate(80 97) scale('+n(x.wide)+' '+n(o)+')');T('e2','translate(120 97) scale('+n(x.wide)+' '+n(o)+')');var P='translate('+n(x.px)+' '+n(x.py)+')';T('e1p',P);T('e2p',P);
 var hid=x.happy>.5;p.hp.setAttribute('opacity',hid?1:0);p.e1.setAttribute('opacity',hid?0:1);p.e2.setAttribute('opacity',hid?0:1);
 T('b1','translate(79 '+n(82+x.bl)+') rotate('+n(-x.bt)+')');T('b2','translate(121 '+n(82+x.br)+') rotate('+n(-x.bt)+')');
 T('no','translate(0 '+n(calm.matches?0:Math.max(0,Math.sin(h.t*9)*Math.sin(h.t*.9))*-1.200)+')');
 var w=x.mw,c=x.mc,m=Math.max(0,x.mo),y0=121-c*.3,u=y0+c*1.100,l=u+m*23+.1,open=m>.12;
 p.mo.setAttribute('d','M'+n(100-w)+' '+n(y0)+'Q100 '+n(u+(open?0:c*.7))+' '+n(100+w)+' '+n(y0)+(open?'Q100 '+n(l+c)+' '+n(100-w)+' '+n(y0)+'z':''));p.mo.setAttribute('fill',open?'#6a231e':'none');
 T('tt','translate(0 '+n(y0+c*.5)+') scale(1 '+n(Math.min(1,m*1.500))+')');p.tt.setAttribute('opacity',m>.3&&w>8?1:0);
 [['L',77,149,x.lx,x.ly,x.lhx,x.lhy],['R',123,149,x.rx,x.ry,x.rhx,x.rhy]].forEach(function(a){var r=arm(a[1],a[2],a[3],a[4],a[5],a[6]);p[a[0]+'a'].setAttribute('d',r[0]);p[a[0]+'b'].setAttribute('d',r[0]);p[a[0]+'c'].setAttribute('d',r[1]);p[a[0]+'d'].setAttribute('d',r[1]);T(a[0]+'h','translate('+n(a[5])+' '+n(a[6])+') rotate('+n(r[2])+')')})}
function tick(now){raf=0;var dt=Math.min(.05,(now-last)/1000);last=now;var on=false;all=all.filter(function(h){return h.keep||h.el.isConnected});all.forEach(function(h){if(!h.seen)return;on=true;for(var i=0;i<4;i++)step(h,dt/4);draw(h)});if(on&&!document.hidden)raf=requestAnimationFrame(tick)}
function wake(){if(!raf&&!calm.matches){last=performance.now();raf=requestAnimationFrame(tick)}}
document.addEventListener('visibilitychange',wake);
['pointermove','pointerdown'].forEach(function(t){addEventListener(t,function(e){mouse={x:e.clientX,y:e.clientY,t:performance.now()}},{passive:true})});
window.Lievre=Lievre;
})();
