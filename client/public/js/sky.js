// The living sky: a WebGL2 renderer driven entirely by weather numbers.
// Passes: 3D noise (once) -> clouds (raymarched, temporally accumulated) -> scene -> rain on glass -> screen.

const VERT = `#version 300 es
out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }`;

const NOISE = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform float uZ;
vec3 h3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float perlin(vec3 p,float f){ p*=f; vec3 i=floor(p),w=fract(p),u=w*w*w*(w*(w*6.-15.)+10.); float r=0.;
  for(int k=0;k<8;k++){ vec3 c=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 g=h3(mod(i+c,f))*2.-1.;
    vec3 m=mix(1.-u,u,c); r+=m.x*m.y*m.z*dot(g,w-c); } return r; }
float worley(vec3 p,float f){ p*=f; vec3 i=floor(p),w=fract(p); float d=9.;
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 c=vec3(x,y,z); vec3 q=c+h3(mod(i+c,f)+17.)-w; d=min(d,dot(q,q)); } return 1.-min(sqrt(d),1.); }
void main(){ vec3 p=vec3(v,uZ);
  float pf=0.,a=.5,s=0.; for(int i=0;i<5;i++){ float f=4.*pow(2.,float(i)); pf+=a*perlin(p,f); s+=a; a*=.55; } pf=clamp(pf/s*1.1+.5,0.,1.);
  float w1=worley(p,4.)*.625+worley(p,8.)*.25+worley(p,16.)*.125, w2=worley(p,8.)*.625+worley(p,16.)*.25+worley(p,32.)*.125, w3=worley(p,16.)*.7+worley(p,32.)*.3;
  o=vec4(clamp((pf-(1.-w1)*.45)/(1.-(1.-w1)*.45),0.,1.),w2,w3,pf); }`;

const CLOUD = `#version 300 es
precision highp float; precision highp sampler3D; in vec2 v; out vec4 o;
uniform sampler3D uN; uniform sampler2D uPrev; uniform float uAsp,uCloud,uStorm,uFrame,uMix,uSeed; uniform vec2 uDrift; uniform vec3 uSunD,uLit,uShade,uHor;
vec3 cam(vec2 u,float asp){ vec3 d=normalize(vec3((u.x-.5)*asp,u.y-.5,.92)); float c=.707,s=.707; return vec3(d.x,d.y*c+d.z*s,d.z*c-d.y*s); }
const float B=1.2,H=.62;
float dens(vec3 p,bool fine){ float h=(p.y-B)/H; if(h<0.||h>1.) return 0.;
  vec3 q=vec3(p.x+uDrift.x,p.y*1.25,p.z+uDrift.y)+uSeed;
  vec4 n=textureLod(uN,q*.115,0.); float broad=textureLod(uN,q*.031+.37,0.).a;
  float cov=clamp(uCloud*1.02+(broad-.5)*mix(1.1,.35,uCloud),0.,1.);
  float prof=smoothstep(0.,.12,h)*smoothstep(1.,mix(.35,.75,uCloud),h);
  float d=clamp((n.r*prof-(1.-cov)*.62)/.3,0.,1.);
  if(fine&&d>0.){ vec4 e=textureLod(uN,q*.52+vec3(uDrift.x*.06,0,0),0.); vec4 e2=textureLod(uN,q*1.35+e.rgb*.05,0.); d=clamp(d-(1.-(e.g*.5+e.b*.22+e2.g*.28))*.86*(1.-d*.62),0.,1.); d=smoothstep(0.,.55,d); }
  return d*mix(7.,12.,uStorm); }
void main(){ vec4 prev=texture(uPrev,v);
  vec3 rd=cam(v,uAsp); vec4 c=vec4(0);
  if(rd.y>.012&&uCloud>.02){ float t0=B/rd.y,t1=min((B+H)/rd.y,t0+3.); const int N=26; float dt=(t1-t0)/float(N);
    float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803399);
    float T=1.; vec3 L=vec3(0); float mu=dot(rd,uSunD); float silver=pow(max(mu,0.),10.);
    for(int i=0;i<N;i++){ vec3 p=rd*(t0+dt*(float(i)+j)); float d=dens(p,true);
      if(d>.01){ float od=0.; for(int k=1;k<4;k++) od+=dens(p+uSunD*.1*float(k*k)*.55,false); od*=.16;
        float beer=exp(-od)*.72+exp(-od*.25)*.28, h=(p.y-B)/H, powder=1.-exp(-d*1.6);
        float l=clamp(beer*(.5+.75*h)*mix(1.,powder,.3)*1.55,0.,1.); l=l*l*(3.-2.*l);
        vec3 col=mix(uShade,uLit,l)+uLit*silver*beer*.55;
        float a=exp(-d*dt*1.5); L+=T*(1.-a)*col; T*=a; if(T<.02) break; } }
    float far=exp(-max(t0-2.2,0.)*.16); float al=(1.-T); L=mix(uHor*al,L,far); al*=mix(.5,1.,far); c=vec4(L*al/max(1.-T,1e-3),al); }
  o=mix(prev,c,uMix); }`;

const SCENE = `#version 300 es
precision highp float; precision highp sampler3D; in vec2 v; out vec4 o;
uniform sampler3D uN; uniform sampler2D uC,uTx;
uniform float uAsp,uT,uNight,uRain,uSnow,uFog,uWind,uFlash,uBoltOn,uHaze,uPhase,uSunOn,uMoonOn,uCloud,uSlant,uFall,uLow,uEdge,uEdgeW,uEdgeOn,uDrifted,uTxA,uDay;
uniform vec2 uSun,uMoon,uBolt; uniform vec4 uTxR; uniform vec3 uZen,uMid,uHor,uLit,uShade,uSunC;
vec3 cam(vec2 u,float asp){ vec3 d=normalize(vec3((u.x-.5)*asp,u.y-.5,.92)); float c=.707,s=.707; return vec3(d.x,d.y*c+d.z*s,d.z*c-d.y*s); }
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); return mix(h1(i),h1(i+1.),f*f*(3.-2.*f)); }
float N(vec3 p){ return textureLod(uN,p,0.).a-.5; }
// high ice cloud: long combed fibres, warped so they never look tiled
float cirrus(vec2 q){ q+=vec2(uT*.0035*(1.+uWind),uT*.0012); float bend=N(vec3(q*.045,.13))*1.1; float ca=cos(.42+bend),sa=sin(.42+bend); vec2 r=vec2(.913*q.x+.408*q.y,-.408*q.x+.913*q.y); r.y+=bend*1.2+.16*N(vec3(r*vec2(.3,.5),.5));
  float big=smoothstep(-.1,.3,N(vec3(r*vec2(.06,.13),.9))+.35*N(vec3(r*vec2(.13,.3),.44))); float f=.5*N(vec3(r*vec2(.11,.5),.21))+.42*N(vec3(r*vec2(.2,1.3),.37))+.34*N(vec3(r*vec2(.36,2.9),.71))+.24*N(vec3(r*vec2(.7,6.1),.05))+.15*N(vec3(r*vec2(1.5,11.),.15)); return smoothstep(-.12,.5,f+big*.16)*big; }
void main(){ vec2 u=v; float x=(u.x-.5)*uAsp,y=u.y; vec3 rd=cam(u,uAsp); vec2 sp=rd.xz/rd.y;
  vec3 c=mix(uHor,uMid,smoothstep(-.08,.46,y)); c=mix(c,uZen,smoothstep(.3,1.02,y));
  vec2 sd=vec2((u.x-uSun.x)*uAsp,u.y-uSun.y); float r=length(sd); vec4 cl=texture(uC,u);
  // night: stars, milky way, moon
  if(uNight>.01){ float mw=exp(-pow((x*.86+(y-.66)*.5+.1*N(vec3(x*.5,y*.5,.4)))*4.4,2.)); float dust=N(vec3(x*.55,y*.55,.35))+.7*N(vec3(x*1.3,y*1.3,.6))+.4*N(vec3(x*2.9,y*2.9,.8)); c+=(vec3(.17,.19,.33)*mw*smoothstep(-.35,.5,dust)+vec3(.1,.07,.1)*mw*mw*smoothstep(.0,.5,dust))*uNight*.8*(1.-uMoonOn*.5);
    for(int k=0;k<3;k++){ float fk=float(k),g=mix(40.,170.,fk*.5); vec2 q=vec2(x,u.y)*g,i=floor(q),h=h2(i+fk*31.),hh=h2(i+fk*17.+5.); float d=length(fract(q)-.2-h*.6); float mag=pow(hh.x,6.-fk); float tw=.72+.28*sin(uT*(1.2+hh.y*3.)+h.y*40.);
      vec3 sc=mix(vec3(.72,.82,1.),vec3(1.,.86,.7),hh.y*hh.y); c+=sc*step(1.-mix(.13,.2,fk*.5)-mw*.24,hh.y)*(smoothstep(mix(.07,.24,fk*.5),0.,d)*mag*1.5+exp(-d*d*mix(50.,26.,fk*.5))*mag*.25)*tw*uNight*smoothstep(-.1,.5,y)*(1.-uMoonOn*.35); } }
  if(uMoonOn>.01){ vec2 md=vec2((u.x-uMoon.x)*uAsp,u.y-uMoon.y)/.036; float mr=length(md);
    if(mr<1.05){ vec3 nn=vec3(md,sqrt(max(1.-mr*mr,0.))); float a=uPhase*6.28318; vec3 L=vec3(sin(a),.08,-cos(a)); float li=smoothstep(-.05,.3,dot(nn,L));
      float mar=textureLod(uN,vec3(md*.1+.62,.2),0.).a, cr=textureLod(uN,vec3(md*.42+.1,.6),0.).g; vec3 mc=vec3(.98,.96,.91)*(.5+.55*smoothstep(.3,.62,mar)+.12*(cr-.5)); c=mix(c,mix(c+.012,mc,li),smoothstep(1.02,.95,mr)*uMoonOn); }
    float il=.2+.8*(1.-abs(uPhase*2.-1.)); c+=vec3(.5,.62,.92)*uMoonOn*il*(exp(-mr*.55)*.3+exp(-mr*.13)*.13); }
  // sun: wide bloom, core, and a low golden band at dawn and dusk
  vec3 sg=mix(vec3(1.,.985,.95),uSunC,uLow*.9)*uSunOn*(exp(-r*3.4)*.3+exp(-r*11.)*.42+uLow*exp(-abs(sd.x)*.9)*exp(-max(y-.16,0.)*3.1)*.72); c=1.-(1.-min(c,1.))*(1.-min(sg,1.));
  float ci=cirrus(sp*3.4+vec2(0.,1.7))*(1.-smoothstep(.72,1.,uCloud))*(1.-uFog); float ciA=ci*mix(.95,.34,uNight)*(.55+.45*smoothstep(.04,.35,uCloud+.14)); vec3 ciC=mix(mix(uMid,uLit,.82),vec3(1.),exp(-r*5.)*.5*uSunOn); c=mix(c,ciC*mix(1.,.62,uNight),ciA);
  if(uSunOn>.01){ // 22 degree halo in the ice cloud
    vec3 hr=vec3(r)-vec3(.395,.41,.425); vec3 hl=exp(-hr*hr*900.)+.35*smoothstep(0.,.02,hr)*exp(-max(hr,0.)*9.); c+=hl*vec3(.13,.1,.15)*uSunOn*(.25+ci)*(1.-uLow); }
  // temperature numerals live inside the sky, so cloud can drift across them
  float tx=0.; if(uTxA>.01){ vec2 q=(u-uTxR.xy)/uTxR.zw; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) tx=texture(uTx,vec2(q.x,1.-q.y)).a*uTxA; }
  c=c*(1.-cl.a)+cl.rgb;
  float ov=smoothstep(.7,1.,uCloud)*(1.-uFog*.7); if(ov>.01){ vec2 q=sp*.62+vec2(uT*.010*(.6+uWind*2.),uT*.003); vec2 w=vec2(N(vec3(q*.5,.2)),N(vec3(q*.5,.7))); float b1=N(vec3(q*vec2(.55,.8)+w*.25,uT*.002)),b2=N(vec3(q*vec2(1.5,2.1)+w*.5,.3+uT*.003)),b3=N(vec3(q*vec2(4.2,5.4)+w,.6)); float b=b1+.5*b2+.2*b3; float am=ov*(1.-uSnow*.55); c*=1.+am*clamp(b*1.35,-.42,.36); c+=uLit*am*smoothstep(.12,.5,b)*.07*uDay; }
  if(uSunOn>.01){ float cv=pow(1.-texture(uC,uSun).a,1.6); float an=atan(sd.y,sd.x); float ray=pow(abs(sin(an*3.+.5)),38.)*.5+pow(abs(sin(an*4.+1.9)),70.)*.28+pow(.5+.5*sin(an*13.+2.*n1(an*5.)),5.)*.1;
    vec3 disc=vec3(1.,.985,.94)*(smoothstep(.027,.016,r)*1.4+ray*exp(-r*13.)*.6*smoothstep(0.,.03,r)*(1.-uFog)+exp(-r*34.)*.75); c+=mix(disc,disc*uSunC*1.1,uLow*.7)*uSunOn*cv;
    vec2 ax=vec2((.5-uSun.x)*uAsp,.42-uSun.y); for(int k=0;k<4;k++){ float fk=float(k); vec2 gp=vec2(uSun.x*uAsp,uSun.y)+ax*(.75+fk*.42); float gr=.03+.028*h1(fk+2.); float gd=length(vec2(u.x*uAsp,u.y)-gp); vec3 gc=.5+.5*cos(vec3(0.,2.1,4.2)+fk*1.7); c+=gc*(smoothstep(gr,gr*.82,gd)*.035+smoothstep(gr*.14,0.,abs(gd-gr*.9))*.03)*uSunOn*cv*(1.-uLow*.4)*(1.-uCloud*.8); } }
  if(uFlash>.001){ float bx=(u.x-uBolt.x)*uAsp, tex=.55+1.1*N(vec3(sp*.35,.5))+.8*N(vec3(sp*.9,.2)); c+=vec3(.66,.74,1.)*uFlash*(tex*(.16+.95*exp(-bx*bx*4.-pow(y-.8,2.)*3.))+.07); }
  if(uBoltOn>.001){ float top=1.02,bx=0.,f=4.,a=.075; for(int i=0;i<6;i++){ bx+=a*(n1(y*f+uBolt.y+float(i)*9.)-.5)*2.; f*=2.05; a*=.57; } float d=abs((u.x-uBolt.x)*uAsp-bx*1.2); float core=smoothstep(.0034,.0006,d),glow=.0036/(d+.004);
    float br=0.; for(int k=0;k<2;k++){ float fk=float(k),by=mix(.9,.62,fk)-.1*h1(uBolt.y+fk),s=by-y; if(s>0.){ float b2=0.; f=8.; a=.06; for(int i=0;i<4;i++){ b2+=a*(n1(y*f+uBolt.y*1.7+float(i)*5.+fk*20.)-.5)*2.; f*=2.1; a*=.55; } float dir=(h1(uBolt.y+3.+fk)>.5?1.:-1.)*(.5+.4*h1(uBolt.y+8.+fk)); float d2=abs((u.x-uBolt.x)*uAsp-bx*1.2-s*dir-b2*min(s*6.,1.2)); br+=(smoothstep(.0021,.0003,d2)*.8+.0011/(d2+.004))*smoothstep(mix(.34,.42,fk),0.,s); } }
    c+=(vec3(1.)*core*1.6+vec3(.5,.62,1.)*(glow+br))*uBoltOn*smoothstep(.24,.5,y); }
  // rolling mist
  float f1=N(vec3(sp*.16+vec2(uT*.012*(.5+uWind),0.),uT*.004)),f2=N(vec3(sp*.42-vec2(uT*.016,uT*.004),uT*.006+.4)); float mist=smoothstep(-.42,.42,f1+f2*.55); vec3 fc=mix(uMid,uHor,.35+.5*mist); c=mix(c,fc,clamp(uFog*(.42+.6*mist)+uHaze*.3*(1.-y*.6),0.,.96));
  if(uRain>.005){ float rc=N(vec3(x*.5-y*uSlant+uT*.03,y*.12+uT*.12,.4)); c=mix(c,mix(uMid,uHor,.6),uRain*.22*(.6+rc)); }
  { float L=dot(c,vec3(.3,.59,.11)); float k=smoothstep(.38,.8,L)*smoothstep(.62,.2,(x+uAsp*.5)*min(1.2,.55/uAsp+.45))*smoothstep(uEdge+.02,uEdge+.24,y); c*=mix(vec3(1.),vec3(.56,.63,.76),k); }
  // text, then the nearest wisps and the weather in front of it
  float wi=smoothstep(.02,.3,N(vec3(sp*.34+vec2(uT*.011*(1.+uWind*2.),uT*.003),.8+uT*.0022))+.55*N(vec3(sp*vec2(.9,1.5)+vec2(uT*.016,0.),.33))); float ocl=wi*clamp(uCloud*1.15+uFog*.5,0.,1.)*mix(.7,.4,uSnow); vec3 tc=mix(vec3(1.),uLit,.12)*(.98+.06*(u.y-uTxR.y)/max(uTxR.w,.01)); c=mix(c,mix(tc,mix(c,uLit,.3),ocl),tx);
  if(uRain>.005){ float s=0.; for(int i=0;i<5;i++){ float k=float(i); vec2 q=vec2(x-uSlant*(1.-u.y)*(1.+k*.05),u.y); float sc=mix(86.,15.,k/4.); q=vec2(q.x*sc,q.y*sc*.075*(1.+k*.12)+uFall*(1.5+.32*k)); float col=floor(q.x); q.y+=h1(col+k*57.)*9.; vec2 id=vec2(col,floor(q.y)),h=h2(id+k*19.),f=fract(q);
      float on=step(h.x,uRain*.8+.05), dx=abs(f.x-.2-h.y*.6), wd=mix(.075,.03,k/4.); s+=on*smoothstep(wd,0.,dx)*smoothstep(.02,.34,f.y)*smoothstep(.66,.36,f.y)*mix(.2,.62,k/4.); }
    c+=mix(uHor,vec3(1),.45)*s*(.3+uFlash*.9)*mix(1.,.6,uNight); }
  if(uSnow>.005){ float s=0.; for(int i=0;i<7;i++){ float k=float(i),sc=mix(44.,6.5,pow(k/6.,.75)); vec2 q=vec2(x-uSlant*1.5*(1.-u.y),u.y)*sc; q.y+=uFall*(.085+.012*k)*sc*.55+k*3.7; q.x+=sin(uT*.35+k*2.+q.y*.45)*.45; vec2 id=floor(q),h=h2(id+k*23.),f=fract(q)-.5-(h-.5)*.55; float rad=.025+.07*h.x*h.x,d=length(f*vec2(1.,.92)),bl=k>4.5?.1:.035; s+=step(fract(h.y*7.3),uSnow*.45+.05)*smoothstep(rad+bl,rad-bl*.5,d)*mix(.5,.95,k/6.)*(k>4.5?.55:1.); }
    c=mix(c,mix(uLit,vec3(1),.7)*mix(1.,.78,uNight),min(s,1.)*.9); }
  // rain splashes off, and snow settles on, the top edge of the first card
  if(uEdgeOn>.01){ float e=u.y-uEdge, in1=smoothstep(uEdgeW-.02,uEdgeW-.06,abs(u.x-.5));
    if(uRain>.02&&e>-.004&&e<.06){ float s=0.; for(int k=0;k<4;k++){ float fk=float(k),cs=mix(13.,24.,fk/3.),cx=x*cs+fk*3.3,i=floor(cx); float rt=uT*(2.1+.5*h1(i+fk*9.)),cy=floor(rt+h1(i*1.7+fk)),a=fract(rt+h1(i*1.7+fk)); vec2 h=h2(vec2(i+fk*11.,cy)); if(h.y<uRain*.75+.15){ for(int m=0;m<4;m++){ float fm=float(m); vec2 vel=vec2((h1(i+cy*3.+fm)-.5)*.085,.045+.055*h1(i*2.+cy+fm*5.)); vec2 p=vec2((i+.25+h.x*.5-fk*3.3)/cs+vel.x*a,vel.y*a*2.-.14*a*a); s+=smoothstep(.0022,.0006,length(vec2(x,e)-p))*(1.-a); } vec2 rg=vec2(x-(i+.25+h.x*.5-fk*3.3)/cs,e*5.); s+=smoothstep(.004,0.,abs(length(rg)-a*.017))*(1.-a)*.4*step(-.001,e); } } c+=mix(uHor,vec3(1.),.6)*min(s,1.)*.62*in1*uEdgeOn*mix(1.,.65,uNight); }
    if(uDrifted>.01){ float hgt=(.006+.013*n1(x*7.+3.)+.005*n1(x*23.)+.0014*n1(x*120.))*uDrifted*smoothstep(uEdgeW-.025,uEdgeW-.13*min(1.,.5/uAsp),abs(u.x-.5)); float m=smoothstep(hgt+.0012,hgt-.0012,e)*smoothstep(-.006,-.001,e)*step(.0006,hgt); vec3 sn=mix(vec3(.66,.74,.88),vec3(1.),smoothstep(-.004,hgt+.001,e))*mix(1.,.62,uNight); c=mix(c,sn,m*uEdgeOn); } }
  o=vec4(max(c,0.),1); }`;

const DROP_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform vec2 uR; out vec2 q; out float s;
void main(){ vec2 c=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1); q=c; s=b.y; vec2 p=a.xy+c*a.zw+vec2(0,c.y<0.?-b.x:0.); gl_Position=vec4(p.x/uR.x*2.-1.,1.-p.y/uR.y*2.,0,1); }`;
const DROP_F = `#version 300 es
precision highp float; in vec2 q; in float s; out vec4 o;
void main(){ float an=atan(q.y,q.x); float r=.86+.07*sin(an*2.+s*30.)+.05*sin(an*3.+s*71.); float d=length(q)/r; if(d>1.) discard;
  vec2 n=q/r*(.35+.65*d*d); o=vec4(n*.5+.5,1.-d,smoothstep(1.,.82,d)); }`;
const WIPE_F = `#version 300 es
precision highp float; in vec2 q; in float s; out vec4 o; void main(){ float d=length(q); o=vec4(smoothstep(1.,.45,d)); }`;
const FADE_F = `#version 300 es
precision highp float; out vec4 o; void main(){ o=vec4(1./255.); }`;

const FINAL = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS,uD,uW; uniform float uGlass,uMist,uBlur,uT,uAsp,uWiper,uNight; uniform vec2 uR; uniform vec4 uCard; uniform float uCardOn;
vec3 blur(vec2 u,float l){ if(l<.3) return textureLod(uS,u,l).rgb; vec2 px=exp2(l)/uR*.62; vec3 c=textureLod(uS,u,l*.85).rgb*.2; float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
  for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.)*1.9, t=float(i)*2.39996+a; c+=textureLod(uS,u+vec2(cos(t),sin(t))*r*px,l*.85).rgb*.1; } return c; }
void main(){ vec2 u=v; float wipe=texture(uW,u).r; float fog=uGlass*uMist*(1.-wipe);
  vec2 cq=vec2(abs(u.x-.5)*uR.x-uCard.x+uCard.z,uCard.z-((1.-u.y)*uR.y-uCard.y)); float csd=min(max(cq.x,cq.y),0.)+length(max(cq,0.))-uCard.z; float under=smoothstep(1.,-1.5,csd)*uCardOn; float l=max(max(fog*2.2,uBlur*6.),under*4.6); vec3 c=blur(u,l); float lum=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(lum)*.86+.07*(1.-uNight*.7),fog*.2);
  if(uGlass>.01){ vec4 d=texture(uD,u); if(d.a>.02){ vec2 n=(d.rg/max(d.a,.05)-.5)*2.; n=clamp(n,-1.,1.); vec2 ru=clamp(u+vec2(-n.x/uAsp,n.y)*.13,.002,.998); vec3 dc=textureLod(uS,ru,1.2+uBlur*5.).rgb; float e=dot(n,n);
      dc*=1.06-.5*smoothstep(.25,1.,e)*(.55+.45*n.y*-1.); dc+=vec3(1.)*smoothstep(.34,.0,length(n-vec2(-.38,-.42)))*.28*(1.-uNight*.6); c=mix(c,dc,d.a*uGlass*(1.-uBlur*.8)); } }
  if(uWiper>=0.){ vec2 p=vec2((u.x-.5)*uAsp,u.y+.12); float an=atan(p.x,p.y); float R=length(p); float d=abs(an-uWiper)*R; float m=smoothstep(.012,.007,d)*step(.25,R)*step(R,1.2); c=mix(c,vec3(.02,.025,.03),m*.93*uGlass*(1.-uBlur)); }
  c=mix(c,c*.72+vec3(.01,.025,.06),uBlur);
  vec2 q=u-.5; c*=1.-dot(q,q)*.16; c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*60.,vec2(12.9898,78.233)))*43758.5453)-.5)/110.; o=vec4(c,1); }`;

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// Hand-graded colour keys by sun elevation (degrees).
const KEYS = [
  [-18, '#05070f', '#0e1330', '#2b3160', '#3c4672', '#0c1024', '#000000', '#060b18'],
  [-9, '#0a1230', '#232a5c', '#6a4f7c', '#675f8f', '#171b3c', '#8a3a30', '#0c1226'],
  [-3, '#152659', '#544a8a', '#ea7f66', '#e08a8c', '#393c68', '#ff6a30', '#161d35'],
  [2, '#1d4286', '#7a73a6', '#ffa76b', '#ffb694', '#5c5a86', '#ff8c44', '#25304a'],
  [9, '#245aa8', '#6f9dcb', '#f3cfa6', '#fff0da', '#8093b4', '#ffce86', '#37505a'],
  [25, '#2458ad', '#4a80cc', '#9cc8e4', '#ffffff', '#8ea6c8', '#fff0c8', '#3d5d5c'],
  [70, '#1f52a8', '#3f78c8', '#8fc2e4', '#ffffff', '#8ea6ca', '#fff6dc', '#3b615a'],
].map(k => [k[0], ...k.slice(1).map(hex)]);
const lumOf = c => c[0] * .3 + c[1] * .59 + c[2] * .11;

export function palette(elev, cloud, storm, fog, haze, snow) {
  let i = 0; while (i < KEYS.length - 2 && elev > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((elev - a[0]) / (b[0] - a[0]));
  let [zen, mid, hor, lit, shade, sun, land] = [1, 2, 3, 4, 5, 6, 7].map(k => mix3(a[k], b[k], t));
  const day = sstep(-10, 12, elev), grey = sstep(.55, 1, cloud), wet = clamp(storm);
  const over = (c, target, k) => mix3(c, target.map((x, i) => x * mix([.19, .235, .33][i], 1, day)), k);
  zen = over(zen, [.33, .42, .52], grey * .96); mid = over(mid, [.5, .59, .67], grey * .96); hor = over(hor, [.69, .75, .78], grey * .93);
  lit = over(lit, [.8, .84, .87], grey * .7); shade = over(shade, [.37, .44, .52], grey * .93);
  zen = over(zen, [.085, .13, .18], wet * .9); mid = over(mid, [.17, .25, .29], wet * .88); hor = over(hor, [.42, .53, .52], wet * .8); lit = over(lit, [.43, .5, .54], wet * .8); shade = over(shade, [.09, .125, .16], wet * .9);
  const fl = (1 - day) * Math.max(grey, wet), lift = (c, m) => c.map((x, i) => mix(x, Math.max(x, m[i]), fl)); zen = lift(zen, [.035, .05, .1]); mid = lift(mid, [.085, .115, .19]); hor = lift(hor, [.16, .2, .29]); shade = lift(shade, [.045, .06, .11]); lit = lift(lit, [.17, .21, .3]);
  const f = Math.max(fog * .85, snow * .4); zen = over(zen, [.5, .57, .63], f); mid = over(mid, [.62, .68, .72], f); hor = over(hor, [.77, .8, .81], f);
  const dust = haze * day; hor = mix3(hor, [.8, .7, .55].map(x => x * mix(.3, 1, day)), dust * .45); mid = mix3(mid, [.62, .6, .55], dust * .35);
  land = mix3(land, mid.map(x => x * .45), .35 + .3 * grey);
  return { zen, mid, hor, lit, shade, sun, land, day, lum: lumOf(mid) };
}

export class Sky {
  constructor(canvas, { calm = false } = {}) {
    this.c = canvas; this.calm = calm; this.onStrike = null; this.ok = false;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.t = this.target = { elev: 20, sunX: .6, sunY: .8, moonX: .7, moonY: .7, moon: 0, phase: .5, cloud: .3, rain: 0, snow: 0, fog: 0, storm: 0, wind: .1, haze: 0, glass: 0, mist: .5, blur: 0 };
    this.s = { ...this.t }; this.time = 0; this.frame = 0; this.drift = [0, 0]; this.fall = 0; this.q = .8; this.ms = 16; this.drops = []; this.wipes = []; this.flash = null; this.wiper = -9; this.wipeOn = false; this.tilt = 0; this.seed = 3; this.fast = 0;
    if (!gl) return;
    this.half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    try { this.build(); this.ok = true; } catch (e) { console.error(e); }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; });
    canvas.addEventListener('webglcontextrestored', () => { this.W = 0; this.build(); this.ok = true; });
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  }
  use(pr, vals) {
    const gl = this.gl; gl.useProgram(pr.p); let unit = 0;
    for (const k in vals) { const u = pr.u[k]; if (!u) continue; const x = vals[k];
      if (x && x.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(x.dim || gl.TEXTURE_2D, x.tex); gl.uniform1i(u[0], unit++); }
      else if (Array.isArray(x)) gl['uniform' + x.length + 'fv'](u[0], x); else gl.uniform1f(u[0], x); }
  }
  target2d(w, h, half, mips) {
    const gl = this.gl, tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (half && this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  }
  build() {
    const gl = this.gl; this.vao = gl.createVertexArray();
    this.P = { noise: this.prog(VERT, NOISE), cloud: this.prog(VERT, CLOUD), scene: this.prog(VERT, SCENE), drop: this.prog(DROP_V, DROP_F), wipe: this.prog(DROP_V, WIPE_F), fade: this.prog(VERT, FADE_F), final: this.prog(VERT, FINAL) };
    const N = 64, tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_3D, tex); gl.texStorage3D(gl.TEXTURE_3D, 6, gl.RGBA8, N, N, N);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.bindVertexArray(this.vao); gl.disable(gl.BLEND);
    for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z); this.use(this.P.noise, { uZ: (z + .5) / N }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_3D, tex); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, a, gl.REPEAT);
    this.N = { tex, dim: gl.TEXTURE_3D };
    this.dv = gl.createVertexArray(); this.db = gl.createBuffer(); gl.bindVertexArray(this.dv); gl.bindBuffer(gl.ARRAY_BUFFER, this.db); this.da = new Float32Array(900 * 6); gl.bufferData(gl.ARRAY_BUFFER, this.da.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(1, 1);
  }
  resize() {
    const gl = this.gl, cw = this.c.clientWidth || innerWidth, ch = this.c.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr), key = W + 'x' + H + '@' + this.q.toFixed(2); if (key === this.key) return; this.key = key;
    const sizeChanged = this.W !== W || this.H !== H; this.cw = cw; this.ch = ch; this.W = this.c.width = W; this.H = this.c.height = H;
    for (const f of this.fbos || []) { gl.deleteTexture(f.tex); gl.deleteFramebuffer(f.fb); }
    const cap = Math.min(1, 1500 / Math.max(W, H)), s = this.q * cap, k = Math.min(1, 760 / Math.max(W, H)) * clamp(this.q + .1, .5, 1);
    const ts = Math.max(s, Math.min(1, 1.15 / dpr)), sw = Math.round(W * ts), sh = Math.round(H * ts);
    this.scene = this.target2d(sw, sh, false, true); this.ca = this.target2d(Math.round(W * k), Math.round(H * k), true); this.cb = this.target2d(Math.round(W * k), Math.round(H * k), true);
    this.dt = this.target2d(Math.round(W * .75), Math.round(H * .75)); this.wt = this.target2d(Math.round(W / 4), Math.round(H / 4)); this.fbos = [this.scene, this.ca, this.cb, this.dt, this.wt]; this.fresh = 1;
    if (sizeChanged) this.drops = [];
  }
  full(fb, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  // numerals are painted once to a small texture whenever they change
  setText(str, font, box) { this.txBox = box; const key = str + font + box.w + 'x' + box.h; if (key === this.txKey || !this.ok) return; this.txKey = key; const gl = this.gl, c = this.tc ??= document.createElement('canvas'), d = Math.min(devicePixelRatio || 1, 2) * 1.25; c.width = Math.max(2, Math.round(box.w * d)); c.height = Math.max(2, Math.round(box.h * d)); const g = c.getContext('2d'); g.scale(d, d); g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; if ('letterSpacing' in g) g.letterSpacing = box.ls || '0px'; g.fillText(str, box.x0 || 0, box.base);
    this.tx ??= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tx); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }

  // ---- rain on glass: droplets grow, merge, slip and leave trails ----
  touch(x, y) { // finger wipes the mist
    const l = this.last; const n = l ? Math.min(24, Math.ceil(Math.hypot(x - l[0], y - l[1]) / 8)) : 1;
    for (let i = 1; i <= n; i++) { const px = l ? mix(l[0], x, i / n) : x, py = l ? mix(l[1], y, i / n) : y; this.wipes.push([px, py, 24]); this.drops = this.drops.filter(d => Math.hypot(d.x - px, d.y - py) > 20 + d.r * .5); }
    this.last = [x, y];
  }
  lift() { if (this.last && this.s.rain > .03) this.drops.push({ x: this.last[0], y: this.last[1] + 16, r: 8, v: 0, s: Math.random(), go: 1, n: 0 }); this.last = null; }
  simulate(dt) {
    const s = this.s, D = this.drops, R = Math.random, cw = this.cw, ch = this.ch, area = clamp(cw * ch / 330000, .8, 2.2);
    const rate = s.rain * 95 * area * dt; let n = Math.floor(rate) + (R() < rate % 1 ? 1 : 0); if (s.glass < .05) { if (D.length) D.length = 0; return; }
    while (n-- > 0 && D.length < 680) { const big = R() < .07 + s.rain * .05; D.push({ x: R() * cw, y: R() * ch, r: big ? 4.6 + R() * 4.4 : 1 + R() * R() * 3.4, v: 0, s: R(), go: 0, n: 0 }); }
    for (let i = D.length - 1; i >= 0; i--) { const d = D[i];
      if (d.r < 3.4) { if (D.length > 560 && R() < dt * .6) { D.splice(i, 1); continue; } if (s.rain < .02 && R() < dt * .12) { D.splice(i, 1); continue; } }
      if (!d.go && d.r > 7 + d.s * 3) d.go = 1;
      if (d.go) {
        if (R() < dt * 2.2) d.hold = R() < .45 ? .02 : .5 + R() * 1.3;
        const want = Math.max(0, d.r - 3.6) * 46 * (d.hold ?? 1); d.v += (want - d.v) * Math.min(1, dt * 5); const dy = d.v * dt; d.y += dy; d.x += (Math.sin(d.y * .045 + d.s * 20) * .16 + this.tilt + s.wind * .1) * dy; d.n += dy;
        if (d.v > 6) this.wipes.push([d.x, d.y - d.r * .4, d.r * 1.25]);
        if (d.n > 9 + d.s * 16) { d.n = 0; const tr = d.r * (.16 + R() * .24); if (D.length < 860) D.push({ x: d.x + (R() - .5) * d.r * .5, y: d.y - d.r * 1.5, r: tr, v: 0, s: R(), go: 0, n: 0 }); d.r = Math.cbrt(Math.max(d.r ** 3 - tr ** 3 * 1.5, 1)); if (d.r < 3.5) d.go = 0; }
        if (d.y > ch + 20) { D.splice(i, 1); continue; }
      } }
    for (const d of D) if (d.go && !d.dead) for (const e of D) { if (e === d || e.dead) continue; const dx = d.x - e.x, dy = d.y - e.y, rr = (d.r + e.r) * .85; if (dx * dx + dy * dy < rr * rr && dy > -d.r * 1.6) { d.r = Math.min(12.5, Math.cbrt(d.r ** 3 + e.r ** 3)); e.dead = 1; } }
    this.drops = D.filter(d => !d.dead).slice(-880);
  }
  quads(list, pr, tgt, blend) {
    const gl = this.gl, n = Math.min(900, list.length); gl.bindFramebuffer(gl.FRAMEBUFFER, tgt.fb); gl.viewport(0, 0, tgt.w, tgt.h); if (!n) return;
    for (let i = 0; i < n; i++) this.da.set(list[i], i * 6); gl.bindVertexArray(this.dv); gl.bindBuffer(gl.ARRAY_BUFFER, this.db); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.da, 0, n * 6);
    gl.enable(gl.BLEND); blend(); this.use(pr, { uR: [this.cw, this.ch] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  }
  strike(near = Math.random()) { this.flash = { t: 0, x: .12 + Math.random() * .76, seed: Math.random() * 90, near, p: [1, .15, .8, .1, .45].map(x => x * (.7 + Math.random() * .3)) }; this.onStrike?.({ near, pan: this.flash.x * 2 - 1 }); }

  render(dt) {
    if (!this.ok) return; const gl = this.gl, s = this.s, T = this.target; this.resize(); this.frame++;
    const calm = this.calm; this.time += calm ? dt * .25 : dt; const k = 1 - Math.exp(-dt * (this.snap ? 999 : this.fast > 0 ? 9 : 2.6)); let moved = 0;
    for (const key in T) { const d = T[key] - s[key]; const kk = key === 'blur' ? 1 - Math.exp(-dt * 14) : k; s[key] += d * kk; if (key !== 'blur') moved = Math.max(moved, Math.abs(d) / (key === 'elev' ? 25 : .6)); } this.fast = Math.max(0, this.fast - dt);
    this.drift[0] -= dt * s.wind * .11 + dt * .004; this.drift[1] += dt * .007; this.fall += dt * (calm ? .3 : 1);
    const pal = this.pal = palette(s.elev, s.cloud, s.storm, s.fog, s.haze, s.snow), asp = this.W / this.H, night = 1 - sstep(-11, -2, s.elev);
    const sx = s.sunX, Y = e => clamp(.34 + e * .74, -.2, .93), sy = Y(s.sunY), mx = s.moonX, my = Y(s.moonY);
    const sunUp = sstep(-4, 0, s.elev), dir = (x, y) => { const a = (x - .5) * asp, b = y - .5, l = Math.hypot(a, b, .92), dy = b / l, dz = .92 / l; return [a / l, (dy + dz) * .707, (dz - dy) * .707]; }, sunD = sunUp > .2 ? dir(sx, sy) : dir(mx, my), low = Math.exp(-Math.max(s.elev, 0) / 9), box = this.txBox, edge = 1 - (this.edge ?? 9999) / this.ch;
    this.settled = clamp((this.settled || 0) + dt * (s.snow > .1 ? s.snow * .09 : -.25)); if (this.snap && s.snow > .1) this.settled = .9;
    const veil = (1 - sstep(.72, 1, s.cloud)) * (1 - s.fog * .85) * (1 - s.storm);
    let fl = 0, bolt = 0; if (this.flash) { const f = this.flash; f.t += dt; const i = Math.floor(f.t / .07); fl = i < 5 ? f.p[i] : Math.max(0, .35 - (f.t - .35) * .7); bolt = f.near > .35 ? (i < 5 ? f.p[i] : Math.max(0, .4 - (f.t - .35) * 2)) : 0; if (f.t > 1) this.flash = null; if (calm) { fl *= .18; bolt = 0; } }
    gl.disable(gl.BLEND);
    // clouds
    const every = this.q < .6 ? 2 : 1;
    if (this.frame % every === 0 || this.fresh) { this.use(this.P.cloud, { uN: this.N, uPrev: this.ca, uAsp: asp, uCloud: s.cloud, uStorm: Math.max(s.storm, s.rain * .5), uFrame: this.frame % 64, uMix: this.fresh ? 1 : clamp(.09 + moved * .5, .09, .5), uSeed: this.seed, uDrift: this.drift, uSunD: sunD, uLit: pal.lit, uShade: pal.shade, uHor: pal.hor }); this.full(this.cb.fb, this.cb.w, this.cb.h);[this.ca, this.cb] = [this.cb, this.ca]; this.fresh = 0; }
    // scene
    this.use(this.P.scene, { uN: this.N, uC: this.ca, uTx: this.tx ? { tex: this.tx } : this.ca, uTxA: this.tx && box ? 1 - sstep(.25, .9, s.blur) : 0, uTxR: box ? [box.x / this.cw, 1 - (box.y + box.h) / this.ch, box.w / this.cw, box.h / this.ch] : [0, 0, 1, 1], uAsp: asp, uT: this.time, uNight: night, uRain: s.rain, uSnow: s.snow, uFog: s.fog, uWind: s.wind, uFlash: fl, uBoltOn: bolt, uBolt: [this.flash?.x ?? .5, this.flash?.seed ?? 0], uHaze: s.haze, uPhase: s.phase, uSunOn: sunUp * veil, uMoonOn: s.moon * night * veil, uDay: pal.day, uCloud: s.cloud, uSlant: s.wind * .3, uFall: this.fall, uLow: low, uEdge: edge, uEdgeW: (this.cardW ?? this.cw) / 2 / this.cw, uEdgeOn: 1 - sstep(.0, .12, s.blur), uDrifted: this.settled, uSun: [sx, sy], uMoon: [mx, my], uZen: pal.zen, uMid: pal.mid, uHor: pal.hor, uLit: pal.lit, uShade: pal.shade, uSunC: pal.sun });
    this.full(this.scene.fb, this.scene.w, this.scene.h); gl.bindTexture(gl.TEXTURE_2D, this.scene.tex); gl.generateMipmap(gl.TEXTURE_2D);
    // glass
    let wip = -9; if (s.glass > .02) {
      if (this.wipeOn && s.rain > .03) { const ph = (this.time % 3.2) / 1.5; if (ph < 1) { wip = -1.15 * Math.cos(ph * Math.PI * 2); for (let r = .28; r < 1.2; r += .035) { const x = (Math.sin(wip) * r / asp + .5) * this.cw, y = (1 - (Math.cos(wip) * r - .12)) * this.ch; this.wipes.push([x, y, 26]); } const a = wip, cw = this.cw, ch = this.ch; this.drops = this.drops.filter(d => { const px = (d.x / cw - .5) * asp, py = 1 - d.y / ch + .12; return Math.abs(Math.atan2(px, py) - a) * Math.hypot(px, py) > .03; }); } }
      this.simulate(Math.min(dt, .05));
      if (this.frame % 5 === 0) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); this.use(this.P.fade, {}); this.full(this.wt.fb, this.wt.w, this.wt.h); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); }
      this.quads(this.wipes.map(w => [w[0], w[1], w[2], w[2], 0, 0]), this.P.wipe, this.wt, () => { gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); }); this.wipes.length = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.dt.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      this.quads(this.drops.map(d => [d.x, d.y, d.r, d.r * 1.12, Math.min(d.v * .05, d.r * 1.1), d.s]), this.P.drop, this.dt, () => gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA));
    } else this.wipes.length = 0;
    this.use(this.P.final, { uS: this.scene, uD: this.dt, uW: this.wt, uGlass: s.glass, uMist: s.mist, uBlur: s.blur, uT: this.time, uAsp: asp, uWiper: wip, uNight: night, uCard: [(this.cardW ?? this.cw) / 2, this.edge ?? 9999, 26, 0].map(x => x * this.W / this.cw), uCardOn: 1, uR: [this.W, this.H] }); this.full(null, this.W, this.H);
    // adaptive resolution keeps it smooth on slower phones
    if (!this.lock && dt < .2) { this.ms = mix(this.ms, dt * 1000, .04); if (this.frame % 90 === 0) { if (this.ms > 24 && this.q > .4) { this.q = Math.max(.4, this.q - .12); this.calmDown = 1; } else if (this.ms < 17.5 && this.q < .8 && !this.calmDown) this.q += .05; } }
  }
  snapshot() { this.render(0.0001); const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; c.getContext('2d').drawImage(this.c, 0, 0); return c; }
}
export { clamp, mix, sstep };
