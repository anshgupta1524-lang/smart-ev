import BoardPhoto from '@/workshop/BoardPhoto';

export default function AuthLayout({children,title,mode}){
 const photo=mode==='signup'?'signup':['reset','expired'].includes(mode)?'reset':'login';

 return <main className="access-screen">
  <div className="access-frame">
   <div className="access-photo"><BoardPhoto scene={photo}/></div>
   <section className="access-body">
    <h1>{mode==='login' && <img src="/smartev.svg" width="36" height="36" alt=""/>}{title}</h1>
    {children}
   </section>
  </div>
 </main>
}