import { useState, useRef } from 'react';

export function PageList({items,children,wrap=rows=>rows,size=10,onPage,label='Records'}){
  const [page,setPage]=useState(0);
  const total=Math.ceil(items.length/size);
  const index=Math.max(0,Math.min(total-1,page));
  const anchor=useRef(null);
  function change(next){
    setPage(next);
    onPage?.(items[next*size]);
    anchor.current?.focus({preventScroll:true});
    anchor.current?.scrollIntoView({block:'start'});
  }
  if(total<=1)return wrap(items.map(children));
  return <>
    <span tabIndex={-1} className="block scroll-mt-24" ref={anchor} aria-label={label}/>
    {wrap(items.slice(index*size,(index+1)*size).map(children))}
    <nav className="bar mb-6 justify-center" aria-label={label+' pages'}>
      <button className="quiet" disabled={!index} onClick={()=>change(index-1)}>Previous</button>
      {size===5 && Array.from({length:total},(_,i)=>Math.abs(i-index)<3?<button key={i} aria-current={i===index?'page':undefined} className={i===index?'':'quiet'} onClick={()=>change(i)}>{i+1}</button>:null)}
      <span aria-live="polite">{index+1} / {total} · {items.length} records</span>
      <button className="quiet" disabled={index+1>=total} onClick={()=>change(index+1)}>Next</button>
    </nav>
  </>;
}
