/* The building kit: PS1-sized textures (a 64 x 96 tile is four bays by four
   floors), tinted per vertex so one texture gives a whole street of colours,
   and a builder that lays boxes, rounded corners, roofs, ledges, awnings and
   signs out in a building's own frame (u along the street, v back from it, y up).
   Every building type is made from these. All merged per material, so the whole
   city draws in a couple of dozen calls. */
import * as THREE from "three";

/* ---------- textures ---------- */
export function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
export function ptex(c, rep = true) {   // a PS1 texture: nearest-neighbour, no smoothing
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function speckle(g, w, h, n, a, R) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < .5 ? "0,0,0" : "255,255,255"},${a * R()})`; g.fillRect((R() * w) | 0, (R() * h) | 0, 1, 1); } }

// a facade tile: 4 bays x 4 floors on 64 x 96 px; walls light so vertex colour tints them
function facadeTile(R, kind) {
  const W = 64, H = 96, lit = [], wins = [];
  const col = canvas(W, H, (g) => {
    g.fillStyle = kind === "office" ? "#7d8a9e" : kind === "brick" ? "#b8b0a8" : "#e8e4dc"; g.fillRect(0, 0, W, H);
    if (kind === "brick") for (let y = 0; y < H; y += 3) { g.fillStyle = "rgba(90,40,30,.18)"; g.fillRect(0, y, W, 1); for (let x = (y / 3 % 2) * 3; x < W; x += 6) g.fillRect(x, y, 1, 3); }
    speckle(g, W, H, 260, 0.12, R);
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const x = b * 16, y = f * 24;
      if (kind === "office") {   // a curtain wall: glass bays with mullions and a spandrel band
        g.fillStyle = ["#2f4766", "#36507a", "#2a3f5c"][(R() * 3) | 0]; g.fillRect(x + 1, y + 2, 14, 19);
        g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x + 1, y + 2, 14, 2); g.fillStyle = "#4a5568"; g.fillRect(x, y + 21, 16, 3);
        if (R() < 0.35) lit.push([x + 1, y + 2, 14, 19]); wins.push([x + 1, y + 4, 14, 17]);
      } else if (kind === "deco") {   // deco: tall windows with an eyebrow shadow over each
        g.fillStyle = "#26303c"; g.fillRect(x + 4, y + 7, 8, 13);
        g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x + 1, y + 4, 14, 2);
        g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x + 4, y + 7, 8, 1);
        if (R() < 0.3) lit.push([x + 4, y + 7, 8, 13]); wins.push([x + 4, y + 8, 8, 12]);
      } else {   // stucco / brick: windows with sills and frames
        g.fillStyle = "#f2efe8"; g.fillRect(x + 3, y + 6, 10, 14);
        g.fillStyle = "#2a323e"; g.fillRect(x + 4, y + 7, 8, 12);
        g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x + 4, y + 7, 8, 1); g.fillStyle = "#8a8378"; g.fillRect(x + 3, y + 20, 10, 2);
        const blind = R() < 0.12; if (blind) { g.fillStyle = ["#8a3b2a", "#2f5d4a", "#c9a14a"][(R() * 3) | 0]; g.fillRect(x + 4, y + 7, 8, 3); }   // a blind half down
        wins.push([x + 4, y + (blind ? 10 : 8), 8, blind ? 9 : 11]);
        if (R() < 0.25) lit.push([x + 4, y + 7, 8, 12]);
      }
    }
  });
  const glow = canvas(W, H, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); for (const [x, y, w, h] of lit) { g.fillStyle = R() < 0.75 ? `hsl(${30 + R() * 15},85%,${48 + R() * 14}%)` : `hsl(200,55%,${60 + R() * 10}%)`; g.fillRect(x, y, w, h); g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(x, y + ((h * (0.3 + R() * 0.5)) | 0), w, 1); } });
  return { map: ptex(col), emissiveMap: ptex(glow), win: winMask(W, H, wins), cells: [4, 4], room: [4, 3.5, 4.5] };
}
// where a tile's windows are (white): behind them, interiorRooms() draws a room
function winMask(W, H, rects) { return ptex(canvas(W, H, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; for (const [x, y, w, h] of rects) g.fillRect(x, y, w, h); })); }
/* the rooms behind the windows, PS1 cheap: no geometry, just the shader. A ray from the eye
   through each window pane is walked into a box the size of one room (back wall, side walls,
   floor, ceiling), and that room gets its own wall colour, floor, a piece of furniture against
   the back, a picture, and its light on or off (the same windows that glow at night) */
const ROOM_GLSL = `
  float ih(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
  vec3 interiorRoom(vec2 uv, vec3 wp, vec3 wn, float litIn){
    vec2 cf=uv*uCells; vec2 cell=floor(cf); vec2 f=fract(cf);
    vec3 N=normalize(wn), U=vec3(0.,1.,0.), T=normalize(cross(U,N));
    vec3 V=normalize(wp-cameraPosition);
    vec3 r=vec3(dot(V,T)/uRoom.x, dot(V,U)/uRoom.y, max(dot(V,-N),1e-3)/uRoom.z);
    vec3 p=vec3(f,0.);
    float tx=(step(0.,r.x)-p.x)/(abs(r.x)<1e-4?1e-4:r.x), ty=(step(0.,r.y)-p.y)/(abs(r.y)<1e-4?1e-4:r.y), tz=1./r.z;
    float t=min(min(tx,ty),tz); vec3 h=p+r*t; h=floor(h*16.)/16.;   // chunky, like everything else
    float id=ih(cell+floor(wp.xz*0.23)*0.71+N.xz*3.7);
    vec3 wallC=mix(vec3(.36,.29,.22),vec3(.62,.56,.46),ih(vec2(id,1.)));
    wallC*=mix(vec3(1.),vec3(.62,.78,.92),step(.62,ih(vec2(id,2.))));
    vec3 col;
    if(t==tz&&uCells.y<1.5){   // a shop window: shelves of stock along the back
      col=vec3(.45,.43,.4);
      float row=fract(h.y*4.);
      vec3 stock=vec3(ih(vec2(floor(h.x*9.),floor(h.y*4.)+id)),ih(vec2(floor(h.x*9.)+3.,floor(h.y*4.))),ih(vec2(floor(h.x*9.)+7.,id)));
      col=mix(col,stock*.9+.1,step(.25,row)*step(h.y,.85)*step(.08,h.y));
    } else if(t==tz){
      col=wallC;
      float fx=.25+.5*ih(vec2(id,3.)), kind=ih(vec2(id,6.));
      float base=step(abs(h.x-fx),kind<.5?.24:.12)*step(h.y,kind<.5?.3:.62);       // a sofa, or a cabinet
      col=mix(col,vec3(.16,.12,.1)+.12*ih(vec2(id,9.)),base*.9);
      float pic=step(abs(h.x-(1.-fx)),.1)*step(abs(h.y-.62),.08);
      col=mix(col,vec3(.7,.6,.4)*ih(vec2(id,5.)),pic);
    } else if(t==tx) col=wallC*.8;
    else col=h.y<.5?mix(vec3(.24,.16,.1),vec3(.2,.22,.26),step(.5,ih(vec2(id,4.)))):vec3(.6,.58,.54);
    float lit=max(litIn,step(.82,ih(vec2(id,7.))));
    vec3 L=mix(vec3(.05,.06,.1),vec3(1.05,.82,.58),lit);
    col*=L*(1.15-.6*clamp(h.z,0.,1.));
    if(lit>.5&&t!=tx&&h.y>.99) col+=vec3(.55,.45,.3)*smoothstep(.3,0.,length(h.xz-vec2(.5,.5)));   // the ceiling lamp
    return mix(col,vec3(.28,.34,.42),.14);   // a little glass
  }`;
export const ROOMS = { value: null };
export const ROOMS_ON = { value: 1e6 };   // how far away (m) windows still show the room behind them   // low quality: plain windows (the per-pixel room trace is the costliest thing on old GPUs)   // a DataTexture: per enterable building, its frame and up to four rooms (world.js)
/* through the ground-floor windows of a building you can go into: that room, cheaply. The same
   size, the same floor, walls and light, the same counter, shelves, booths, bar, beds and
   desks in the same places as interiors.js builds them, traced as boxes (kind ids match
   ROOM_KIND in world.js) */
const SHOP_GLSL = `
  uniform highp sampler2D uRooms; varying float vBld;
  vec4 rd4(int x,int r){return texelFetch(uRooms,ivec2(x,r),0);}
  float boxT(vec3 ro,vec3 rd,vec3 a,vec3 b){vec3 i=1./rd;vec3 t0=(a-ro)*i,t1=(b-ro)*i;vec3 lo=min(t0,t1),hi=max(t0,t1);float tn=max(max(lo.x,lo.y),lo.z),tf=min(min(hi.x,hi.y),hi.z);return tf>max(tn,0.)?tn:1e9;}
  // the nearest piece of furniture: returns t, writes its colour
  float furn(float k,float w,float d,vec3 ro,vec3 rd,out vec3 col){
    float best=1e9,t; col=vec3(0.);
    #define BX(a,b,c) t=boxT(ro,rd,a,b); if(t<best){best=t;col=c;}
    float dx=w*.5;
    if(k==1.||k==14.||k==13.||k==17.){
      float span=min(4.4, max(2., min(w-1., w*.55)));
      float x0=max(.4, min(dx-span*.5, w-.4-span));
      float zc0=d-2.27;
      BX(vec3(x0,0.,zc0), vec3(x0+span,1.05,d-1.55), vec3(.32,.22,.16))
      float zLim=zc0-1.55, a0=dx-1.15, a1=dx+1.15;
      if(k==13.||k==17.){
        if(k==17.) BX(vec3(x0,1.05,zc0-.04), vec3(x0+span,2.,zc0), vec3(.55,.72,.82))
        for(int i=0;i<5;i++){ float z=3.6+2.15*float(i); if(z>=zLim) break; float hw=min(1.45,w*.2); BX(vec3(max(1.15,dx-hw),0.,z), vec3(min(w-1.15,dx+hw),1.15,z+.7), vec3(.42,.55,.62)); }
      } else {
        float fz=min(zLim-.2,d-4.4);
        float right1=(k==1. && w-1.02>a1+.25 && fz>3.8)?w-2.05:w-.5;
        for(int i=0;i<6;i++){
          float z=3.2+2.4*float(i); if(z>=zLim) break;
          if(a0-.12-.5>1.25){ t=boxT(ro,rd,vec3(.5,0.,z-.44),vec3(a0-.12,1.65,z+.44)); if(t<best){best=t; vec3 h=ro+rd*t; col=fract(h.y*2.5)<.55?vec3(ih(floor(h.xz*3.)),ih(floor(h.xz*3.)+5.),ih(floor(h.zx*3.)+2.))*.85+.1:vec3(.45);} }
          if(right1-(a1+.12)>1.25){ t=boxT(ro,rd,vec3(a1+.12,0.,z-.44),vec3(right1,1.65,z+.44)); if(t<best){best=t; vec3 h=ro+rd*t; col=fract(h.y*2.5)<.55?vec3(ih(floor(h.xz*3.)+1.),ih(floor(h.xz*3.)+7.),ih(floor(h.zx*3.)+4.))*.85+.1:vec3(.45);} }
        }
        if(right1<w-1.) BX(vec3(w-1.02,0.,2.5), vec3(w,2.15,fz), vec3(.7,.86,.95))
        if(k==14.) BX(vec3(.05,.3,2.5), vec3(.2,2.3,max(3.2,zLim)), vec3(.25,.5,.72))
      }
    } else if(k==2.||k==15.){
      BX(vec3(.55,0.,d-2.45), vec3(w-.55,1.05,d-1.7), vec3(.72,.18,.16))
      BX(vec3(.3,0.,1.85), vec3(max(dx-1.3,1.5),.95,min(d-4.2,4.5)), vec3(.7,.16,.16))
      BX(vec3(min(dx+1.3,w-1.7),0.,1.85), vec3(w-.3,.95,min(d-4.2,4.5)), vec3(.7,.16,.16))
    } else if(k==3.){
      BX(vec3(.7,0.,d-2.35), vec3(w-.7,1.1,d-1.6), vec3(.28,.16,.1))
      if(dx-1.35>2.3) BX(vec3(.65,0.,3.9), vec3(min(dx-1.35,3.15),.86,5.35), vec3(.18,.4,.22))
      BX(vec3(.35,0.,1.25), vec3(1.1,1.55,1.85), vec3(.75,.28,.5))
    } else if(k==4.){
      BX(vec3(.2,0.,2.55), vec3(1.,.95,d-2.5), vec3(.9,.9,.88))
      BX(vec3(w-1.,0.,2.55), vec3(w-.2,.95,d-2.5), vec3(.9,.9,.88))
      BX(vec3(.35,0.,d-2.27), vec3(min(2.45,max(1.7,w*.38)),1.05,d-1.55), vec3(.4,.28,.18))
    } else if(k==5.){
      BX(vec3(w-1.4,0.,2.8), vec3(w-.7,1.15,max(4.2,d-1.2)), vec3(.7,.18,.16))
      BX(vec3(.3,0.,2.5), vec3(max(1.5,min(2.5,dx-.3)),.95,3.35), vec3(.32,.32,.36))
    } else if(k==6.){
      float cw=min(5.2, max(2.2,w-2.)); float x0=max(.5,(w-cw)*.5);
      BX(vec3(x0,0.,d-2.27), vec3(min(w-.5,x0+cw),1.05,d-1.55), vec3(.36,.24,.14))
      BX(vec3(.55,0.,3.7), vec3(min(3.55,max(1.8,dx-1.2)),.95,4.55), vec3(.18,.29,.43))
    } else if(k==7.){
      float z0=max(4.1,d*.4), z1=min(d-3.6, z0+min(4., max(1.8,d*.2)));
      BX(vec3(w-2.05,0.,z0), vec3(w-1.15,1.05,z1), vec3(.16,.16,.18))
      BX(vec3(.6,0.,3.85), vec3(min(3.7,max(1.9,dx-1.3)),.95,4.7), vec3(.18,.18,.2))
    } else if(k==8.){
      float kx=min(w*.46, max(1.5,w-2.3));
      BX(vec3(.28,0.,d-.64), vec3(kx,.95,d-.12), vec3(.9,.88,.82))
      float tx0=max(kx+.3,w*.5), sz=max(3.6,d-3.6), sl=min(2.5,max(1.35,w-1.5)), sx=max(.4,min((w-sl)*.35,w-sl-.4));
      BX(vec3(tx0,0.,d-.72), vec3(min(w-.35,tx0+min(1.7,w*.34)),.55,d-.28), vec3(.22,.18,.16))
      BX(vec3(sx,0.,sz), vec3(sx+sl,.95,sz+.85), vec3(.3,.36,.48))
    } else if(k==10.){
      BX(vec3(w*.5-1.5,0.,d-2.4), vec3(w*.5+1.5,.45,d-.45), vec3(.36,.24,.16))
      BX(vec3(.4,.7,1.85), vec3(1.85,.85,2.55), vec3(.4,.28,.18))
    } else if(k==11.){
      BX(vec3(1.4,0.,1.95), vec3(2.2,1.05,3.2), vec3(.22,.12,.1))
      for(int i=0;i<8;i++){ float z=4.6+1.2*float(i); if(z>d-3.6) break; BX(vec3(1.5,0.,z), vec3(max(2.7,dx-.9),1.,z+.5), vec3(.55,.16,.16)) BX(vec3(dx+.9,0.,z), vec3(w-1.5,1.,z+.5), vec3(.55,.16,.16)) }
    } else if(k==12.){
      BX(vec3(.4,0.,d-2.45), vec3(.4+min(2.2,max(1.4,w*.4)),.6,d-.35), vec3(.9,.88,.84))
      BX(vec3(w-1.1,0.,3.75), vec3(w-.3,.8,4.85), vec3(.42,.3,.2))
    }
    return best;
  }
  vec3 kindFloor(float k,vec2 p){
    if(k==2.||k==5.||k==15.) return mod(floor(p.x)+floor(p.y),2.)<1.?vec3(.92,.9,.86):vec3(.13);
    if(k==3.||k==8.||k==10.) return vec3(.54,.35,.21)*(fract(p.x*2.)<.08?.6:1.);
    if(k==6.||k==11.) return vec3(.48,.16,.19);
    if(k==12.) return vec3(.18,.27,.4);
    if(k==9.||k==16.) return vec3(.55,.54,.52);
    return vec3(.83,.81,.77)*(fract(p.x)<.05||fract(p.y)<.05?.85:1.);
  }
  vec3 kindWall(float k){
    if(k==2.||k==4.||k==5.) return vec3(.9,.93,.94);
    if(k==3.||k==14.) return vec3(.37,.24,.14);
    if(k==6.||k==8.||k==15.) return vec3(.88,.82,.7);
    if(k==9.) return vec3(.54,.55,.56);
    if(k==16.) return vec3(.55,.54,.52);
    if(k==10.||k==13.) return vec3(.6,.35,.27);
    if(k==11.) return vec3(.35,.12,.14);
    return vec3(.91,.89,.84);
  }
  vec3 kindLamp(float k){ if(k==3.) return vec3(1.,.69,.44)*.6; if(k==11.) return vec3(1.,.63,.44)*.5; if(k==9.||k==16.) return vec3(.75); if(k==12.||k==8.) return vec3(1.,.88,.72)*.8; if(k==6.) return vec3(1.,.9,.76); return vec3(1.,.97,.92); }
  // the room behind a ground-floor window of a building you can enter (or false)
  bool shopRoom(vec3 wp,out vec3 col){
    int row=int(vBld-.5); vec4 f0=rd4(0,row),f1=rd4(1,row);
    vec2 T=f0.zw,N=vec2(T.y,-T.x),rel=wp.xz-f0.xy; float u=dot(rel,T),v=dot(rel,N);
    if(abs(v-f1.x)>.3||wp.y>3.7) return false;
    for(int i=0;i<4;i++){
      if(float(i)>=f1.z) break;
      vec4 un=rd4(2+i,row);
      if(u<un.x||u>un.y) continue;
      float w=un.y-un.x,d=f1.y,k=un.z;
      vec3 V=normalize(wp-cameraPosition);
      vec3 rd=vec3(-dot(V.xz,T),V.y,max(dot(V.xz,N),.02)); rd=normalize(rd);
      vec3 ro=vec3(un.y-u,wp.y-f1.w,.02);
      float tx=rd.x>0.?(w-ro.x)/rd.x:-ro.x/min(rd.x,-1e-4), ty=rd.y>0.?(3.3-ro.y)/rd.y:-ro.y/min(rd.y,-1e-4), tz=(d-ro.z)/rd.z;
      float t=min(min(tx,ty),tz); vec3 h=ro+rd*t;
      vec3 fc; float tf=furn(k,w,d,ro,rd,fc);
      if(tf<t){ col=fc; h=ro+rd*tf; }
      else if(t==ty&&rd.y<0.) col=kindFloor(k,h.xz);
      else if(t==ty) col=vec3(.85,.84,.8);
      else { col=kindWall(k)*(t==tx?.82:1.); if(t==tz&&(k==3.)) col=mix(col,vec3(ih(floor(h.xy*6.)),.4,.2),step(1.2,h.y)*step(h.y,2.6)*.6); if(t==tz&&k==11.) col=mix(col,vec3(1.,.97,.9),step(.8,h.y)*step(h.y,3.1)); }
      col*=kindLamp(k)*(1.05-.3*clamp(h.z/max(d,1.),0.,1.));
      col=floor(col*20.)/20.;
      col=mix(col,vec3(.26,.32,.4),.12);
      return true;
    }
    return false;
  }`;
function interiorRooms(mat, t) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWin = { value: t.win }; sh.uniforms.uCells = { value: new THREE.Vector2(...t.cells) }; sh.uniforms.uRoom = { value: new THREE.Vector3(...t.room) }; sh.uniforms.uRooms = ROOMS; sh.uniforms.uRoomsOn = ROOMS_ON;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vIWP; varying vec3 vIWN; attribute float aBld; varying float vBld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvIWP=(modelMatrix*vec4(transformed,1.)).xyz; vIWN=normalize(mat3(modelMatrix)*objectNormal); vBld=aBld;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uWin; uniform vec2 uCells; uniform vec3 uRoom; uniform float uRoomsOn; varying vec3 vIWP; varying vec3 vIWN;" + ROOM_GLSL + SHOP_GLSL)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>
        #ifdef USE_MAP
        if(distance(vIWP,cameraPosition)<uRoomsOn&&texture2D(uWin,vMapUv).r>.5){
          float litIn=0.;
          #ifdef USE_EMISSIVEMAP
          litIn=step(.15,texture2D(emissiveMap,vEmissiveMapUv).r);
          #endif
          vec3 sc; if(vBld>.5&&shopRoom(vIWP,sc)) gl_FragColor.rgb=sc; else gl_FragColor.rgb=interiorRoom(vMapUv,vIWP,vIWN,litIn);
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => "rooms";
}
const SIGN_TEXT = [
  ["SEAGRAPE", "MOTOR INN"], ["HOTEL", "MARISOL"], ["THE", "SANDPIPER"], ["CASA", "LUNA"], ["HOTEL", "CORALINE"], ["THE GULF", "ARMS"],
  ["NITE OWL", "DINER"], ["KEYS", "LIQUOR"], ["LAVANDERIA", ""], ["PHARMACY", ""], ["TACOS", "EL FARO"], ["SALT & PEPPER", "DELI"],
  ["PAWN", "& LOAN"], ["CHECKS", "CASHED"], ["SURF", "SHOP"], ["SEABREEZE", "CAFE"], ["LONGSHORE", "HALL"], ["ASHBY", "TIDEWATER"],
  ["MARLOWE", "SAVINGS"], ["PALM SQUARE", "THEATRE"], ["RUELAS BAIT", "& ICE"], ["BODEGA", ""], ["HARDWARE", ""], ["BARBER", ""],
  ["PORT SALT COMMONS", "LIVE WHERE THE CITY BEGAN"], ["SODA", "COLD 75c"], ["GAS", "OPEN 24"], ["MOTEL", "VACANCY"], ["BAR", "OPEN"], ["CHURCH", "OF ST. JUDE"],
  ["PIER 9", ""], ["DONUTS", ""]
];
// signs: 32 panels in a 4 x 8 atlas, each 128 x 32, drawn as painted boards or neon
function signAtlas(R) {
  const PAL = [["#f4e9d2", "#c23b2a"], ["#1a2b3c", "#f2c14e"], ["#f2c14e", "#2a2a2a"], ["#2f6e5a", "#f4e9d2"], ["#c23b2a", "#f4e9d2"], ["#20232a", "#56d6e0"], ["#20232a", "#ff6fa8"]];
  const W = 512, H = 256, cw = 128, ch = 32, glows = [];
  const col = canvas(W, H, (g) => {
    SIGN_TEXT.forEach(([a, b], k) => {
      const x = (k % 4) * cw, y = ((k / 4) | 0) * ch, neon = k < 7 || k === 27 || k === 28 || R() < 0.25, [bg, fg] = neon ? PAL[5 + (k % 2)] : PAL[k % 5];
      g.fillStyle = bg; g.fillRect(x, y, cw, ch); g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `bold ${b ? 13 : 17}px Arial Narrow, Arial, sans-serif`; g.fillText(a, x + cw / 2, y + (b ? 11 : 16), cw - 8);
      if (b) { g.font = "bold 9px Arial, sans-serif"; g.fillText(b, x + cw / 2, y + 24, cw - 8); }
      g.strokeStyle = "rgba(0,0,0,.35)"; g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      if (neon) glows.push([k, fg, a, b]);
    });
  });
  const glow = canvas(W, H, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    for (const [k, fg, a, b] of glows) {
      const x = (k % 4) * cw, y = ((k / 4) | 0) * ch; g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `bold ${b ? 13 : 17}px Arial Narrow, Arial, sans-serif`; g.fillText(a, x + cw / 2, y + (b ? 11 : 16), cw - 8);
      if (b) { g.font = "bold 9px Arial, sans-serif"; g.fillText(b, x + cw / 2, y + 24, cw - 8); }
    }
  });
  const t = ptex(col, false), e = ptex(glow, false);
  return { map: t, emissiveMap: e, uv: (k) => { const x = (k % 4) / 4, y = 1 - (((k / 4) | 0) + 1) / 8; return [x, y, x + 0.25, y + 0.125]; }, index: (name) => SIGN_TEXT.findIndex(([a, b]) => (a + " " + b).trim() === name) };
}

export function makeKit(R) {
  const T = {};
  const tile = (key, kind) => { T[key] = facadeTile(R, kind); };
  tile("stucco", "stucco"); tile("deco", "deco"); tile("office", "office"); tile("brick", "brick");
  // storefronts: one floor, four shopfronts per 64 x 24 tile
  T.shop = { map: ptex(canvas(64, 24, (g) => {
    g.fillStyle = "#e8e4dc"; g.fillRect(0, 0, 64, 24);
    for (let b = 0; b < 4; b++) { const x = b * 16; g.fillStyle = "#3a4656"; g.fillRect(x + 1, 6, 14, 18); g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(x + 1, 6, 14, 2); g.fillStyle = "#5a4a3a"; if (b % 2) g.fillRect(x + 10, 9, 5, 15); g.fillStyle = "#cfc9be"; g.fillRect(x, 4, 16, 2); }
    speckle(g, 64, 24, 40, 0.1, R);
  })), win: winMask(64, 24, [0, 1, 2, 3].map((b) => [b * 16 + 1, 8, 14, 16])), cells: [4, 1], room: [4, 3.6, 5.5], emissiveMap: ptex(canvas(64, 24, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 64, 24); for (let b = 0; b < 4; b++) if (R() < 0.6) { g.fillStyle = `hsl(${35 + R() * 20},70%,${45 + R() * 15}%)`; g.fillRect(b * 16 + 1, 8, 14, 16); } })) };
  // motel: doors and windows along an open walkway
  T.motel = { map: ptex(canvas(64, 24, (g) => {
    g.fillStyle = "#e8e4dc"; g.fillRect(0, 0, 64, 24);
    for (let b = 0; b < 4; b++) { const x = b * 16; g.fillStyle = "#3f6e8c"; g.fillRect(x + 2, 6, 5, 18); g.fillStyle = "#2a323e"; g.fillRect(x + 9, 8, 6, 7); g.fillStyle = "#f2efe8"; g.fillRect(x + 9, 15, 6, 1); }
    speckle(g, 64, 24, 40, 0.1, R);
  })), win: winMask(64, 24, [0, 1, 2, 3].map((b) => [b * 16 + 9, 8, 6, 7])), cells: [4, 1], room: [4, 3.5, 4.5], emissiveMap: ptex(canvas(64, 24, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 64, 24); for (let b = 0; b < 4; b++) if (R() < 0.4) { g.fillStyle = "hsl(38,80%,55%)"; g.fillRect(b * 16 + 9, 8, 6, 7); } })) };
  T.metal = { map: ptex(canvas(64, 64, (g) => { g.fillStyle = "#d8d8d4"; g.fillRect(0, 0, 64, 64); for (let x = 0; x < 64; x += 4) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x, 0, 1, 64); g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(x + 2, 0, 1, 64); } speckle(g, 64, 64, 200, 0.12, R); for (let k = 0; k < 6; k++) { g.fillStyle = "rgba(120,60,30,.18)"; g.fillRect((R() * 64) | 0, (R() * 40) | 0, 3, 10 + R() * 14); } })) };
  T.door = { map: ptex(canvas(32, 32, (g) => { g.fillStyle = "#9aa0a6"; g.fillRect(0, 0, 32, 32); for (let y = 0; y < 32; y += 3) { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, y, 32, 1); } g.fillStyle = "#e0b040"; g.fillRect(0, 30, 32, 2); })) };
  T.siding = { map: ptex(canvas(64, 48, (g) => {
    g.fillStyle = "#ece8df"; g.fillRect(0, 0, 64, 48); for (let y = 0; y < 48; y += 3) { g.fillStyle = "rgba(0,0,0,.1)"; g.fillRect(0, y, 64, 1); }
    for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) { const x = b * 32 + 9, y = f * 24 + 6; g.fillStyle = "#fbfaf6"; g.fillRect(x - 1, y - 1, 14, 14); g.fillStyle = "#2a323e"; g.fillRect(x, y, 12, 12); g.fillStyle = "#fbfaf6"; g.fillRect(x + 5, y, 1, 12); g.fillRect(x, y + 6, 12, 1); g.fillStyle = "#5a6e7a"; g.fillRect(x - 4, y, 3, 12); g.fillRect(x + 13, y, 3, 12); }
  })), win: winMask(64, 48, [[9, 6, 12, 12], [41, 6, 12, 12], [9, 30, 12, 12], [41, 30, 12, 12]]), cells: [2, 2], room: [4, 3, 4], emissiveMap: ptex(canvas(64, 48, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 64, 48); for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) if (R() < 0.35) { g.fillStyle = "hsl(36,85%,52%)"; g.fillRect(b * 32 + 9, f * 24 + 6, 12, 12); } })) };
  T.roof = { map: ptex(canvas(64, 64, (g) => { g.fillStyle = "#6e6a66"; g.fillRect(0, 0, 64, 64); speckle(g, 64, 64, 900, 0.25, R); g.strokeStyle = "rgba(0,0,0,.2)"; g.strokeRect(0.5, 0.5, 63, 63); })) };
  T.tile = { map: ptex(canvas(32, 32, (g) => { g.fillStyle = "#b5583a"; g.fillRect(0, 0, 32, 32); for (let y = 0; y < 32; y += 4) { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, y + 3, 32, 1); for (let x = (y / 4 % 2) * 4; x < 32; x += 8) { g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, y, 4, 3); } } speckle(g, 32, 32, 60, 0.15, R); })) };
  T.shingle = { map: ptex(canvas(32, 32, (g) => { g.fillStyle = "#5c5f66"; g.fillRect(0, 0, 32, 32); for (let y = 0; y < 32; y += 4) { g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, y + 3, 32, 1); for (let x = (y / 4 % 2) * 3; x < 32; x += 6) g.fillRect(x, y, 1, 3); } speckle(g, 32, 32, 80, 0.18, R); })) };
  T.awning = { map: ptex(canvas(16, 16, (g) => { for (let x = 0; x < 16; x += 4) { g.fillStyle = x % 8 ? "#f4f0e8" : "#c0c0c0"; g.fillRect(x, 0, 4, 16); } g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(0, 14, 16, 2); })) };
  T.plain = { map: ptex(canvas(16, 16, (g) => { g.fillStyle = "#e6e4de"; g.fillRect(0, 0, 16, 16); speckle(g, 16, 16, 40, 0.15, R); })) };
  T.concrete = { map: ptex(canvas(32, 32, (g) => { g.fillStyle = "#bdb8ae"; g.fillRect(0, 0, 32, 32); speckle(g, 32, 32, 160, 0.16, R); g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(0, 31, 32, 1); g.fillRect(31, 0, 1, 32); })) };
  // an entrance: frame, a door with a glass panel and a brass handle
  T.entry = { map: ptex(canvas(32, 48, (g) => {
    g.fillStyle = "#2a2622"; g.fillRect(0, 0, 32, 48); g.fillStyle = "#6a4a32"; g.fillRect(3, 3, 26, 45);
    g.fillStyle = "#1c2a3a"; g.fillRect(6, 6, 20, 20); g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(6, 6, 20, 2);
    g.fillStyle = "#5a3c28"; g.fillRect(6, 30, 20, 14); g.fillStyle = "#e0b040"; g.fillRect(23, 27, 3, 2);
  }), false), emissiveMap: ptex(canvas(32, 48, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 32, 48); g.fillStyle = "#6a4a20"; g.fillRect(6, 6, 20, 20); }), false) };
  const signs = signAtlas(R); T.signs = signs;
  // materials: lambert, tinted by vertex colour, lit windows glow
  const M = {};
  for (const [k, t] of Object.entries(T)) {
    if (k === "signs") continue;
    M[k] = new THREE.MeshLambertMaterial({ map: t.map, vertexColors: true, side: ["roof", "tile", "shingle", "awning", "plain", "concrete"].includes(k) ? THREE.DoubleSide : THREE.FrontSide,
      ...(t.emissiveMap ? { emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.95 } : {}) });
  }
  for (const k of ["stucco", "deco", "office", "brick", "shop", "motel", "siding"]) if (T[k].win) interiorRooms(M[k], T[k]);
  M.signs = new THREE.MeshLambertMaterial({ map: signs.map, emissiveMap: signs.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.2, vertexColors: true });
  M.glass = new THREE.MeshLambertMaterial({ color: 0x9fc4dc, emissive: 0x24384a, vertexColors: true });
  M.lamp = new THREE.MeshBasicMaterial({ color: 0xffd9a0, vertexColors: true });
  M.water = new THREE.MeshLambertMaterial({ color: 0x4aa3b8, emissive: 0x0e3a48 });
  const B = Object.fromEntries(Object.keys(M).map((k) => [k, { p: [], n: [], u: [], c: [], r: [] }]));
  return { M, B, T, signs };
}

/* ---------- the builder ---------- */
const WHITE = new THREE.Color(1, 1, 1);
let BLD = 0;
export function setBuilding(i) { BLD = i; }   // the row in the room data (1-based) for the next faces laid down; 0 for none
export function emit(B, a, b, c, d, n, uv, col) {   // a quad, counter-clockwise seen from the front
  col = col || WHITE;
  for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) {
    B.p.push(v[0], v[1], v[2]); B.n.push(n[0], n[1], n[2]); B.u.push(t[0], t[1]); B.c.push(col.r, col.g, col.b); if (B.r) B.r.push(BLD);
  }
}
export function tri(B, a, b, c, n, uv, col) {
  col = col || WHITE;
  for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]]]) { B.p.push(v[0], v[1], v[2]); B.n.push(n[0], n[1], n[2]); B.u.push(t[0], t[1]); B.c.push(col.r, col.g, col.b); if (B.r) B.r.push(BLD); }
}
export function geometry(B) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(B.n, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3));
  if (B.r && B.r.length * 3 === B.p.length) g.setAttribute("aBld", new THREE.Float32BufferAttribute(B.r, 1));
  g.computeBoundingSphere(); return g;
}
// a building's frame: origin on the street-side front corner, u along the street, v back from it
export class Frame {
  // n: the way the building faces away from the street. u runs so every face winds the same way
  constructor(ox, oz, nx, nz, y = 0) { this.o = [ox, y, oz]; this.n = [nx, 0, nz]; this.t = [-nz, 0, nx]; }
  p(u, v, y) { return [this.o[0] + this.t[0] * u + this.n[0] * v, this.o[1] + y, this.o[2] + this.t[2] * u + this.n[2] * v]; }
  d(u, v) { return [this.t[0] * u + this.n[0] * v, 0, this.t[2] * u + this.n[2] * v]; }
  // a wall from (u0,v0) to (u1,v1), facing its right-hand side; texture: tw metres per tile across, th up
  wall(B, u0, v0, u1, v1, y0, y1, col, tw = 16, th = 14, uo = 0) {
    const a = this.p(u0, v0, y0), b = this.p(u1, v1, y0), c = this.p(u1, v1, y1), d = this.p(u0, v0, y1);
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, n = [-dz / L, 0, dx / L];
    emit(B, a, b, c, d, n, [[uo, y0 / th], [uo + L / tw, y0 / th], [uo + L / tw, y1 / th], [uo, y1 / th]], col);
  }
  // an extruded box; front (v0) faces the street. faces: which walls to draw
  box(Bw, Br, u0, u1, v0, v1, y0, y1, col, roofCol, tw, th, faces = "fblr") {
    const uo = Math.abs(Math.sin(this.o[0] * 12.9898 + this.o[2] * 78.233 + u0 * 37.719 + v0 * 17.13 + y0 * 5.7) * 43758.5453) % 1;
    if (faces.includes("f")) this.wall(Bw, u0, v0, u1, v0, y0, y1, col, tw, th, uo);
    if (faces.includes("r")) this.wall(Bw, u1, v0, u1, v1, y0, y1, col, tw, th, uo);
    if (faces.includes("b")) this.wall(Bw, u1, v1, u0, v1, y0, y1, col, tw, th, uo);
    if (faces.includes("l")) this.wall(Bw, u0, v1, u0, v0, y0, y1, col, tw, th, uo);
    if (Br) this.top(Br, u0, u1, v0, v1, y1, roofCol);
  }
  top(B, u0, u1, v0, v1, y, col, s = 8) {
    const a = this.p(u0, v1, y), b = this.p(u1, v1, y), c = this.p(u1, v0, y), d = this.p(u0, v0, y);
    const w = (u1 - u0) / s, h = (v1 - v0) / s;
    emit(B, d, c, b, a, [0, 1, 0], [[0, 0], [w, 0], [w, h], [0, h]], col);
  }
  under(B, u0, u1, v0, v1, y, col) { emit(B, this.p(u0, v1, y), this.p(u1, v1, y), this.p(u1, v0, y), this.p(u0, v0, y), [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col); }
  // a rounded corner: a vertical arc of radius r around (cu, cv), from angle a0 to a1 (radians in u,v)
  arc(B, cu, cv, r, a0, a1, y0, y1, col, roofB, roofCol, segs = 6, tw = 16, th = 14) {
    let s = 0;
    for (let i = 0; i < segs; i++) {
      const t0 = a0 + (a1 - a0) * i / segs, t1 = a0 + (a1 - a0) * (i + 1) / segs;
      const u0 = cu + Math.cos(t0) * r, v0 = cv + Math.sin(t0) * r, u1 = cu + Math.cos(t1) * r, v1 = cv + Math.sin(t1) * r;
      this.wall(B, u0, v0, u1, v1, y0, y1, col, tw, th, s); s += Math.hypot(u1 - u0, v1 - v0) / tw;
      if (roofB) { const c = this.p(cu, cv, y1), a = this.p(u0, v0, y1), b = this.p(u1, v1, y1); tri(roofB, c, b, a, [0, 1, 0], [[0.5, 0.5], [0, 0], [1, 0]], roofCol); }
    }
  }
  // a gable roof over the box, ridge running along u (or v)
  gable(B, u0, u1, v0, v1, y, rise, col, alongU = true, Bwall, wallCol) {
    if (alongU) {
      const vm = (v0 + v1) / 2, r = rise;
      const s1 = [this.p(u0, v0, y), this.p(u1, v0, y), this.p(u1, vm, y + r), this.p(u0, vm, y + r)];
      const s2 = [this.p(u1, v1, y), this.p(u0, v1, y), this.p(u0, vm, y + r), this.p(u1, vm, y + r)];
      const span = Math.hypot(vm - v0, r);
      for (const s of [s1, s2]) { const n = norm(cross(sub(s[1], s[0]), sub(s[3], s[0]))); emit(B, s[0], s[1], s[2], s[3], n, [[0, 0], [(u1 - u0) / 4, 0], [(u1 - u0) / 4, span / 4], [0, span / 4]], col); }
      // gable ends: a triangle each way round, so one always faces out whatever the winding
      if (Bwall) for (const uu of [u0, u1]) { const a = this.p(uu, v0, y), b = this.p(uu, v1, y), c = this.p(uu, vm, y + r), n = norm(cross(sub(b, a), sub(c, a))), uv = [[0, y / 14], [0.25, y / 14], [0.12, (y + r) / 14]];
        tri(Bwall, a, b, c, n, uv, wallCol); tri(Bwall, a, c, b, n.map((x) => -x), [uv[0], uv[2], uv[1]], wallCol); }
    } else this.hip(B, u0, u1, v0, v1, y, rise, col);
  }
  // a hip roof: four slopes to a short ridge
  hip(B, u0, u1, v0, v1, y, rise, col) {
    const inset = Math.min(u1 - u0, v1 - v0) / 2, um0 = u0 + inset, um1 = u1 - inset, vm = (v0 + v1) / 2;
    const r0 = this.p(um0, vm, y + rise), r1 = this.p(Math.max(um0, um1), vm, y + rise);
    const A = this.p(u0, v0, y), Bp = this.p(u1, v0, y), Cp = this.p(u1, v1, y), Dp = this.p(u0, v1, y);
    const face = (a, b, c, d) => { const n = norm(cross(sub(b, a), sub(d, a))); emit(B, a, b, c, d, n, [[0, 0], [1.5, 0], [1.5, 1], [0, 1]], col); };
    face(A, Bp, r1, r0); face(Cp, Dp, r0, r1);
    const t1 = (a, b, c) => { const n = norm(cross(sub(b, a), sub(c, a))); tri(B, a, b, c, n, [[0, 0], [1, 0], [0.5, 1]], col); };
    t1(Bp, Cp, r1); t1(Dp, A, r0);
  }
  // a flat slab: ledges, eyebrows, balconies, canopies
  slab(Bw, Bt, u0, u1, v0, v1, y0, y1, col) { this.box(Bw, Bt, u0, u1, v0, v1, y0, y1, col, col, 4, 4); this.under(Bt || Bw, u0, u1, v0, v1, y0, col); }
  // an awning: a sloped quad out from the wall
  awning(B, u0, u1, v, y, out, drop, col) {
    const a = this.p(u0, v, y), b = this.p(u1, v, y), c = this.p(u1, v - out, y - drop), d = this.p(u0, v - out, y - drop);
    const n = norm(cross(sub(b, a), sub(d, a))); emit(B, d, c, b, a, n.map((x) => -x), [[0, 0], [(u1 - u0) / 2, 0], [(u1 - u0) / 2, 1], [0, 1]], col);
    emit(B, a, b, c, d, n, [[0, 0], [(u1 - u0) / 2, 0], [(u1 - u0) / 2, 1], [0, 1]], col);
    const fr = [this.p(u0, v - out, y - drop), this.p(u1, v - out, y - drop), this.p(u1, v - out, y - drop - 0.35), this.p(u0, v - out, y - drop - 0.35)];
    emit(B, fr[3], fr[2], fr[1], fr[0], this.d(0, -1), [[0, 0.85], [(u1 - u0) / 2, 0.85], [(u1 - u0) / 2, 1], [0, 1]], col);
  }
  // a sign board from the atlas, flat on the facade (v slightly proud of it) or standing out from it
  sign(B, kit, k, u0, u1, v, y0, y1, col) {
    const [x0, ty0, x1, ty1] = kit.signs.uv(k), a = this.p(u0, v, y0), b = this.p(u1, v, y0), c = this.p(u1, v, y1), d = this.p(u0, v, y1);
    emit(B, a, b, c, d, this.d(0, -1), [[x0, ty0], [x1, ty0], [x1, ty1], [x0, ty1]], col);
  }
  // a blade sign sticking out from the wall (readable from up and down the street)
  blade(B, kit, k, u, v, y0, y1, out, col) {
    const [x0, ty0, x1, ty1] = kit.signs.uv(k), a = this.p(u, v, y0), b = this.p(u, v - out, y0), c = this.p(u, v - out, y1), d = this.p(u, v, y1);
    emit(B, a, b, c, d, this.d(1, 0), [[x0, ty0], [x1, ty0], [x1, ty1], [x0, ty1]], col);
    emit(B, b, a, d, c, this.d(-1, 0), [[x0, ty0], [x1, ty0], [x1, ty1], [x0, ty1]], col);
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
