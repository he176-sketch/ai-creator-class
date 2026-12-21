'use strict'
// No third-party dependencies or network. Never merges into a different skill.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),cp=require('node:child_process')
const root=path.resolve(__dirname,'..'),src=path.join(root,'skills','study-coach'),coachSrc=path.join(root,'coach-app')
const join=path.join,hash=f=>{
 const data=/\.(jpg|jpeg|webp|mp4|png|pdf|pptx)$/i.test(f)?fs.readFileSync(f):fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
 return crypto.createHash('sha256').update(data).digest('hex')
}
const list=(base,dir='')=>fs.readdirSync(join(base,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
 if(['.DS_Store','__pycache__','Thumbs.db'].includes(e.name)||e.name.endsWith('.pyc'))return []
 if(e.isSymbolicLink())throw Error('请检查文件夹中的链接 '+e.name)
 const n=join(dir,e.name);return e.isDirectory()?list(base,n):[n]
})
const listCoach=()=>{
 const rels=list(coachSrc)
 return rels.filter(r=>{
  const norm=r.replace(/\\/g,'/')
  if(norm.startsWith('data/')&&norm!=='data/.gitignore')return false
  if(norm==='test.cjs')return false
  return true
 })
}
function check(){
 const must=[
  'index.html','studio/class.html','studio/release.html','studio/gallery.html','studio/coach.html','studio/student.html',
  'skills/study-coach/SKILL.md','skills/study-coach/LICENSE','skills/study-coach/NOTICE','skills/study-coach/references/example.json','skills/study-coach/references/math_knowledge.md','skills/study-coach/scripts/check_sheet.py',
  'coach-app/core/server.cjs','coach-app/core/app.html','coach-app/core/app.css','coach-app/core/app.js','coach-app/core/math.cjs','coach-app/core/prompts.cjs','coach-app/core/demo-data.cjs','coach-app/core/store.cjs',
  'coach-app/core/schemas/diagnose.schema.json','coach-app/core/schemas/practice.schema.json','coach-app/core/schemas/grade.schema.json',
  'coach-app/theme/persona.json','coach-app/theme/theme.css','coach-app/theme/hero.jpg','coach-app/theme/defaults/persona.json','coach-app/theme/defaults/theme.css','coach-app/theme/defaults/hero.jpg',
  'coach-app/启动学习伙伴-Mac.command','coach-app/启动学习伙伴-Windows.cmd','coach-app/INSTALL.md','coach-app/data/.gitignore',
  'tools/student-agents.md',
  'materials/demo.mp4','materials/hero.jpg','materials/game.mp4','materials/transition.mp4','materials/brief.json','materials/six.json','materials/questions.json','materials/play.html','materials/easy.html','materials/AI创作课_课前使用注意事项.pdf','materials/教师逐页带课指南.pdf','materials/AI创作课_课堂投屏与教师备注.pptx'
 ]
 for(const f of must){let p=join(root,f);if(!fs.existsSync(p)||!fs.statSync(p).size)throw Error('缺少 '+f+'，请先完整解压下载包。');if(f.endsWith('.json'))JSON.parse(fs.readFileSync(p,'utf8'))}
 if(fs.statSync(join(root,'materials','demo.mp4')).size<1000000)throw Error('请下载完整样片')
 const manifest=join(root,'tools','files.json')
 if(fs.existsSync(manifest))for(const [key,value] of Object.entries(JSON.parse(fs.readFileSync(manifest,'utf8')))){
  const f=path.resolve(root,key)
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||hash(f)!==value)throw Error('文件与发布版本不符，请用重新解压的副本核对 '+key)
 }
 console.log('教师指南、课前清单、PowerPoint、交互投屏、样片、纯数学学习伙伴 GUI 和发布台文件检查通过。')
}
function desktop(home){
 if(process.platform==='win32')try{
  const str=cp.execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;[Environment]::GetFolderPath("Desktop")'],{encoding:'utf8',windowsHide:true}).trim()
  if(str&&path.isAbsolute(str)&&fs.existsSync(str))return str
 }catch{}
 return join(home,'Desktop')
}
function copyUnique(files,dest){
 for(let n=1;n<101;n++){
  const here=n===1?dest:dest+'-'+n
  if(fs.existsSync(here)){
   if(fs.lstatSync(here).isSymbolicLink())continue
   if(files.every(([a,b])=>fs.existsSync(join(here,b))&&fs.lstatSync(join(here,b)).isFile()&&hash(a)===hash(join(here,b)))&&fs.existsSync(join(here,'我的游戏'))&&fs.readdirSync(join(here,'我的游戏')).length===0&&fs.existsSync(join(here,'我的作品'))&&fs.readdirSync(join(here,'我的作品')).length===0)return here
   continue
  }
  fs.mkdirSync(here,{recursive:true})
  for(const name of ['我的游戏','我的作品'])fs.mkdirSync(join(here,name))
  for(const [a,b] of files){
   const p=join(here,b)
   fs.mkdirSync(path.dirname(p),{recursive:true})
   fs.copyFileSync(a,p,fs.constants.COPYFILE_EXCL)
   if(b.endsWith('.command')){try{fs.chmodSync(p,0o755)}catch{}}
  }
  return here
 }
 throw Error('桌面已有多个同名目录，请使用新目录。')
}
const AGENTS_START='<!-- ai-creator-class:start -->',AGENTS_END='<!-- ai-creator-class:end -->'
function syncAgentsFile(filePath,blockText){
 if(fs.existsSync(filePath)&&fs.lstatSync(filePath).isSymbolicLink())throw Error('请检查规则文件链接 '+filePath)
 const block=String(blockText||'').trim()
 if(!block.includes(AGENTS_START)||!block.includes(AGENTS_END))throw Error('学生机规则模板缺少标记')
 fs.mkdirSync(path.dirname(filePath),{recursive:true})
 if(!fs.existsSync(filePath)){
  fs.writeFileSync(filePath,block+'\n','utf8')
  return 'created'
 }
 const oldText=fs.readFileSync(filePath,'utf8')
 const startIdx=oldText.indexOf(AGENTS_START),endIdx=oldText.indexOf(AGENTS_END)
 let nextText
 if(startIdx!==-1&&endIdx!==-1&&startIdx<endIdx){
  nextText=oldText.slice(0,startIdx)+block+oldText.slice(endIdx+AGENTS_END.length)
 }else{
  nextText=(oldText.trimEnd()?oldText.trimEnd()+'\n\n':'')+block+'\n'
 }
 if(nextText===oldText)return 'unchanged'
 fs.writeFileSync(filePath,nextText,'utf8')
 return 'updated'
}
function install({home=os.homedir(),desk,mode='both'}={}){
 const dirs=[]
 if(mode!=='workbuddy')dirs.push(join(home,'.codex','skills','study-coach'))
 if(mode!=='codex')dirs.push(join(home,'.workbuddy','skills','study-coach'))
 const skillFiles=list(src)
 for(const dest of dirs)if(fs.existsSync(dest)){
  if(fs.lstatSync(dest).isSymbolicLink()||!fs.statSync(dest).isDirectory()||!skillFiles.every(f=>fs.existsSync(join(dest,f))&&fs.lstatSync(join(dest,f)).isFile()&&hash(join(dest,f))===hash(join(src,f))))throw Error('已存在不同版本，本次未覆盖。请在 Codex 中核对：'+dest)
 }
 for(const dest of dirs){
  if(!fs.existsSync(dest)){
   fs.mkdirSync(path.dirname(dest),{recursive:true})
   const stage=fs.mkdtempSync(join(path.dirname(dest),'.stage-'))
   for(const f of skillFiles){fs.mkdirSync(path.dirname(join(stage,f)),{recursive:true});fs.copyFileSync(join(src,f),join(stage,f))}
   fs.renameSync(stage,dest)
  }
  console.log('已核对技能目录 '+dest)
 }
 const agentsBlock=fs.readFileSync(join(root,'tools','student-agents.md'),'utf8')
 if(mode!=='workbuddy'){
  const p=join(home,'.codex','AGENTS.md')
  syncAgentsFile(p,agentsBlock)
  console.log('已同步创作规则 '+p)
 }
 if(mode!=='codex'){
  const p=join(home,'.workbuddy','AGENTS.md')
  syncAgentsFile(p,agentsBlock)
  console.log('已同步创作规则 '+p)
 }
 const legacyFiles=[
  ['tools/student-agents.md','AGENTS.md'],
  ['studio/student.html','双击开始.html'],
  ['studio/coach.html','课堂工具/coach.html'],
  ['studio/release.html','课堂工具/release.html'],
  ['skills/study-coach/references/example.json','课堂工具/example.json']
 ].map(([a,b])=>[join(root,a),b])
 const coachFiles=listCoach().map(rel=>[join(coachSrc,rel),join('我的学习伙伴',rel)])
 const out=copyUnique([...legacyFiles,...coachFiles],join(desk||desktop(home),'AI创作课'))
 console.log('请在 Codex 中打开空目录 '+join(out,'我的游戏'))
 console.log('启动新版纯数学学习伙伴 GUI（直连 Codex 订阅）：')
 console.log('  Mac：双击 '+join(out,'我的学习伙伴','启动学习伙伴-Mac.command'))
 console.log('  Windows：双击 '+join(out,'我的学习伙伴','启动学习伙伴-Windows.cmd'))
 console.log('如需把学生作品脱敏导出上传 Git，请运行：node tools/export-student.cjs --source "'+out+'" --out "<导出目录>"')
 console.log('重新打开宿主后，请在技能列表里核对 study-coach。文件就位不能证明软件已加载或账号已登录。')
 return out
}
module.exports={check,install,list,listCoach,hash,syncAgentsFile}
if(require.main===module)try{
 const [cmd='check',mode='both']=process.argv.slice(2)
 if(!['student','check'].includes(cmd)||!['workbuddy','codex','both'].includes(mode))throw Error('用法 node tools/setup.cjs check 或 node tools/setup.cjs student [both|codex|workbuddy]')
 check();if(cmd==='student')install({mode})
}catch(e){console.error('请检查。'+e.message);process.exitCode=1}
