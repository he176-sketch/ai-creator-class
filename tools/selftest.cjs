'use strict'
// Tests use a temporary home and desktop. No host accounts, network or student work.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict'),vm=require('node:vm')
const {check,install,list,listCoach,hash,syncAgentsFile}=require('./setup.cjs')
const {exportStudent}=require('./export-student.cjs')
const source=(...names)=>path.join(__dirname,'..',...names)
check()
const html=fs.readFileSync(source('studio','release.html'),'utf8')
const code=html.slice(html.indexOf('const demo='),html.indexOf('const ctx='))
const {check:validate,template,fields}=vm.runInNewContext(code+';({check,template,fields})',{}, {timeout:1000})
const brief=JSON.parse(fs.readFileSync(source('materials','brief.json'),'utf8'))
assert.equal(Object.keys(fields).length,14)
for(const key of Object.keys(fields)){
 const test={...brief}
 delete test[key]
 assert.throws(()=>validate(test),e=>e.message.includes(fields[key][2]))
}
for(const patch of [{genre:'游戏'},{action:'很好玩'},{rule:brief.goal},{result:'保证提分'}])
 assert.throws(()=>validate({...brief,...patch}))
const examples=[
 ['竞速','电驴竞速游戏','双翼电驴','弯道蓄力加速','跑完两圈拿第一','飞过弯道会耗尽下一圈的电量'],
 ['配送','限时配送游戏','双翼电驴','穿过隧道收邮袋','送齐三个邮袋再冲线','掉一个邮袋就得绕回邮局'],
 ['风桥','推塔游戏','巡风剑客','把小兵吹到河对面','攻下对方高塔','送小兵过桥时剑客会留在岸边'],
 ['回声','搜打撤游戏','夜港侦察员','在仓库搜电池引开守卫','带着物资绕过首领进入绿框','电池只能让头盔放出两次假脚步'],
 ['星海','沙盒建造游戏','轨道船长','把浮岛连在一起','相连的岛屿亮起灯塔','移动一座岛就会重新分配电力']
]
const scripts=examples.map(([game,genre,player,action,goal,rule],i)=>{
 const item=validate({...brief,nick:'创作者'+(i+1),hero:'小星'+(i+1),game,genre,player,action,goal,rule})
 const scenes=template(item)
 assert.equal(scenes.length,7)
 for(const [j,keys] of [['nick','genre','game'],['player','action','goal'],['rule'],['hero','look'],['hero','topic','mistake','hint'],['practice','result'],['hero']].entries())
  for(const key of keys)assert(scenes[j].includes(item[key]),key)
 return scenes.join('')
})
assert(!scripts[0].includes('邮袋')&&!scripts[1].includes('拿第一'))
console.log('发布稿通过 14 项缺失检查和 5 个不同玩法的七段内容检查。')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ai-class-'))
const log=console.log
try{
 console.log=()=>{}
 for(const mode of ['both','codex','workbuddy']){
  const home=path.join(temp,mode),desk=path.join(home,'临时桌面'),run=()=>install({home,desk,mode})
  const entry=run()
  assert.equal(run(),entry)
  for(const name of ['我的游戏','我的作品'])assert.deepEqual(fs.readdirSync(path.join(entry,name)),[])
  for(const app of ['codex','workbuddy']){
   const dst=path.join(home,'.'+app,'skills','study-coach')
   assert.equal(fs.existsSync(dst),mode==='both'||mode===app)
   if(fs.existsSync(dst))for(const f of list(source('skills','study-coach')))
    assert.equal(hash(path.join(dst,f)),hash(source('skills','study-coach',f)))
   const ag=path.join(home,'.'+app,'AGENTS.md')
   assert.equal(fs.existsSync(ag),mode==='both'||mode===app)
   if(fs.existsSync(ag)){
    const txt=fs.readFileSync(ag,'utf8')
    assert.ok(txt.includes('<!-- ai-creator-class:start -->'))
    assert.ok(txt.includes('严禁先扫描目录'))
   }
  }
  assert.ok(fs.existsSync(path.join(entry,'AGENTS.md')))
  assert.equal(hash(path.join(entry,'AGENTS.md')),hash(source('tools','student-agents.md')))
  // 检查新版纯数学学习伙伴 GUI 部署
  for(const rel of listCoach()){
   const dst=path.join(entry,'我的学习伙伴',rel)
   assert.ok(fs.existsSync(dst),'缺少部署文件 '+rel)
   assert.equal(hash(dst),hash(source('coach-app',rel)))
  }
  assert.ok(!fs.existsSync(path.join(entry,'我的学习伙伴','data','records.json')))
  for(const name of ['coach.html','release.html'])assert.equal(hash(path.join(entry,'课堂工具',name)),hash(source('studio',name)))
  const saved=path.join(entry,'我的游戏','作品.html')
  fs.writeFileSync(saved,'保留')
  assert.notEqual(run(),entry)
  assert.equal(fs.readFileSync(saved,'utf8'),'保留')
  const existing=path.join(home,mode==='workbuddy'?'.workbuddy':'.codex','skills','study-coach','SKILL.md')
  fs.writeFileSync(existing,'本机已有技能')
  assert.throws(run,/未覆盖/)
  assert.equal(fs.readFileSync(existing,'utf8'),'本机已有技能')
 }

 // 检查 AGENTS.md 保留用户原有内容与幂等更新
 const customHome=path.join(temp,'agents-merge'),customAgents=path.join(customHome,'.codex','AGENTS.md')
 fs.mkdirSync(path.dirname(customAgents),{recursive:true})
 fs.writeFileSync(customAgents,'# 用户原有规则\n保持中文回答。\n','utf8')
 const block=fs.readFileSync(source('tools','student-agents.md'),'utf8')
 assert.equal(syncAgentsFile(customAgents,block),'updated')
 assert.equal(syncAgentsFile(customAgents,block),'unchanged')
 const merged=fs.readFileSync(customAgents,'utf8')
 assert.ok(merged.startsWith('# 用户原有规则\n保持中文回答。\n'))
 assert.equal(merged.split('<!-- ai-creator-class:start -->').length-1,1)
 assert.equal(merged.split('<!-- ai-creator-class:end -->').length-1,1)

 // 检查一键脱敏导出脚本的隐私防泄露断言
 const mockHome=path.join(temp,'export-home'),mockDesk=path.join(mockHome,'desk')
 const studentDir=install({home:mockHome,desk:mockDesk,mode:'codex'})
 fs.writeFileSync(path.join(studentDir,'我的游戏','index.html'),'<!doctype html><title>我的游戏</title>')
 const dataDir=path.join(studentDir,'我的学习伙伴','data')
 fs.mkdirSync(path.join(dataDir,'uploads'),{recursive:true})
 fs.writeFileSync(path.join(dataDir,'records.json'),'{"secret":"真实错题"}')
 fs.writeFileSync(path.join(dataDir,'uploads','exam.jpg'),'FAKE_EXAM_PHOTO')
 fs.writeFileSync(path.join(dataDir,'api.local.json'),'{"apiKey":"sk-secret"}')
 fs.writeFileSync(path.join(studentDir,'我的游戏','真实作答.json'),'{}')

 const exported=path.join(temp,'exported-repo')
 const expRes=exportStudent({source:studentDir,out:exported,nick:'小测试',game:'测试大冒险'})
 assert.equal(expRes.gameEntry,'game/index.html')
 assert.ok(fs.existsSync(path.join(exported,'index.html')))
 assert.ok(fs.existsSync(path.join(exported,'README.md')))
 assert.ok(fs.existsSync(path.join(exported,'study-coach','INSTALL.md')))
 assert.ok(fs.existsSync(path.join(exported,'study-coach','theme','persona.json')))
 assert.ok(fs.existsSync(path.join(exported,'study-coach','data','.gitignore')))
 assert.ok(!fs.existsSync(path.join(exported,'study-coach','data','records.json')))
 assert.ok(!fs.existsSync(path.join(exported,'study-coach','data','uploads','exam.jpg')))
 assert.ok(!fs.existsSync(path.join(exported,'study-coach','data','api.local.json')))
 assert.ok(!fs.existsSync(path.join(exported,'game','真实作答.json')))
}finally{
 console.log=log
 fs.rmSync(temp,{recursive:true,force:true})
}
console.log('临时目录安装（含新版 GUI）、已有作品/技能保护及脱敏 Git 导出防泄露检查通过。')
