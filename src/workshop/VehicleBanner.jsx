import {Link} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
export default function VehicleBanner({data,vehicle,setVehicle}){
 return <>
  <section className="garage">
   <div><h2>Welcome back{data.full_name?', '+data.full_name:''}!</h2>
    <p>Keep your EV in top condition with Smart EV.</p>
    <Link to="/book-service">Explore services <ArrowRight size={16}/></Link>
   </div>
  </section>
  <div className="garage-filter">
   <Link to="/vehicles">My vehicles ({data.vehicles.length})</Link>
   {data.vehicles.length>0 && <select aria-label="Dashboard vehicle" value={vehicle} onChange={e=>setVehicle(e.target.value)}>
    <option value="">All vehicles</option>
    {data.vehicles.map(v=><option key={v.id} value={v.id}>{v.name} - {v.registration}</option>)}
   </select>}
  </div>
 </>
}