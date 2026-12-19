import {Vector3, OrthographicCamera, Color} from './node_modules/three/build/three.module.js'
import {critical} from './world.js'

const colors = {red:'#ff6864',yellow:'#ffc264',blue:'#70cbff',green:'#57ffc5'}
const tone = n=>n.beds?'green':critical(n)?'red':n.risk>=40?'yellow':'blue'
const point = (x,y,z)=>new Vector3(x,y,z)
function height(x,z) {
  const ridge = Math.exp(-((x+1)**2/7+(z-1.5)**2/1.2)) +
    Math.exp(-((x-2.8)**2/2+(z+2)**2/3)) + Math.exp(-((x+5.5)**2/2+(z+1.6)**2))
  const north=Math.abs(z+4.58+.28*Math.sin(x*1.7))
  const flank=Math.abs(Math.abs(x)-6.23+.22*Math.sin(z*3))
  const crest=Math.max(
    Math.max(0,1-north*.85)*(1.52+.55*Math.cos(x*2.6)+.3*Math.sin(x*5.7)),
    Math.max(0,1-flank*.8)*(1.28+.46*Math.cos(z*2+x)+.25*Math.sin(z*5)),
    Math.max(0,1-Math.abs(z-4.75))*(.44+.22*Math.cos(x*4)))
  const folds=.16*Math.sin(8*x+4*z)+.09*Math.cos(12*z-5*x)+.06*Math.sin(19*x+z)
  return .06+crest*(1+folds)+ridge*(.52+folds)+.035*Math.sin(x*3)*Math.cos(z*2)
}

// Cache the projected landscape between camera changes so the animation also runs on CPU-only laptops.
export function createMap(select) {
  const host = document.querySelector('#scene')
  const canvas = document.createElement('canvas')
  const terrain = document.createElement('canvas')
  const effects=document.createElement('canvas')
  effects.className='effects'
  const fx=effects.getContext('2d')
  host.append(canvas,effects)
  const ctx = canvas.getContext('2d')
  const bg = terrain.getContext('2d')
  const camera = new OrthographicCamera(-1,1,1,-1,.1,100)
  let yaw=0, pitch=.75, zoom=1, width, screenHeight, world, trips, pins=[], selected
  let sites=[], mission
  function project(p) {
    const v = p.clone().project(camera)
    return [(v.x+1)*width/2,(1-v.y)*screenHeight/2,v.z]
  }
  function path(c,points,color,stroke=0) {
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    if (stroke) {
      c.lineWidth=stroke
      c.strokeStyle=color
      c.stroke()
    } else {
      c.fillStyle=color
      c.fill()
    }
  }
  function landscape() {
    bg.clearRect(0,0,width,screenHeight)
    for(let i=-30;i<=30;i++) {
      path(bg,[project(point(i,-.5,-30)),project(point(i,-.5,30))],'#34607145',1)
      path(bg,[project(point(-30,-.5,i)),project(point(30,-.5,i))],'#34607145',1)
    }
    const faces=[]
    const step=.13
    const sun=point(-.65,1,-.5).normalize()
    const trees=[]
    const valley=new Color('#12343d'),meadow=new Color('#368179')
    const rock=new Color('#657e94'),snow=new Color('#edfcff')
    function face(a,b,c) {
      const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      const light=Math.max(0,normal.dot(sun))
      const elevation=(a.y+b.y+c.y)/3
      const color=valley.clone().lerp(meadow,Math.min(.82,elevation+.23))
      color.lerp(rock,Math.min(1,Math.max(0,(elevation-.34)*2.5)))
      const snowline=.99+.15*Math.sin(a.x*8+a.z*3)-.23*normal.y
      color.lerp(snow,Math.max(0,Math.min(1,(elevation-snowline)*4)))
      color.multiplyScalar(.22+light*.88)
      const pts=[a,b,c].map(project)
      faces.push({pts,color:color.getStyle(),depth:pts.reduce((s,p)=>s+p[2],0)})
    }
    const grid=new Map()
    function vertex(i,j) {
      const key=i*100+j
      if(!grid.has(key)) {
        const x=step*(i+.2*Math.sin(i*7+j*9))
        const z=step*(j+.2*Math.cos(i*5-j*7))
        const y=height(x,z)
        grid.set(key,point(x,y,z))
        if(y>.24 && y<.57 && Math.sin(i*29+j*91)>.24) trees.push(project(grid.get(key)))
      }
      return grid.get(key)
    }
    for(let i=-57;i<57;i++) for(let j=-45;j<45;j++) {
      const x=i*step,z=j*step
      if ((x/7.2)**2+(z/5.4)**2>1.09+.065*Math.sin(x*3+z)+.04*Math.cos(5*z-x)) continue
      const a=vertex(i,j),b=vertex(i,j+1),c=vertex(i+1,j+1),d=vertex(i+1,j)
      face(a,b,c)
      face(a,c,d)
    }
    faces.sort((a,b)=>b.depth-a.depth)
    for(const {pts} of faces) {
      const edge=[...pts,pts[0]]
      path(bg,edge.map(([x,y])=>[x,y+11]),'#112c38')
    }
    for(const {pts,color} of faces) {
      path(bg,pts,color)
      path(bg,[...pts,pts[0]],color,.7)
    }
    const size=Math.max(2,Math.min(width/16,screenHeight/12)*zoom*.065)
    for(const [x,y] of trees.sort((a,b)=>b[2]-a[2])) {
      const tip=[x,y-size*2.7]
      path(bg,[[x-size,y],tip,[x,y]],'#378178')
      path(bg,[[x,y],tip,[x+size,y]],'#092d34')
    }
  }
  function cityBlocks() {
    let seed=79
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    const towers=[]
    world.nodes.forEach((node,id)=>{
      const extent=id===0?5:3
      for(let i=-extent;i<=extent;i++) for(let j=-extent;j<=extent;j++) {
        const x=node.x+i*.21,z=node.z+j*.21
        if(i*i+j*j>extent*extent || random()<.18) continue
        const onRoad=world.roads.some(({a,b})=>{
          const p=world.nodes[a],q=world.nodes[b]
          const dx=q.x-p.x,dz=q.z-p.z
          const t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz)))
          return Math.hypot(x-p.x-t*dx,z-p.z-t*dz)<.17
        })
        if(onRoad) continue
        const y=height(x,z)
        const damaged=critical(node) && (i+j)%3===0
        const h=damaged?.045:.09+random()**2*(id===0?1.25:node.beds?.36:.65)
        towers.push({x,z,y,h,damaged,depth:project(point(x,y,z))[2]})
      }
    })
    towers.sort((a,b)=>b.depth-a.depth)
    for(const {x,z,y,h,damaged} of towers) {
      const corners=[[-1,-1],[-1,1],[1,1],[1,-1]]
      const floor=level=>corners.map(([u,v])=>project(point(x+u*.077,level,z+v*.077)))
      const top=floor(y+h),base=floor(y-.07)
      for(let i=0;i<4;i++) {
        const j=(i+1)%4
        if(base[i][2]+base[j][2]>base[(i+2)%4][2]+base[(j+2)%4][2]) continue
        path(bg,[base[i],base[j],top[j],top[i]],i%2?'#122430':'#09141d')
        const floors=Math.round(h/.075)
        for(let k=1;k<floors;k++) {
          if(random()<.35) continue
          const dy=(base[i][1]-top[i][1])*k/floors
          const x1=top[i][0],x2=top[j][0]
          path(bg,[[x1*.8+x2*.2,top[i][1]+dy],[x2*.8+x1*.2,top[j][1]+dy]],random()<.6?'#ffcc80':'#8adfff',1)
        }
      }
      path(bg,top,damaged?'#fa5726':'#698899')
      if(h>.8) {
        const [u,v]=project(point(x,y+h,z))
        bg.fillStyle='#ff5b4b'
        bg.fillRect(u-1,v-4,2,3)
      }
    }
  }
  function redraw() {
    if(!world || !width) return
    const scale=Math.min(width/16,screenHeight/12)*zoom
    const right=width/(2*scale),top=screenHeight/(2*scale)
    Object.assign(camera,{left:-right,right,top,bottom:-top})
    camera.position.set(Math.sin(yaw)*Math.cos(pitch)*25,Math.sin(pitch)*25,Math.cos(yaw)*Math.cos(pitch)*25)
    camera.lookAt(0,0,0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    landscape()
    sites=world.nodes.map(({x,z})=>project(point(x,height(x,z)+.08,z)))
    cityBlocks()
    for(const {a,b,closed} of world.roads) {
      const trip=trips.find(t=>t.path.some((id,i)=>id===a && t.path[i+1]===b || id===b && t.path[i+1]===a))
      const reverse=trip && trip.path.indexOf(a)>trip.path.indexOf(b)
      const ends=reverse?[sites[b],sites[a]]:[sites[a],sites[b]]
      const roadWidth=Math.max(5,scale*.17)
      path(bg,ends,'#758793',roadWidth+2)
      path(bg,ends,'#111b25',roadWidth)
      bg.setLineDash([4,5])
      path(bg,ends,'#e1e7e8aa',1)
      bg.setLineDash([])
      if(closed) bg.setLineDash([5,5])
      if(closed || trip) path(bg,ends,closed?'#ff6864':'#49e8ff',2)
      bg.setLineDash([])

      if(closed) {
        bg.fillStyle='#ff6864'
        bg.font='bold 22px sans-serif'
        bg.fillText('×',(ends[0][0]+ends[1][0])/2-6,(ends[0][1]+ends[1][1])/2+6)
      }
    }
    sites.forEach(([x,y],i)=>{
      const n=world.nodes[i],color=colors[tone(n)]
      const radius=critical(n) && n.people?54:28
      const glow=bg.createRadialGradient(x,y,0,x,y,radius)
      glow.addColorStop(0,color+'aa')
      glow.addColorStop(1,color+'00')
      bg.fillStyle=glow
      bg.fillRect(x-radius,y-radius,2*radius,2*radius)
      for(const r of [8,15,23]) {
        bg.beginPath()
        bg.ellipse(x,y,r,r*Math.sin(pitch),0,0,Math.PI*2)
        bg.strokeStyle=color+(r===23?'66':'ce')
        bg.lineWidth=1.4
        bg.stroke()
      }
      path(bg,[[x,y],[x,y-24]],color,2)
      bg.fillStyle=color
      bg.beginPath()
      bg.arc(x,y,5,0,Math.PI*2)
      bg.fill()
      const pin=pins[i]
      pin.className='pin '+tone(n)+(selected===i?' active':'')
      pin.style.left=x+'px'
      pin.style.top=(y-21)+'px'
    })
  }
  function destruction(x,y,time,index) {
    const clock=time/1000+index*1.7
    const phase=clock%4
    ctx.save()
    ctx.translate(x,y)
    if(phase<.55) {
      const progress=phase/.55
      const dx=index%2?90:-90
      path(ctx,[[dx*(1-progress),-180*(1-progress)],[dx*(1.16-progress),-180*(1.16-progress)]],'#ff5324',5)
      path(ctx,[[dx*(1-progress),-180*(1-progress)],[dx*(1.1-progress),-180*(1.1-progress)]],'#fff4a3',2)
    } else if(phase<1.25) {
      const r=(phase-.55)*54
      ctx.globalAlpha=1-r/38
      ctx.beginPath()
      ctx.ellipse(0,0,r,r*.6,0,0,Math.PI*2)
      ctx.strokeStyle='#ffab57'
      ctx.lineWidth=3
      ctx.stroke()
    }
    for(let j=0;j<18;j++) {
      const age=(clock*.6+j*.31)%1
      const dx=(j%3-1)*12+Math.sin(age*6+j)*4+age*9
      ctx.globalAlpha=(1-age)*.88
      ctx.beginPath()
      ctx.arc(dx,-age*38,3+age*6,0,Math.PI*2)
      ctx.fillStyle=age>.34?'#241e24':age>.15?'#ff4615':'#ffe06b'
      ctx.fill()
    }
    ctx.restore()
  }
  function drawHero(hero,time) {
    const [x,y]=sites[hero.base]
    const [u,v]=sites[hero.zone]
    const t=hero.flight?Math.max(0,Math.min(1,(time-hero.flight)/1800)):1
    const endX=u+(u>width/2?-24:24)
    const endY=v+12
    const position=p=>[x+(endX-x)*p,y+(endY-y)*p-Math.sin(Math.PI*p)*Math.min(86,width*.12)]
    fx.save()
    if(t<1) {
      fx.shadowColor='#69efff'
      fx.shadowBlur=8
      for(let i=1;i<=20;i++) {
        const p=t-i*.014
        if(p<0) break
        fx.globalAlpha=1-i/21
        path(fx,[position(p),position(p+.014)],'#88faff',3)
      }
    }
    fx.globalAlpha=1
    fx.translate(...position(t))
    fx.shadowBlur=8
    fx.shadowColor='#0ddfff'
    fx.beginPath()
    fx.arc(0,0,15,0,2*Math.PI)
    fx.fillStyle='#d6f7ff'
    fx.fill()
    fx.strokeStyle='#7afcff'
    fx.lineWidth=1.5
    fx.stroke()
    fx.shadowBlur=0
    fx.textAlign='center'
    fx.textBaseline='middle'
    fx.fillStyle='white'
    fx.font='19px "Segoe UI Emoji",sans-serif'
    fx.fillText(hero.name.split(' ')[0],0,1)
    if(hero.rescued) {
      fx.font='bold 12px Consolas, monospace'
      fx.strokeStyle='#07101b'
      fx.lineWidth=4
      const label=hero.rescued.toLocaleString('en-US')
      fx.strokeText(label,0,23)
      fx.fillText(label,0,23)
    }
    fx.restore()
  }

  function incursion(x,y,age) {
    const merge=Math.min(1,age/2.4)
    const burst=Math.max(0,age-2.4)
    fx.save()
    fx.translate(x,y)
    fx.scale(Math.min(1,width/650),Math.min(1,width/650))
    fx.globalAlpha=Math.min(1,age*3,(5-age)/1.4)
    const opacity=fx.globalAlpha
    fx.translate(0,-85+merge*85)
    fx.shadowBlur=15
    fx.shadowColor='#bf50ff'
    for(let i=0;i<4;i++) {
      fx.beginPath()
      fx.ellipse(0,0,50+i*5+burst*47,22+i*4+burst*30,age*.85+i*.12,0,Math.PI*2)
      fx.strokeStyle=i%2?'#9851ff':'#ff8ccc'
      fx.lineWidth=1.8
      fx.stroke()
    }
    if(!burst) {
      for(const side of [-1,1]) {
        fx.save()
        fx.translate(side*(1-merge)*60,side*(1-merge)*16)
        const globe=fx.createRadialGradient(-9,-11,1,0,0,32)
        globe.addColorStop(0,'#fff')
        globe.addColorStop(.25,side>0?'#ff885b':'#69deff')
        globe.addColorStop(.88,side>0?'#540f3e':'#19135b')
        globe.addColorStop(1,'#f6adff')
        fx.beginPath()
        fx.arc(0,0,32,0,Math.PI*2)
        fx.fillStyle=globe
        fx.fill()
        fx.clip()
        fx.shadowBlur=0
        for(let j=0;j<24;j++) {
          fx.beginPath()
          fx.ellipse(28*Math.sin(j*7+age*side),27*Math.cos(j*4),9,3,j*.5,0,Math.PI*2)
          fx.fillStyle='#230d404d'
          fx.fill()
        }
        fx.restore()
      }
    }
    for(let j=0;j<12;j++) {
      const ray=[]
      for(let k=0;k<8;k++) {
        const r=k*(6+burst*4)+burst*20
        const angle=j*.524+.14*Math.sin(j+k*7+age*13)
        ray.push([r*Math.cos(angle),r*Math.sin(angle)])
      }
      path(fx,ray,'#f8ccff',1.5)
    }
    if(burst) {
      fx.globalAlpha=opacity*Math.exp(-burst*2)
      fx.beginPath()
      fx.arc(0,0,35+burst*55,0,Math.PI*2)
      fx.fillStyle='#ffdaff'
      fx.fill()
    }
    fx.restore()
  }

  function frame(time) {
    ctx.clearRect(0,0,width,screenHeight)
    ctx.drawImage(terrain,0,0,width,screenHeight)
    sites.forEach(([x,y],i)=>{
      if(critical(world.nodes[i])) destruction(x,y,time,i)
    })
    if(mission) for(const group of mission.groups) {
      if(!group.departed || group.arrived) continue
      let t=(mission.elapsed-group.start)*(group.speed ?? 1)
      for(const {a,b,time:duration} of group.legs) {
        if(t>duration) {
          t-=duration
          continue
        }
        const [x,y]=sites[a],[u,v]=sites[b]
        const stride=Math.sin((mission.elapsed+group.start)*13)*2.5
        ctx.save()
        ctx.translate(x+(u-x)*t/duration,y+(v-y)*t/duration)
        const size=Math.max(.85,Math.min(width/900,1.25)*zoom)
        ctx.scale(size,size)
        ctx.shadowColor='#000'
        ctx.shadowBlur=3
        ctx.lineCap='round'
        path(ctx,[[-stride,0],[0,-5],[stride,0]],'#f5faff',1.8)
        path(ctx,[[-stride,-6],[0,-10],[stride,-6]],'#ffe19b',2)
        path(ctx,[[0,-6],[0,-10]],'#ffb643',3.6)
        ctx.beginPath()
        ctx.arc(0,-13,2.2,0,Math.PI*2)
        ctx.fillStyle='#fff'
        ctx.fill()
        ctx.restore()
        break
      }
    }
    fx.clearRect(0,0,width,screenHeight)
    sites.forEach(([x,y],i)=>{
      const age=(time-world.nodes[i].incursion)/1000
      if(age>=0 && age<5) incursion(x,y,age)
    })
    if(sites.length) for(const hero of world.heroes) {
      if(hero.zone!==null) drawHero(hero,time)
    }
    requestAnimationFrame(frame)
  }
  new ResizeObserver(()=>{
    width=host.clientWidth
    screenHeight=host.clientHeight
    const pixel=Math.min(devicePixelRatio,2)
    for(const layer of [canvas,terrain,effects]) {
      layer.width=width*pixel
      layer.height=screenHeight*pixel
      layer.style.width=width+'px'
      layer.style.height=screenHeight+'px'
      layer.getContext('2d').scale(pixel,pixel)
    }
    redraw()
  }).observe(host)
  requestAnimationFrame(frame)
  let start
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    start={x:e.clientX,y:e.clientY,yaw,pitch}
  }
  canvas.onpointermove=e=>{
    if(!start) return
    yaw=start.yaw+(e.clientX-start.x)*.006
    pitch=Math.max(.45,Math.min(1.48,start.pitch+(e.clientY-start.y)*.006))
    redraw()
  }
  canvas.onlostpointercapture=()=>start=null
  function adjust(factor) {
    zoom=Math.max(.55,Math.min(2.3,zoom*factor))
    redraw()
  }
  canvas.onwheel=e=>{
    e.preventDefault()
    adjust(e.deltaY>0?.9:1.1)
  }
  document.querySelector('#plus').onclick=()=>adjust(1.15)
  document.querySelector('#minus').onclick=()=>adjust(.85)
  document.querySelector('#home').onclick=()=>{
    yaw=0
    pitch=.75
    zoom=1
    redraw()
  }
  return (data,routes,index,active,force=false)=>{
    pins.forEach((pin,i)=>{
      const n=data.nodes[i]
      pin.textContent=n.name+'\n'+(n.beds?n.beds-n.arrived:n.people).toLocaleString('en-US')
    })
    if(!force && active && active===mission && index===selected) return
    mission=active
    world=data
    trips=routes
    selected=index
    if (!pins.length) pins=world.nodes.map((n,i)=>{
      const button=document.createElement('button')
      button.textContent=n.name+'\n'+(n.unsafe?'UNSAFE':n.beds?n.beds-n.arrived:(n.people??0).toLocaleString('en-US'))
      button.onclick=()=>select(i)
      host.append(button)
      return button
    })
    redraw()
  }
}
