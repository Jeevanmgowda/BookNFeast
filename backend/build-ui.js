const path=require('path')
const fs=require('fs')
const dir=path.join(__dirname,'../frontend/js')
fs.mkdirSync(dir,{recursive:true})
fs.copyFileSync(path.join(path.dirname(require.resolve('chart.js')),'chart.umd.js'),path.join(dir,'chart.umd.js'))
require('esbuild').buildSync({
  entryPoints:[path.join(__dirname,'practice.js')],outfile:path.join(dir,'practice.bundle.js'),
  bundle:true,minify:true,platform:'browser',define:{'process.env.GROQ_API_KEY':'undefined','process.env.GROQ_MODEL':'undefined'}
})
