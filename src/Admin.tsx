import { useEffect, useState } from 'react'
import { ShieldCheck, Users, Search, ChevronLeft, ChevronRight, Ban, CheckCircle, Radio } from 'lucide-react'
import { api } from './store'
import { normalize, validHandle } from './model'
import { Icon, Row, useApp } from './ui'
type Account = {id:string;name:string;handle:string;verified:boolean;suspended:boolean;owner:boolean}
type Channel = {id:string;title:string;handle:string;kind:string;verified:boolean;members:number}
type Overview = {total:number;page:number;users:Account[];officialOwner:boolean}
export function Admin() {
  const {data,request,toast,confirm,open} = useApp()
  const [overview,setOverview]=useState<Overview>(), [q,setQ]=useState(''), [found,setFound]=useState<{user?:Account;room?:Channel}>(), [page,setPage]=useState(0), [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function load(p=page){ try { setOverview(await api('admin',{mode:'overview',page:p})); setError('') } catch(e){setError((e as Error).message)} }
  useEffect(()=>{if(data.admin) void load(page)},[page,data.admin])
  async function lookup(h=q){if(!validHandle(h))return;setBusy(true);try {setFound(await api('admin',{mode:'lookup',handle:h}));setError('')}catch(e){setFound(undefined);setError((e as Error).message)}finally{setBusy(false)}}
  async function operation(mode:string,handle:string,value:boolean){
    setBusy(true)
    if(await request('admin',{mode,handle,...(mode==='suspend'?{suspended:value}:{verified:value})})){
      toast('Изменения сохранены')
      await load()
      await lookup(handle)
    }
    setBusy(false)
  }
  if(!data.admin)return <p>Нет доступа.</p>
  const user=found?.user, room=found?.room, target=user||room
  return <div className="admin-dashboard">
    <div className="admin-hero"><ShieldCheck size={30}/><div><h2>Панель владельца</h2><p>Доступ только владельцу Share</p></div></div>
    <div className="admin-stats"><div><Users/><b>{overview?.total??'—'}</b><small>Пользователей</small></div><div><Radio/><b>{overview?.officialOwner?'Мой':'Share'}</b><small>Официальный канал</small></div></div>
    <Row icon={<Radio/>} title="Управление официальным каналом" sub={overview?.officialOwner?'Открыть канал':'Назначить владельца'} onClick={()=>overview?.officialOwner?open('share-news'):confirm('Назначить владельца?', 'Официальный канал будет привязан к вашему аккаунту.',async()=>{if(await request('admin',{mode:'claim'})){await load();open('share-news')}})}/>
    <form className="admin-search" onSubmit={e=>{e.preventDefault();void lookup()}}><input className="field" placeholder="@пользователь или канал" value={q} onChange={e=>setQ(normalize(e.target.value))}/><Icon title="Найти" disabled={!validHandle(q)||busy} onClick={()=>void lookup()}><Search/></Icon></form>
    {error&&<p role="alert">{error}</p>}
    {target&&<div className="admin-card">
      <h3>{user?.name||room?.title} · @{target.handle}</h3>
      <p>{user?(user.owner?'Владелец':user.suspended?'Ограничен':'Активен'):(room?.kind==='channel'?'Канал':'Группа')+' · '+room?.members+' участников'}</p>
      <button className="cta neutral" disabled={busy||(user?.owner??false)||target.handle==='share'} onClick={()=>void operation('badge',target.handle,!target.verified)}>{target.verified?'Снять значок':'Выдать значок'}</button>
      {user&&!user.owner&&<button className="cta neutral" disabled={busy} onClick={()=>confirm(user.suspended?'Разблокировать аккаунт?':'Ограничить аккаунт?',user.suspended?'Пользователь снова сможет войти.':'Активные сеансы завершатся. Переписка не удаляется.',()=>void operation('suspend',user.handle,!user.suspended))}>{user.suspended?'Разблокировать':'Ограничить аккаунт'}</button>}
    </div>}
    <h3>Пользователи</h3>
    {overview?.users.map(u=><Row key={u.id} title={u.name} sub={'@'+u.handle+(u.owner?' · владелец':u.suspended?' · ограничен':'')} icon={u.suspended?<Ban/>:<CheckCircle/>} onClick={()=>{setQ(u.handle);void lookup(u.handle)}}/>)}
    <div className="admin-pages"><Icon title="Назад" disabled={page===0} onClick={()=>setPage(p=>p-1)}><ChevronLeft/></Icon><span>{page+1}</span><Icon title="Далее" disabled={!overview|| (page+1)*30>=overview.total} onClick={()=>setPage(p=>p+1)}><ChevronRight/></Icon></div>
  </div>
}
