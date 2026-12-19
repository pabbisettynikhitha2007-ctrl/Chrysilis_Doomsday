import {Vector3, OrthographicCamera, Color} from './node_modules/three/build/three.module.js'
import {critical} from './world.js'

const colors = {red:'#ff6864',yellow:'#ffc264',blue:'#70cbff',green:'#bafa65'}
const tone = n=>n.beds?'green':critical(n)?'red':n.risk>=40?'yellow':'blue'
const point = (x,y,z)=>new Vector3(x,y,z)
function height(x,z) {
  const ridge = Math.exp(-((x+1)**2/7+(z-1.5)**2/1.2)) +
    Math.exp(-((x-2.8)**2/2+(z+2)**2/3)) + Math.exp(-((x+5.5)**2/2+(z+1.6)**2))
  return .15 + ridge*(.85+.22*Math.cos(6*x)+.16*Math.sin(8*z)) + .09*Math.sin(x*2+z)*Math.cos(z*3)
}

// Cache the projected landscape between camera changes so the animation also runs on CPU-only laptops.
export function createMap(select) {
  const host = document.querySelector('#scene')
  const canvas = document.createElement('canvas')
  const terrain = document.createElement('canvas')
  host.append(canvas)
  const ctx = canvas.getContext('2d')
  const bg = terrain.getContext('2d')
  const camera = new OrthographicCamera(-1,1,1,-1,.1,100)
  let yaw=0, pitch=.84, zoom=1, width, screenHeight, world, trips, pins=[], selected
  let lines=[]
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
    const step=.2
    const sun=point(-.65,1,-.5).normalize()
    function face(a,b,c) {
      const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      const light=Math.max(0,normal.dot(sun))
      const color=new Color('#102735').lerp(new Color('#53918a'),light*(.38+.43*a.y))
      const pts=[a,b,c].map(project)
      faces.push({pts,color:color.getStyle(),depth:pts.reduce((s,p)=>s+p[2],0)})
    }
    for(let i=-36;i<36;i++) for(let j=-28;j<28;j++) {
      const x=i*step,z=j*step
      if ((x/7.2)**2+(z/5.4)**2>1.09+.065*Math.sin(x*3+z)+.04*Math.cos(5*z-x)) continue
      const vertex=(u,v)=>point(u,height(u,v),v)
      const a=vertex(x,z),b=vertex(x,z+step),c=vertex(x+step,z+step),d=vertex(x+step,z)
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
      path(bg,[...pts,pts[0]],'#659e9b42',.7)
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
    const sites=world.nodes.map(({x,z})=>project(point(x,height(x,z)+.08,z)))
    lines=[]
    for(const {a,b,closed} of world.roads) {
      const trip=trips.find(t=>t.path.some((id,i)=>id===a && t.path[i+1]===b || id===b && t.path[i+1]===a))
      const reverse=trip && trip.path.indexOf(a)>trip.path.indexOf(b)
      const ends=reverse?[sites[b],sites[a]]:[sites[a],sites[b]]
      path(bg,ends,'#05151999',5)
      if(closed) bg.setLineDash([5,5])
      path(bg,ends,closed?'#ff6864':trip?'#bafa65':'#82b3bfaa',trip?2.5:1.5)
      bg.setLineDash([])
      if(trip) lines.push(ends)
      if(closed) {
        bg.fillStyle='#ff6864'
        bg.font='bold 22px sans-serif'
        bg.fillText('×',(ends[0][0]+ends[1][0])/2-6,(ends[0][1]+ends[1][1])/2+6)
      }
    }
    sites.forEach(([x,y],i)=>{
      const n=world.nodes[i],color=colors[tone(n)]
      const radius=critical(n) && n.people?46:25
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
  function frame(time) {
    ctx.clearRect(0,0,width,screenHeight)
    ctx.drawImage(terrain,0,0,width,screenHeight)
    for(const [[x,y],[u,v]] of lines) {
      const t=time/2000%1
      ctx.fillStyle='white'
      ctx.beginPath()
      ctx.arc(x+(u-x)*t,y+(v-y)*t,3,0,Math.PI*2)
      ctx.fill()
    }
    requestAnimationFrame(frame)
  }
  new ResizeObserver(()=>{
    width=host.clientWidth
    screenHeight=host.clientHeight
    const pixel=Math.min(devicePixelRatio,2)
    for(const layer of [canvas,terrain]) {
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
    pitch=.84
    zoom=1
    redraw()
  }
  return (data,routes,index)=>{
    world=data
    trips=routes
    selected=index
    if (!pins.length) pins=world.nodes.map((n,i)=>{
      const button=document.createElement('button')
      button.textContent=n.name
      button.onclick=()=>select(i)
      host.append(button)
      return button
    })
    redraw()
  }
}
