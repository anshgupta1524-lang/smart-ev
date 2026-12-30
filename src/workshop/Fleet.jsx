import IndiaModel from './IndiaModel';
import BoardPhoto from './BoardPhoto';
import {CirclePlus} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { add, vehicleAction, attach, documentUrl, removeDocument, demo } from './data';

const specHints={
  vin:'17-character VIN', model_year:'e.g. 2024', odometer_km:'e.g. 12000',
  battery_kwh:'e.g. 40.5', battery_health:'e.g. 95'
};
const optional=[
 ['vin','VIN','text'],['model_year','Model year','number',1900,2100],
 ['purchase_date','Purchase date','date'],['odometer_km','Odometer (km)','number',0,2147483647],
 ['battery_kwh','Battery capacity (kWh)','number',0.01,5000],['battery_health','Battery health (%)','number',0,100],
 ['warranty_until','Vehicle warranty until','date'],['battery_warranty_until','Battery warranty until','date'],
 ['insurance_until','Insurance until','date']
];
const localDay=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
function Editor({car={},run,close}){
  function save(event){
    event.preventDefault();
    const form=event.currentTarget;
    const v=Object.fromEntries(new FormData(form));
    run(async()=>{
      v.name=v.name.trim();
      v.registration=v.registration.trim().toUpperCase();
      v.vin=v.vin.trim().toUpperCase();
      if(!v.name || !v.registration)throw Error('Enter a model and registration.');
      for(const [key,,type] of optional){
        if(!v[key])v[key]=null;
        else if(type==='number')v[key]=Number(v[key]);
      }
      if(v.purchase_date && ['warranty_until','battery_warranty_until','insurance_until'].some(k=>v[k] && v[k]<v.purchase_date))
        throw Error('Expiry dates must be on or after purchase.');
      if(car.odometer_km!=null && (v.odometer_km===null || v.odometer_km<car.odometer_km))throw Error('Odometer cannot decrease.');
      if(car.id)await vehicleAction('edit',car.id,v);
      else await add('vehicles',v);
      form.reset();
      close?.();
    },car.id?'Vehicle updated':'Vehicle added');
  }
  return <form className="panel vehicle-editor" onSubmit={save}>
    <BoardPhoto scene="add"/>
    <h2>{car.id?'Edit vehicle':'Add vehicle'}</h2>
    <div className="pair">
      <IndiaModel name="name" defaultValue={car.name}/>
      <label>Registration<input required name="registration" placeholder="DL01AB1234 or 24BH1234AB" maxLength={24} defaultValue={car.registration}/></label>
    </div>
    <details open><summary>Specifications and warranty</summary>
      <div className="pair mt-3">{optional.map(([key,label,type,min,max])=>
        <label key={key}>{label}<input name={key} placeholder={specHints[key]} type={type} defaultValue={car[key]??''}
          pattern={key==='vin'?'[A-HJ-NPR-Za-hj-npr-z0-9]{17}':undefined}
          title={key==='vin'?'17 characters, excluding I, O and Q':undefined}
          min={key==='odometer_km'?car.odometer_km??0:min} max={key==='purchase_date'?localDay():max}
          step={key==='battery_kwh'?0.01:undefined}/></label>)}</div>
    </details>
    <button>{car.id?'Save changes':'Add vehicle'}</button>
    {close && <button type="button" className="quiet" onClick={close}>Cancel</button>}
  </form>;
}

function FileRow({doc,run,cover=false}){
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  const photo=doc.object_path.includes('/photo_');
  useEffect(()=>{
    let live=true;
    function load(){documentUrl(doc).then(u=>{if(live)setUrl(u);}).catch(e=>{if(live)setError(e.message);});}
    load();
    const timer=demo?null:setInterval(load,100000);
    return ()=>{live=false;clearInterval(timer);};
  },[doc.id]);
  if(cover)return <img src={url || '/charging.jpg'} alt={url?'Vehicle photo':''}/>;
  const title=photo?'Vehicle photo':'Registration document';
  return <div className="bar">
    {photo && url && <img className="h-24 w-36 rounded-lg object-cover" src={url} alt={title}/>}
    {error && <p role="alert">{error}</p>}
    {url && <a href={url} target="_blank" rel="noreferrer" download={demo?doc.object_path.split('/')[1]:undefined}>{title}</a>}
    <button className="quiet" onClick={()=>{if(confirm('Remove this file?'))run(()=>removeDocument(doc),'File removed');}}>Remove file</button>
  </div>;
}

export default function Fleet({data,jobs,run,open}){
  const [editing,setEditing]=useState(null);
  const [expanded,expand]=useState(null);
  if(editing)return <Editor car={data.vehicles.find(v=>v.id===editing)} run={run} close={()=>setEditing(null)}/>;
  return <>
    {!data.vehicles.length && <p>Add your first vehicle below.</p>}
    <div className="vehicle-grid">{data.vehicles.map(car=>{
      const records=jobs.filter(b=>b.vehicle_id===car.id);
      const files=data.documents?.filter(d=>d.vehicle_id===car.id)??[];
      const cover=files.find(d=>d.object_path.includes('/photo_'));
      const linked=records.length>0 || files.length>0 || data.maintenance_schedules?.some(r=>r.vehicle_id===car.id);
      const primary=car.id===data.default_vehicle_id;
      return <section className="panel vehicle-card" key={car.id}>
        {cover?<FileRow key={cover.id} doc={cover} cover/>:<BoardPhoto scene={/ola|scooter|bike|ather|chetak/i.test(car.name)?'scooter':'car'}/>}
        <div className="bar"><h2>{car.name}</h2><span>{car.registration}</span>{primary && <strong>Default vehicle</strong>}</div>
        <div className="car-facts">
          <span>{car.range_km!=null?car.range_km+' km':'--'}<small>Range</small></span>
          <span>{car.battery_kwh!=null?car.battery_kwh+' kWh':'--'}<small>Battery</small></span>
          <span>{car.warranty_until||'--'}<small>Warranty until</small></span>
        </div>
        <div className="car-buttons"><button className="quiet" aria-expanded={expanded===car.id} onClick={()=>expand(expanded===car.id?null:car.id)}>View Details</button>
         <Link className="primary-link" to={'/book-service?vehicle='+car.id}>Book Service</Link></div>
        {expanded===car.id && <>
        <div className="pair">{optional.filter(([key])=>car[key]!=null).map(([key,label])=>
          <div key={key}><small className="text-muted-foreground">{label}</small><p>{car[key]}</p></div>)}</div>
        <div className="bar">
          <button className="quiet" onClick={()=>open('Bookings',car.id)}>View bookings</button>
          <button className="quiet" onClick={()=>open('Service history',car.id)}>View service history</button>
          <button className="quiet" onClick={()=>setEditing(car.id)}>Edit</button>
          {!primary && <button className="quiet" onClick={()=>run(()=>vehicleAction('default',car.id,{profile:data.id}),'Default vehicle saved')}>Set default</button>}
        </div>
        <details><summary>Photos and RC documents ({files.length})</summary>
          {files.map(doc=><FileRow key={doc.id} doc={doc} run={run}/>)}
          <form className="bar my-3" onSubmit={e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const input=new FormData(form);
            run(async()=>{await attach(data.id,car.id,input.get('kind'),input.get('file'));form.reset();},'File uploaded');
          }}>
            <select aria-label="Document type" name="kind"><option value="photo">Vehicle photo</option><option value="rc">RC document</option></select>
            <input required aria-label="Vehicle file" name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"/>
            <button>Upload</button>
          </form>
          <small>{demo?'Demo files stay in this browser. Use samples under 1 MB.':'Private storage · 5 MB per file. PDF allowed for RC only.'}</small>
        </details>
        {linked?<small>Deletion unavailable while bookings, documents or maintenance are linked.</small>:
          <button className="quiet" onClick={()=>{if(confirm('Delete '+car.registration+'?'))run(()=>vehicleAction('delete',car.id),'Vehicle deleted');}}>Delete vehicle</button>}
        </>}
      </section>;
    })}
    <section className="panel vehicle-add"><CirclePlus size={55}/><h2>Add Vehicle</h2><p>Register another EV to manage its services.</p>
     <button onClick={()=>setEditing('new')}>+ Add Vehicle</button></section></div>
  </>;
}
