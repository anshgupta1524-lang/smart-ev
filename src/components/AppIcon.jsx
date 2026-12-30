import { Activity, AlertCircle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Battery, Bell, Building2, Calendar, CalendarClock, CalendarPlus, Car, CarFront, ChartColumn, Check, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, CircleAlert, CircleCheck, CircleHelp, ClipboardList, Clock, Currency, Delete, Download, Eye, EyeOff, File, FileText, Files, History, Home, Image, Inbox, KeyRound, LayoutDashboard, LifeBuoy, List, Loader, Lock, LockKeyhole, LogIn, LogOut, Mail, MailCheck, MapPin, Menu, MessagesSquare, Music, Pencil, Phone, Plus, Receipt, RefreshCw, Route, ScrollText, Search, Settings, ShieldAlert, ShieldCheck, ShieldOff, Sun, Trash2, TriangleAlert, Upload, User, UserPlus, UserRound, Users, Video, WifiOff, Wrench, X, Zap } from "lucide-react";
const Icons={ Activity, AlertCircle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Battery, Bell, Building2, Calendar, CalendarClock, CalendarPlus, Car, CarFront, ChartColumn, Check, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, CircleAlert, CircleCheck, CircleHelp, ClipboardList, Clock, Currency, Delete, Download, Eye, EyeOff, File, FileText, Files, History, Home, Image, Inbox, KeyRound, LayoutDashboard, LifeBuoy, List, Loader, Lock, LockKeyhole, LogIn, LogOut, Mail, MailCheck, MapPin, Menu, MessagesSquare, Music, Pencil, Phone, Plus, Receipt, RefreshCw, Route, ScrollText, Search, Settings, ShieldAlert, ShieldCheck, ShieldOff, Sun, Trash2, TriangleAlert, Upload, User, UserPlus, UserRound, Users, Video, WifiOff, Wrench, X, Zap };
import { memo } from 'react';

const toPascal = (s) => (typeof s === 'string' ? s : '')
  .split('-')
  .map(w => w.charAt(0).toUpperCase() + w.slice(1))
  .join('');

function AppIcon({ name, size = 20, className = '', ...props }) {
  if (!name) return null;
  const Icon = Icons[toPascal(name)];
  if(!Icon) return null;
  return <Icon size={size} className={className} {...props} />;
}
export default memo(AppIcon);