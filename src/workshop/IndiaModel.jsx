import {useId} from 'react';

// Include discontinued models for vehicles already on the road.
const catalogue = {
 Tata:'Nexon EV|Nexon EV Max|Nexon EV Prime|Tiago EV|Tigor EV|Punch EV|Curvv EV|Harrier EV|Xpres-T EV|Ace EV|Ace EV 1000|Magic EV|Ultra EV|Starbus EV',
 Mahindra:'BE 6|XEV 9e|XEV 9S|XUV400 EV|XUV 3XO EV|e2o|e2o Plus|eVerito|eSupro|Treo|Treo Plus|Treo Yaari|Treo Zor|Zor Grand|e-Alfa Mini|e-Alfa Super|ZEO',
 MG:'Comet EV|Windsor EV|Windsor EV Pro|ZS EV|Cyberster|M9',
 Hyundai:'Kona Electric|IONIQ 5|Creta Electric',
 Kia:'EV6|EV9|Carens Clavis EV',
 'Maruti Suzuki':'e Vitara', Toyota:'Urban Cruiser Ebella',
 BYD:'Atto 3|e6|Seal|Sealion 7|eMAX 7', Citroën:'eC3', VinFast:'VF 6|VF 7',
 Tesla:'Model Y', Volvo:'XC40 Recharge|C40 Recharge|EX40|EC40|EX30',
 BMW:'iX|iX1|iX1 LWB|i4|i5|i7', MINI:'Cooper SE|Countryman Electric',
 'Mercedes-Benz':'EQA|EQB|EQC|EQE SUV|EQS|EQS SUV|G 580 with EQ Technology',
 Audi:'e-tron|e-tron Sportback|Q8 e-tron|Q8 Sportback e-tron|e-tron GT|RS e-tron GT',
 Porsche:'Taycan|Taycan Cross Turismo|Macan Electric', Jaguar:'I-PACE', Lotus:'Eletre|Emeya',
 'Rolls-Royce':'Spectre', 'PMV':'EaS-E', 'Strom Motors':'R3',
 Ather:'450|450 Plus|450X|450S|450 Apex|Rizta S|Rizta Z|Rizta',
 Ola:'S1|S1 Air|S1 Pro|S1 Pro Plus|S1 X|S1 X Plus|Roadster X|Roadster X Plus',
 TVS:'iQube|iQube S|iQube ST|X|Orbiter|King EV Max',
 Bajaj:'Chetak|Chetak Premium|Chetak Urbane|Chetak 2901|Chetak 3501|Chetak 3502|Chetak 3503|Chetak 3001|RE E-TEC 9.0|Maxima XL Cargo E-TEC 12.0|GoGo',
 'Hero VIDA':'V1 Plus|V1 Pro|V2 Lite|V2 Plus|V2 Pro|VX2 Go|VX2 Plus',
 Honda:'Activa e:|QC1', Suzuki:'e-Access', Yamaha:'EC-06',
 'Hero Electric':'Optima|Optima CX|Photon|NYX|Flash|Atria|Eddy|Dash',
 Ampere:'Magnus EX|Magnus Neo|Zeal EX|Primus|Nexus|Reo|Reo Li Plus',
 Okinawa:'PraisePro|iPraise+|Ridge+|Lite|R30|Dual 100|OKHI-90',
 'Pure EV':'EPluto 7G|ETrance Neo|eTryst 350|ecoDryft',
 'Bounce':'Infinity E1|Infinity E1+', River:'Indie', 'Simple Energy':'One|Dot One|OneS',
 BGauss:'C12i|RUV 350|D15|B8', 'iVOOMi':'Jeet X|S1', Kinetic:'Green Zing|Green Flex|E-Luna',
 Revolt:'RV400|RV400 BRZ|RV1|RV1+|RV BlazeX', Ultraviolette:'F77|F77 Mach 2|F77 SuperStreet|X-47 Crossover',
 Oben:'Rorr|Rorr EZ|Rorr EZ Sigma', Tork:'Kratos|Kratos R', Matter:'Aera',
 'Raptee.HV':'T30', 'Kabira Mobility':'KM3000|KM4000', Komaki:'Ranger|XGT KM|Venice|TN-95',
 'BMW Motorrad':'CE 04|CE 02', 'Yulu':'Wynn|DeX', 'Zelio':'Gracy|Eeva|X Men',
 'Lectrix':'LXS|LXS G 2.0|NDuro', 'Okaya':'Faast F4|Faast F2B|Freedum',
 Piaggio:'Ape E-City|Ape E-Xtra FX|Ape E-City FX Max', Euler:'HiLoad EV|Storm EV',
 'Altigreen':'neEV|neEV Tez', Montra:'Electric Super Auto|EVIATOR', 'Omega Seiki':'Rage+|Stream',
 'Switch Mobility':'IeV3|IeV4|EiV 12|EiV 22', 'Olectra':'K7|K9', 'JBM':'Ecolife|Galaxy',
 'Eicher':'Pro 2055 EV', 'Ashok Leyland':'BOSS 14T Electric'
};
const models = Object.entries(catalogue).flatMap(([brand,list])=>list.split('|').map(model=>brand+' '+model));
export default function IndiaModel({name,defaultValue}){
 const id=useId();
 return <label>Make and model
   <input name={name} defaultValue={defaultValue} list={id} required maxLength={80} autoComplete="off"
     placeholder="Search or enter an EV model"/>
   <datalist id={id}>{models.map(model=><option key={model} value={model}/>)}</datalist>
 </label>
}
