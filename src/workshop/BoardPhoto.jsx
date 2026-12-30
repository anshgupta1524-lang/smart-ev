// Display only the photographic regions of the supplied design boards.
const frames={
 login:[539,115,286,357],admin:[1365,114,286,357],signup:[549,528,273,363],reset:[1380,530,270,361],
 car:[1019,136,201,81],scooter:[1237,136,194,81],hero:[327,126,198,137],add:[634,415,190,163]
};
export default function BoardPhoto({scene,className=''}){
 const auth=['login','admin','signup','reset'].includes(scene);
 return <svg className={'board-photo '+className} viewBox={frames[scene].join(' ')} preserveAspectRatio={auth?"xMidYMax slice":"xMidYMid slice"} aria-hidden="true">
  <image width="1693" height="929" href={auth?'/auth-board.png':'/customer-board.png'}/>
 </svg>
}
