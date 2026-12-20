// Browser-only simulation. Never accepts a live mode, connection or credential.
const seed = require('./demo')
const { options, preview, confirm, check, clean } = require('./actions')
const { answer } = require('./insights')
const { state, catalog, availability } = require('./operations')
const { today } = require('./time')
const key = 'bnf-practice-v1'

// Small in-tab store for the operations used by the booking service.
function store(rows) {
  function collection(name){
    const data=rows[name] ||= []
    const matches = filter => item => Object.entries(filter).every(([field,test])=>{
      if(test?.$in)return test.$in.includes(item[field])
      if(test?.$gte!=null)return item[field]>=test.$gte
      if(test?.$regex)return new RegExp(test.$regex).test(item[field])
      return item[field]===test
    })
    return {
      find(filter){
        let result=data.filter(matches(filter))
        return {
          sort(){result.reverse();return this},
          limit(n){if(n)result=result.slice(0,n);return this},
          toArray(){return result}
        }
      },
      findOne(filter){return data.find(matches(filter))},
      insertOne(row){
        const field={rooms:'number',tables:'number',menuItems:'name'}[name]
        check(!field||!data.some(x=>x[field]===row[field]),'Already exists',409)
        data.push(row)
      },
      insertMany(items){data.push(...items)},
      updateOne(filter,patch){
        const row=data.find(matches(filter))
        if(row)Object.assign(row,patch.$set)
        return {matchedCount:row?1:0}
      },
      deleteMany(filter){rows[name]=data.filter(x=>!matches(filter)(x))}
    }
  }
  return {collection,client:{withSession:fn=>fn({withTransaction:run=>run()})}}
}

async function request(path, input={}){
  const saved=JSON.parse(sessionStorage.getItem(key)||'null')
  const demo=saved?.day===today()?saved:{day:today(),rows:seed()}
  const db=store(demo.rows)
  let user=demo.user
  if(path==='login'){
    check(['manager','guest','desk','service'].includes(input.as),'Choose a demo role')
    user=demo.user={id:crypto.randomUUID(),role:input.as,username:'Demo '+input.as,sessionId:crypto.randomUUID()}
  }
  check(user,'Choose a demo role again',401)
  const req={mode:'demo',db,user,body:input}
  let result={ok:true}
  switch(path){
    case 'login':break
    case 'logout':delete demo.user;demo.rows.drafts=[];break
    case 'state':return state(req)
    case 'options':return options(db,input)
    case 'preview':result=await preview(db,user,input);break
    case 'confirm':
      for(const draft of demo.rows.drafts||[])draft.expires=new Date(draft.expires)
      result=await confirm(db,user,input.id);break
    case 'catalog':await catalog(req);break
    case 'availability':await availability(req);break
    case 'assistant':return answer(clean(input.message),await state(req),user)
    default:throw Error('Unsupported demo action')
  }
  sessionStorage.setItem(key,JSON.stringify(demo))
  return result
}
let queue=Promise.resolve()
window.practiceRequest=(path,input)=>{
  const result=queue.then(()=>request(path,input))
  queue=result.catch(()=>{})
  return result
}
