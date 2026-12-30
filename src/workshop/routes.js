export const pages = [
  {to:'/', label:'Overview', icon:'LayoutDashboard'},
  {to:'/vehicles', label:'Vehicles', icon:'CarFront', owner:true},
  {to:'/book-service', label:'Book a service', icon:'CalendarPlus', owner:true},
  {to:'/tracking', label:'Bookings', icon:'Route'},
  {to:'/maintenance',label:'Maintenance',icon:'CalendarClock',owner:true},
  {to:'/notifications',label:'Notifications',icon:'Bell',owner:true,count:true},
  {to:'/profile',label:'Profile',icon:'User',owner:true},
  {to:'/support',label:'Support',icon:'LifeBuoy',owner:true},
  {to:'/team',label:'Team',icon:'Users',staff:true},
  {to:'/centre-settings',label:'Centre settings',icon:'Settings',staff:true},
  {to:'/admin/vehicles',label:'Vehicle Management',icon:'CarFront',admin:true},
  {to:'/admin/requests',label:'Service Requests',icon:'Route',admin:true},
  {to:'/admin/users',label:'Users',icon:'Users',admin:true},
  {to:'/admin/centres',label:'Centres',icon:'Building2',admin:true},
  {to:'/admin/tickets',label:'Complaints',icon:'MessagesSquare',admin:true},
  {to:'/admin/reports',label:'Reports',icon:'ChartColumn',admin:true},
  {to:'/admin/settings',label:'System settings',icon:'Settings',admin:true},
  {to:'/admin/audit',label:'Audit log',icon:'ScrollText',admin:true},
  {to:'/history', label:'Service history', icon:'History'},
  {to:'/invoices', label:'Invoices', icon:'Receipt'}
];

const menus={
 owner:[['/','Dashboard'],['/vehicles','My Vehicles'],['/book-service','Book Service'],['/tracking','Track Service'],['/history','Service History']],
 admin:[['/','Dashboard'],['/admin/users','Customer Management'],['/admin/vehicles','Vehicle Management'],['/admin/requests','Service Requests'],['/admin/centres','Service Management'],['/admin/reports','Reports & Analytics']]
};
export function navigation(role,allowed,home){
 const menu=menus[role];
 const primary=menu?menu.map(([to,label])=>({...allowed.find(x=>x.to===to),label})):allowed;
 const extra=allowed.filter(x=>!primary.some(y=>y.to===x.to) && !(role==='admin'&&x.to==='/tracking'));
 return {primary:primary.map(x=>x.to==='/'?{...x,to:home}:x),extra};
}
