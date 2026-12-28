"""Regenerate the silent, self-contained guide from the repository root with Pillow, Noto Sans CJK and ffmpeg."""
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache
from math import sin,cos,pi,radians
import subprocess,sys
W,H,FPS=1000,740,20
ink='#10121c';panel='#202430';border='#3b4050';white='#fbf8fa';dim='#bdc4d6';rose='#ff93b1';wine='#a32c55';mint='#6fefce';sky='#81d4ff';gold='#ffce69'
script=[
('영상 열기','Google 로그인 후 Drive에서 열기를 누르세요.','휴대폰에 있는 영상은 기기 영상으로 여세요.'),
('선수 선택','선수 선택을 누르고 공격자의 몸통을 찍으세요.','관절 분석 시작 후 점선 부위를 확인하세요.'),
('스파이크 6단계','동작 시점 추천을 눌러 후보를 확인하세요.','한 프레임씩 옮기고 ＋로 시점을 고치세요.'),
('공과 타점','공 중심을 찍고 10프레임씩 추적하세요.','타격 장면에서 손과 공이 닿은 곳을 찍으세요.'),
('회전과 암스윙','골반과 어깨의 속도 정점을 비교하세요.','정점을 누르면 해당 장면으로 이동합니다.'),
('토스와 도약','세터 손에서 공이 떨어질 때 릴리스를 지정하세요.','공 정점과 도약의 시차를 확인하세요.'),
('저장과 성장 기록','원본 업로드와 분석 저장은 따로 선택하세요.','대시보드에서 A와 B에 열어 비교하세요.')]
def limit(v):return min(1,max(0,v))
def ease(v):
 v=limit(v);return v*v*(3-2*v)
def mix(a,b,t):return a+(b-a)*t
def rect(x,y,w,h,c=panel,b=None,r=18):d.rounded_rectangle((x,y,x+w,y+h),r,fill=c,outline=b,width=2)
def disk(x,y,r,c,b=None,k=2):d.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=b,width=k)
def path(points,col,w=4):d.line(points,fill=col,width=w,joint='curve')
@lru_cache(400)
def glyph(s,n,c):
 f=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',n,index=1)
 l,t,r,b=f.getbbox(s);im=Image.new('RGBA',(r-l+4,b-t+4));ImageDraw.Draw(im).text((2-l,2-t),s,font=f,fill=c);return im
def label(x,y,s,n=30,c=white,center=True):
 g=glyph(s,n,c);img.paste(g,(int(x-g.width/2 if center else x),int(y-g.height/2)),g)
def button(x,y,w,s,on=False,n=29):
 rect(x,y,w,70,wine if on else '#2b3040',rose if on else '#494e60',16);label(x+w/2,y+35,s,n)
def point(x,y,age):
 if 0<=age<.72:disk(x,y,13+age*62,None,mint,4)
 pts=[(0,0),(10,47),(21,36),(34,55),(44,49),(32,30),(49,29)]
 d.polygon([(x+i,y+j) for i,j in pts],fill=white,outline=ink,width=3)
def cursor(t,keys):
 x,y,z=keys[0][1],keys[0][2],-2
 for a,b in zip(keys,keys[1:]):
  if t<a[0]:break
  u=ease((t-b[0]+.8)/.8)
  x,y=mix(a[1],b[1],u),mix(a[2],b[2],u)
  z=b[0] if t>=b[0] else a[0]
 point(x,y,t-z)
def ball(x,y,r,a):
 disk(x,y,r,gold,white,3)
 for j in range(3):
  path([(x+r*u/20*cos(a+j*2*pi/3+.85*u/20),y+r*u/20*sin(a+j*2*pi/3+.85*u/20)) for u in range(21)],ink,max(2,int(r*.105)))
def court():
 for x in range(90,960,60):path([(x,195),(x,566)],'#292d3b',1)
 for y in range(210,580,45):path([(45,y),(955,y)],'#292d3b',1)
 path([(40,567),(960,567)],dim,3)
 for x in range(700,935,26):path([(x,345),(x,489)],'#484e61',2)
 for y in range(345,490,24):path([(700,y),(934,y)],'#484e61',2)
 path([(700,345),(934,345)],white,6);path([(705,251),(705,565)],rose,6)
def limb(p,angle,length):
 a=radians(angle);return (p[0]+length*cos(a),p[1]+length*sin(a))
def athlete(x,y,pose,tracked=True):
 # Forward kinematics in screen space. Hip, knee, shoulder and elbow rotations for six poses.
 keys=[(113,53,57,116,137,168,27,-4),(48,113,59,119,161,192,155,190),(93,86,119,70,-60,-95,-47,-72),(114,153,72,118,184,253,-53,-77),(107,131,73,102,-56,-64,55,112),(61,113,72,114,37,77,30,84)]
 k=min(4,int(pose));v=[mix(a,b,pose-k) for a,b in zip(keys[k],keys[k+1])]
 hip=(x,y);sh=(x+9,y-86);head=(x+14,y-118)
 def bone(a,b,w,c):
  path([a,b],c,w);disk(*a,w/2,c);disk(*b,w/2,c)
 def pair(p,i,r,col):
  m=limb(p,v[i],r);q=limb(m,v[i+1],r*.93);bone(p,m,22,col);bone(m,q,16,col);return [p,m,q]
 chains=[pair(hip,0,57,'#9f7184'),pair(hip,2,57,'#ecb19c'),pair((sh[0]+11,sh[1]),6,52,'#ad7d83')]
 for ch in chains[:2]:
  px,py=ch[-1];bone((px-3,py),(px+16,py),13,white)
 bone(hip,sh,43,wine);bone((x-5,y),(x+8,y+4),40,'#404862')
 disk(*head,22,'#efb69d');d.pieslice((x-10,y-143,x+35,y-100),145,347,fill='#393346')
 chains.append(pair(sh,4,54,'#ffcbaf'))
 if tracked:
  for j,ch in enumerate(chains+[[head,sh,hip]]):
   if j==2:
    for p,q in zip(ch,ch[1:]):
     for i in range(0,10,2):path([(mix(p[0],q[0],u/10),mix(p[1],q[1],u/10)) for u in [i,i+1]],gold,4)
   else:path(ch,sky,4)
   for a in ch:disk(*a,6,gold if j==2 else white,ink)
 return chains[-1][-1]
def frame(scene,t):
 global img,d
 img=Image.new('RGB',(W,H),ink);d=ImageDraw.Draw(img)
 name,a,b=script[scene];late=t>=5
 label(44,50,'VOLLEY   /   LAB',25,rose,False);label(335,50,name,32,white,False)
 label(899,50,'0'+str(scene+1)+'  /  07',25,dim)
 label(500,128,b if late else a,38 if scene!=5 else 36)
 rect(34,185,932,394,panel,border,24)
 if scene==0:
  rect(78,233,844,275,ink,border)
  label(120,291,'VOLLEY LAB',32,rose,False)
  button(595,255,285,'Google 로그인' if t<2 else '로그인됨',t<2)
  label(122,423,'배구 자세 분석',34,white,False)
  button(417,389,187,'＋ 기기 영상',late,26);button(625,389,255,'Drive에서 열기',2<=t<5,26)
  cursor(t,[(0,380,530),(1.8,752,298),(3.7,761,426),(6.7,518,428)])
 elif scene==1:
  court();x=447;athlete(x,451,2,t>6.5)
  button(70,251,212,'선수 선택',t<4)
  button(610,440,300,'관절 분석 시작',late)
  if 3<t<6.5:disk(450,403,32,None,mint,4)
  if t>6.5:label(770,274,'점선 · 가림 추정',26,gold)
  cursor(t,[(0,117,482),(1.3,196,286),(3.7,452,403),(6.4,756,476)])
 elif scene==2:
  court();u=ease(t/6)*5 if t<6 else 5-ease((t-6)/1.3)
  x=157+u*51;y=[463,488,444,398,397,484];j=min(4,int(u))
  hand=athlete(x,mix(y[j],y[j+1],u-j),u)
  ball(hand[0]+13,hand[1]-16,19,t) if 3.93<=u<=4.08 else None
  button(550,209,353,'동작 시점 추천',t<2)
  for i,s in enumerate(['도움닫기','발 디딤','도약','팔 당기기','타격','착지']):
   xx=548+195*(i%2);yy=301+84*(i//2);button(xx,yy,181,s+' ＋',round(u)==i,24)
  button(78,503,167,'‹  1 프레임',late,23)
  cursor(t,[(0,850,500),(1,771,240),(6.25,155,539),(8,704,498)])
 elif scene==3:
  court();u=ease((t-2)/2.5) if not late else 0
  hand=athlete(405,425,4);x,y=hand[0]+14,hand[1]-17
  for j in range(1,int(10*u)+1):disk(x+34*j,y+j*10+j*j*.65,5,sky)
  ball(x+340*u,y+165*u,23,t)
  if t>5.5:
   rect(77,225,287,215,ink,border);ball(223,304,58,.3);disk(181,349,11,mint,white,3);label(220,400,'접촉점 확대',25,mint)
   path([(361,306),hand],mint,2)
  button(57,477,270,'공 중심 찍기' if not late else '접촉점 찍기',True)
  if not late:button(568,477,360,'공만 10프레임 추적',t>=2)
  cursor(t,[(0,288,477),(.65,193,506),(1.6,x,y),(2.6,769,514),(5.7,197,520),(7.4,*hand)])
 elif scene==4:
  times=[.24,.44,.64,.86];colors=[sky,rose,gold,mint]
  for j in range(4):
   xx=72+j*218;label(xx+91,242,['골반','어깨','팔꿈치','손목'][j],31,colors[j])
   label(xx+91,292,['−300 ms','−220 ms','−140 ms','−52 ms'][j],25,dim)
   from math import exp
   points=[(106+i*7.9,516-163*exp(-((i/100-times[j])/.116)**2)) for i in range(int(100*limit(t/3))+1)]
   if len(points)>1:path(points,colors[j],6)
   if t>3:disk(106+790*times[j],353,9,colors[j],white)
  q=.24+.2*ease((t-4)/1.2)+.42*ease((t-6)/1.5)
  if t>=3:path([(106+790*q,326),(106+790*q,524)],white,2)
  label(500,549,'예시 수치  ·  타격 순간을 0 ms로 표시',24,dim)
  cursor(t,[(0,650,450),(3.8,295,353),(5.4,454,353),(7.5,786,353)])
 elif scene==5:
  def pos(u):return (116+755*u,259+620*(u-.57)**2)
  path([pos(i/100) for i in range(101)],'#484f60',5)
  u=ease((t-1)/5)
  if u>0:path([pos(i/100) for i in range(int(100*u)+1)],gold,5)
  for i,(at,s,col) in enumerate([(0,'릴리스',rose),(.45,'도약',sky),(.57,'공 정점',gold),(1,'타격',mint)]):
   x,y=pos(at)
   if u>=at:
    path([(x,y),(x,474)],col,3);disk(x,y,9,col);label(x,492 if i!=2 else 451,s,26,col)
  ball(*pos(u),21,t)
  if not late:button(70,238,240,'릴리스 지정',True);cursor(t,[(0,600,387),(1.1,191,277)])
  else:label(500,544,'예시   /   공 정점보다 80 ms 먼저 도약',26,sky)
 else:
  label(81,243,'MY DRIVE',27,rose,False)
  if not late:
   button(84,301,387,'원본 영상 업로드',t<2.5);button(519,301,382,'분석 저장',t>=2.5)
   for j,st in enumerate(['기기 영상 보관','측정값과 좌표 보관']):
    rect(90+436*j,419,365,10,'#434856')
    rect(90+436*j,419,max(10,365*ease((t-1.1-j*2)/1.4)),10,mint)
    label(273+436*j,478,st,28,dim)
   cursor(t,[(0,213,521),(1.1,263,341),(3.1,716,341)])
  else:
   button(451,209,456,'내 영상 · 성장 대시보드',True,27)
   for i in range(2):
    yy=319+109*i;rect(84,yy,826,94,ink);label(122,yy+45,['이전 스파이크','오늘 스파이크'][i],29,white,False)
    button(540,yy+11,151,'A 열기',i==0,25);button(719,yy+11,151,'B 열기',i==1,25)
   cursor(t,[(5,340,451),(5.9,666,246),(7.1,609,362),(8.5,788,469)])
 for i in range(7):
  x=42+132*i;rect(x,616,119,7,'#34394a',r=3)
  if i<=scene:rect(x,616,max(4,119*(t/10 if i==scene else 1)),7,rose,r=3)
 label(500,671,'화면 예시    /    단일 카메라 기반 추정',23,dim)
 return img
if __name__=='__main__':
 if len(sys.argv)>1:
  for i in range(7):frame(i,7.8).resize((500,370)).save('/tmp/lesson%d.png'%i)
 else:
  process=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1000x740','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-threads','4','-crf','21','-g','40','-movflags','+faststart','-an','guide.mp4'],stdin=subprocess.PIPE)
  for i in range(7):
   for j in range(10*FPS):process.stdin.write(frame(i,j/FPS).tobytes())
  process.stdin.close();sys.exit(process.wait())
