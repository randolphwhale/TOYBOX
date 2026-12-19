// The pair of bonus cabinet games share the existing virtual controls and 160x144 canvas.
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const kite = {
  id:'kite_mail', title:'KITE MAIL', color:'#ff906e', blurb:'HOLD JUMP TO RISE. THREAD THE GATES',
  init() { return { y:70, v:0, gates:[], pace:42, t:1, next:70, combo:0, trail:[] }; },
  update(s,dt,p,a) {
    s.t += dt;
    if (!s.gates.length || s.gates.at(-1).x < 90) {
      s.next = clamp(s.next + (a.rnd() - 0.5)*78,35,112);
      s.gates.push({x:166, y:s.next, r:Math.max(17,24-(s.pace-42)*0.18)});
    }
    const g = s.gates.find(b => !b.done) || s.gates.at(-1);
    const up = p.demo ? s.y + s.v*0.19 > g.y : p.aHeld;
    s.v = clamp(s.v + (up ? -275 : 224)*dt,-90,90); s.y += s.v*dt;
    if (s.y < 12 || s.y > 139) { a.lose(); return; }
    if (s.t > 0.05) { s.t = 0; s.trail.unshift(s.y); s.trail.length = Math.min(7,s.trail.length); }
    for (const b of s.gates) {
      b.x -= s.pace*dt;
      const d = Math.abs(b.y-s.y);
      if (Math.abs(b.x-32)<6 && d>b.r-3) { a.lose(); return; }
      if (b.x<26 && !b.done) {
        b.done=true; s.combo = d<6 ? Math.min(5,s.combo+1) : 0;
        a.score(10 + 5*s.combo); a.note(5 + s.combo*2,'bell');
        s.pace = Math.min(84,s.pace+1.6);
      }
    }
    s.gates = s.gates.filter(b => b.x > -8);
  },
  draw(s,g,{rect,circ,text}) {
    rect(g,0,0,160,144,'#3e4188'); circ(g,111,39,21,'#ffc281');
    for(let i=0;i<8;i++) circ(g,i*24,143,14+i%3*3,'#8991d9');
    for(const b of s.gates) {
      const x=b.x, top=b.y-b.r, bottom=b.y+b.r;
      rect(g,x-2,8,5,top-8,'#99edf3'); rect(g,x-2,bottom,5,144-bottom,'#99edf3');
      for(const y of [top,bottom]) rect(g,x-4,y-2,9,4,'#fff4de');
      if(!b.done) { circ(g,x,b.y,4,'#ffcf32'); circ(g,x,b.y,2,'#ff8847'); }
    }
    s.trail.forEach((y,i)=>rect(g,26-i*4,y,3,2,i%2?'#ffd693':'#fff'));
    for(let i=-4;i<=4;i++) rect(g,27+Math.abs(i),s.y+i,11-2*Math.abs(i),1,i<0?'#fff':'#ff7844');
    if(s.combo) text(g,'X'+s.combo,145,2,'#fff');
  },
};
const colors=['#ff7087','#45dfdf','#ffca59'];
export const courier = {
  id:'parcel_pop', title:'PARCEL POP', color:'#60dfbc', blurb:'MOVE TO MATCH. JUMP TO SWAP',
  init() { return {lane:1, bins:[0,1,2], boxes:[], speed:34, combo:0, hearts:3}; },
  update(s,dt,p,a) {
    if (!s.boxes.length || s.boxes.at(-1).y>65) s.boxes.push({lane:Math.floor(a.rnd()*3),color:Math.floor(a.rnd()*3),y:13});
    const next=s.boxes[0];
    if (p.demo) { s.lane=s.bins.indexOf(next.color); if(next.y>85) s.lane=next.lane; }
    else s.lane=clamp(s.lane + (p.right?1:0) - (p.left?1:0),0,2);
    // Swap the selected bin with the one to its right (wrapping around).
    const swap = p.demo ? next.y>50 && next.y<84 && next.lane!==s.lane : p.a || p.b;
    if(swap) {
      const i=s.lane, j=(i+1)%3;
      [s.bins[i],s.bins[j]]=[s.bins[j],s.bins[i]]; a.sfx('blip');
    }
    for(const b of s.boxes) b.y+=s.speed*dt;
    if(next.y>=117) {
      s.boxes.shift();
      if(next.color===s.bins[next.lane]) {
        s.combo++; a.score(10 + 5*Math.floor(Math.min(12,s.combo)/3)); a.note(5+s.combo%7);
        s.speed=Math.min(76,s.speed+1);
      } else { s.combo=0; s.hearts--; a.sfx('hurt'); if(!s.hearts) a.lose(); }
    }
  },
  draw(s,g,a) {
    const {rect,text}=a;
    rect(g,0,0,160,144,'#151831');
    function parcel(i,y,c,w) {
      const x=32+48*i; rect(g,x-w/2,y,w,14,colors[c]); rect(g,x-w/2,y,w,2,'#fff');
      for(let k=0;k<=c;k++) rect(g,x+4*k-2*c-1,y+5,2,6,'#202140');
    }
    for(let i=0;i<3;i++) {
      const x=32+48*i;
      rect(g,x-18,11,36,107,'#28365c');
      for(let j=0;j<9;j++)rect(g,x-17,11+((a.t*30+j*12)%107),34,1,'#45547a');
      if(s.lane===i) { rect(g,x-20,116,40,20,'#fff'); text(g,'SWAP >',x,138,'#fff',1,'center'); }
      parcel(i,119,s.bins[i],34);
    }
    for(const b of s.boxes) parcel(b.lane,b.y-8,b.color,18);
    text(g,'HP '+s.hearts,140,2,'#fff');
  },
};

