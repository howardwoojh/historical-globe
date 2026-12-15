import type { CountryRecord } from "./countries";

const ISO3_TO_ISO2 = new Map(
  "AFG:AF,ALB:AL,DZA:DZ,AND:AD,AGO:AO,ATG:AG,ARG:AR,ARM:AM,AUS:AU,AUT:AT,AZE:AZ,BHS:BS,BHR:BH,BGD:BD,BRB:BB,BLR:BY,BEL:BE,BLZ:BZ,BEN:BJ,BTN:BT,BOL:BO,BIH:BA,BWA:BW,BRA:BR,BRN:BN,BGR:BG,BFA:BF,BDI:BI,CPV:CV,KHM:KH,CMR:CM,CAN:CA,CAF:CF,TCD:TD,CHL:CL,CHN:CN,COL:CO,COM:KM,COG:CG,CRI:CR,CIV:CI,HRV:HR,CUB:CU,CYP:CY,CZE:CZ,COD:CD,DNK:DK,DJI:DJ,DMA:DM,DOM:DO,ECU:EC,EGY:EG,SLV:SV,GNQ:GQ,ERI:ER,EST:EE,SWZ:SZ,ETH:ET,FJI:FJ,FIN:FI,FRA:FR,GAB:GA,GMB:GM,GEO:GE,DEU:DE,GHA:GH,GRC:GR,GRL:GL,GRD:GD,GTM:GT,GIN:GN,GNB:GW,GUY:GY,HTI:HT,HND:HN,HKG:HK,HUN:HU,ISL:IS,IND:IN,IDN:ID,IRN:IR,IRQ:IQ,IRL:IE,ISR:IL,ITA:IT,JAM:JM,JPN:JP,JOR:JO,KAZ:KZ,KEN:KE,KIR:KI,KWT:KW,KGZ:KG,LAO:LA,LVA:LV,LBN:LB,LSO:LS,LBR:LR,LBY:LY,LIE:LI,LTU:LT,LUX:LU,MAC:MO,MKD:MK,MDG:MG,MWI:MW,MYS:MY,MDV:MV,MLI:ML,MLT:MT,MHL:MH,MRT:MR,MUS:MU,MEX:MX,FSM:FM,MDA:MD,MCO:MC,MNG:MN,MNE:ME,MAR:MA,MOZ:MZ,MMR:MM,NAM:NA,NPL:NP,NLD:NL,NZL:NZ,NIC:NI,NER:NE,NGA:NG,PRK:KP,NOR:NO,OMN:OM,PAK:PK,PLW:PW,PSE:PS,PAN:PA,PNG:PG,PRY:PY,PER:PE,PHL:PH,POL:PL,PRT:PT,PRI:PR,QAT:QA,ROU:RO,RUS:RU,RWA:RW,KNA:KN,LCA:LC,VCT:VC,WSM:WS,SMR:SM,STP:ST,SAU:SA,SEN:SN,SRB:RS,SYC:SC,SLE:SL,SGP:SG,SVK:SK,SVN:SI,SLB:SB,SOM:SO,ZAF:ZA,KOR:KR,SSD:SS,ESP:ES,LKA:LK,SDN:SD,SUR:SR,SWE:SE,CHE:CH,SYR:SY,TWN:TW,TJK:TJ,TZA:TZ,THA:TH,TLS:TL,TGO:TG,TON:TO,TTO:TT,TUN:TN,TUR:TR,TKM:TM,UGA:UG,UKR:UA,ARE:AE,GBR:GB,USA:US,URY:UY,UZB:UZ,VUT:VU,VEN:VE,VNM:VN,YEM:YE,ZMB:ZM,ZWE:ZW"
    .split(",")
    .map((entry) => entry.split(":") as [string, string]),
);

const REGION_NAMES =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["zh-CN"], { type: "region" })
    : null;

export function countryNameZh(country: Pick<CountryRecord, "iso3" | "name">): string {
  if (country.iso3 === "XKX") return "科索沃";
  const iso2 = ISO3_TO_ISO2.get(country.iso3);
  if (!iso2 || !REGION_NAMES) return country.name;
  return REGION_NAMES.of(iso2) ?? country.name;
}

export function statusLabelZh(status: string): string {
  const labels: Record<string, string> = {
    observed: "观测值",
    estimated: "估算值",
    missing: "缺失",
    unspecified: "未注明",
  };
  return labels[status] ?? status;
}
