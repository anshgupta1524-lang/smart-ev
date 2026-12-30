import { Outlet } from 'react-router-dom';
import { useOwnerLayoutData } from '@/hooks/useOwnerLayoutData';
import UserMenu from '@/components/UserMenu';
import PortalShell from './PortalShell';

export default function OwnerLayout() {
  const {user,logout,homeRoute,navItems,initials,displayName,counts}=useOwnerLayoutData();
  return <PortalShell {...{homeRoute,navItems,counts}}
    actions={<UserMenu {...{user,initials,displayName,logout}}/>}>
    <Outlet/>
  </PortalShell>;
}
