export const VEHICLE_STATUS = ['Active Service','Scheduled','Up To Date','Overdue'];
export const SERVICE_TYPES = ['General Maintenance','Battery Inspection','Motor Inspection','Brake Servicing','Tyre Inspection','Electrical System Diagnosis','Software Inspection','Other Repair'];
export const BOOKING_STATUS = ['Confirmed','In Progress','Quality Check','Ready For Pickup','Completed','Cancelled'];
export const STAGES = ['Service Booking Confirmed','Vehicle Received','Initial Inspection','Diagnosis Completed','Repair In Progress','Quality Check','Billing Generated','Ready For Pickup','Service Completed'];
export const STAGE_STATUS = ['Completed','In Progress','Pending'];
export const SCHEDULE_TYPES = ['General Service','Battery Inspection','Brake Service','Tyre Rotation','Warranty Expiry','Software Update','Coolant Check','Suspension Check'];
export const CATEGORIES = ['General Maintenance','Battery','Motor','Brakes','Tyres','Electrical','Software','Other'];
export const CONDITIONS = ['Good','Attention Required','Maintenance Required','Not Inspected'];
export const PAYMENTS = ['Paid','Pending','Overdue'];
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const NOTIFICATION_TYPES = ['Booking Confirmed','Appointment Reminder','Service Update','Inspection Complete','Billing Update','Ready For Pickup','Maintenance Due','Warranty Expiry'];
export const THEMES = ['Light','Dark','System'];
export const INSPECTIONS = [
  ['Battery','batteryCondition_c'],['Electric motor','motorCondition_c'],['Charging system','chargingSystemCondition_c'],
  ['Brakes','brakeCondition_c'],['Tyres','tyreCondition_c'],['Cooling system','coolingSystemCondition_c'],
  ['Suspension','suspensionCondition_c'],['Electrical components','electricalCondition_c'],['Software','softwareCondition_c'],
];
export const FIELDS = {
  vehicles_c: ['Name','make_c','model_c','registrationNumber_c','vin_c','purchaseDate_c','manufacturingYear_c','odometerReading_c','batteryCapacityKwh_c','batteryWarrantyExpiry_c','vehicleWarrantyExpiry_c','maintenanceStatus_c','vehicleColor_c','vehiclePhoto_c','CreatedOn'],
  serviceCentres_c: ['Name','centreName_c','address_c','city_c','phone_c','email_c','openingHours_c','rating_c','availableSlots_c'],
  serviceBookings_c: ['Name','bookingId_c','vehicle_c','serviceCentre_c','serviceType_c','appointmentDate_c','issueDescription_c','issuePhotos_c','bookingStatus_c','currentStage_c','expectedCompletion_c','CreatedOn','ModifiedOn'],
  serviceStageUpdates_c: ['Name','booking_c','stageName_c','stageStatus_c','stageTimestamp_c','remarks_c','technicianNotes_c','stagePhotos_c','ModifiedOn'],
  maintenanceSchedules_c: ['Name','vehicle_c','scheduleType_c','scheduledDate_c','reminderDate_c','isOverdue_c','isCompleted_c','notes_c'],
  serviceRecords_c: ['Name','booking_c','vehicle_c','serviceCentre_c','serviceDate_c','maintenanceCategory_c','odometerAtService_c','workPerformed_c','componentsReplaced_c','technicianRemarks_c','totalCost_c',...INSPECTIONS.map(x=>x[1])],
  invoices_c: ['Name','invoiceNumber_c','booking_c','vehicle_c','serviceDate_c','serviceCharges_c','labourCharges_c','sparePartsCharges_c','taxAmount_c','totalAmount_c','paymentStatus_c','invoiceMonth_c'],
  notifications_c: ['Name','notificationType_c','message_c','isRead_c','relatedBooking_c','notifiedAt_c'],
};
export const PHOTO_CONFIG = { type:'Files', label:'Vehicle Photo', supportMultipleValues:true, supportedExtensions:['jpg','jpeg','png','webp'], maxValue:5120 };
export const ISSUE_CONFIG = { ...PHOTO_CONFIG, label:'Issue Photos', maxValue:10240 };
export const idOf = v => v?.Id ?? v;
export const money = v => new Intl.NumberFormat('en-GB',{ style:'currency',currency:'GBP' }).format(Number(v ?? 0));
export const date = (v, time=false) => v ? new Intl.DateTimeFormat('en-GB',{ day:'numeric',month:'short',year:'numeric',...(time ? {hour:'2-digit',minute:'2-digit'} : {}) }).format(new Date(v)) : 'Not recorded';
export const isoDay = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const relative = v => {
  if (!v) return 'Awaiting update';
  const mins = Math.round((Date.now()-new Date(v).getTime())/60000);
  if (Math.abs(mins)<60) return new Intl.RelativeTimeFormat('en',{numeric:'auto'}).format(-mins,'minute');
  const hours=Math.round(mins/60);
  return new Intl.RelativeTimeFormat('en',{numeric:'auto'}).format(-hours, Math.abs(hours)<24 ? 'hour' : 'day');
};
