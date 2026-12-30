import Brand from '@/workshop/Brand';
import { useState, useEffect } from 'react';
import { NavLink,Link,useLocation } from 'react-router-dom';

import { APP_CONFIG } from '@/config/app.config';
import { cn } from '@/lib/utils';
import AppIcon from '@/components/AppIcon';

import MobileNav from '@/components/ev/MobileNav';
import { Button } from '@/components/ui/button';

import { SidebarProvider,Sidebar,SidebarHeader,SidebarContent,SidebarFooter,SidebarInset,SidebarMenu,SidebarMenuItem,SidebarTrigger } from '@/components/ui/sidebar';
export default function PortalShell({admin,navItems,homeRoute='/',counts={},logout,actions,children}) {
  const [mobileOpen,setMobileOpen]=useState(false);
  const location=useLocation();
  const current=navItems.find(x=>x.to===location.pathname)?.label || 'Vehicle care';
  useEffect(()=>{
    document.title=current+' | SmartEV';
    document.getElementById('portal-content')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  },[location.pathname,current]);
  return <SidebarProvider defaultOpen={true} style={{'--sidebar-width':'var(--spacing-sidebar)'}}>
    <a href="#portal-content" className="sr-only focus:not-sr-only focus:fixed focus:z-[100] focus:bg-card focus:p-4">Skip to content</a>
    <Sidebar collapsible="icon" className="bg-sidebar text-sidebar-foreground">
      <SidebarHeader className="shrink-0 border-b border-sidebar-border p-4 group-data-[collapsible=icon]:p-2">
        <Link to={homeRoute} title={APP_CONFIG.name} className="flex h-16 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0">
          <Brand/>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-3 py-5 group-data-[collapsible=icon]:px-1">
        <SidebarMenu>{navItems.map(item=><SidebarMenuItem key={item.to}><NavLink to={item.to} end={item.to==='/'} title={item.label} aria-label={item.label} className={({isActive})=>cn('flex min-h-11 items-center gap-3 rounded-md border-l-[3px] border-l-transparent px-3 text-sm transition-colors duration-[var(--transition-fast)] hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0',isActive && 'border-l-primary bg-sidebar-accent font-bold text-sidebar-accent-foreground')}><AppIcon name={item.icon} className="h-[18px] w-[18px] shrink-0"/><span className="leading-tight group-data-[collapsible=icon]:hidden">{item.label}</span>{item.count && counts[item.to]>0 && <span className="ml-auto group-data-[collapsible=icon]:hidden">{counts[item.to]}</span>}</NavLink></SidebarMenuItem>)}</SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="shrink-0 border-t border-sidebar-border p-4 group-data-[collapsible=icon]:p-2">{logout}</SidebarFooter>
    </Sidebar>
    <SidebarInset className="min-w-0 bg-background">
      <header className="sticky top-0 z-[var(--z-sticky)] flex h-[var(--spacing-header)] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-sm md:px-8">
        <div className="flex min-w-0 items-center gap-3"><SidebarTrigger className="hidden md:inline-flex"/>{navItems.length>=5 && <Button variant="ghost" size="icon" type="button" aria-label="Open navigation" onClick={()=>setMobileOpen(true)} className="md:hidden"><AppIcon name="Menu" className="h-5 w-5"/></Button>}<span className="truncate text-xs font-medium text-muted-foreground hidden sm:inline">{admin?'Smart EV   |   Admin Panel':current}</span></div>
        {admin && <nav className="admin-shortcuts" aria-label="Admin tools">
         <Link to="/admin/tickets">Complaints</Link><Link to="/admin/settings">System Settings</Link><Link to="/admin/audit">Audit Logs</Link><Link to="/invoices">Invoices</Link>
        </nav>}
        <div className="flex items-center gap-3">{actions}<div className="md:hidden">{logout}</div></div>
      </header>
      <main id="portal-content" tabIndex={-1} className="outline-none mx-auto w-full max-w-[1440px] p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-8">{children}</main>
    </SidebarInset>
    <MobileNav logout={logout} items={navItems} open={mobileOpen} setOpen={setMobileOpen} homeRoute={homeRoute}/>
  </SidebarProvider>;
}
