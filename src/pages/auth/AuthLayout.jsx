import BoardPhoto from '@/workshop/BoardPhoto';

export default function AuthLayout({children,title,mode}){
 const photo=mode==='signup'?'signup':['reset','forgot','expired'].includes(mode)?'reset':'login';
 const description={
 forgot:"Enter your registered email address and we'll send you a reset link."
 }[mode];
 return <main className="access-screen">
  <div className="access-frame">
   <div className="access-photo"><BoardPhoto scene={photo}/></div>
   <section className="access-body">
    <h1>{title}</h1>
    {description && <p>{description}</p>}
    {children}
   </section>
  </div>
 </main>
}