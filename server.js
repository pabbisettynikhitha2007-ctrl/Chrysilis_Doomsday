import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

const files = new Set(['index.html','style.css','app.js','map.js','world.js',
  'node_modules/three/build/three.module.js','node_modules/three/build/three.core.js'])
createServer(async (req,res)=>{
  const file = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html'
  if (!files.has(file)) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL(file,import.meta.url))
    const type = file.endsWith('.js')?'javascript':file.split('.').pop()
    res.writeHead(200,{'Content-Type':'text/'+type+'; charset=utf-8'}).end(data)
  } catch {
    res.writeHead(500).end('Run npm install and restart the demo.')
  }
}).listen(5174,'127.0.0.1',()=>console.log('Sanctuary at http://127.0.0.1:5174'))
