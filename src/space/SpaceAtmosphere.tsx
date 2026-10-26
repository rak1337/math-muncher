import { memo } from 'react';

/** Static decorative sky, isolated from the mathematical render loop. */
export const SpaceAtmosphere=memo(function SpaceAtmosphere(){
 return <svg className="dp-cosmic-sky" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
   <filter id="sky-cloud" x="-25%" y="-40%" width="150%" height="180%" colorInterpolationFilters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".009 .018" numOctaves="4" seed="19" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="110" xChannelSelector="R" yChannelSelector="G"/>
    <feGaussianBlur stdDeviation="9" result="soft"/>
    <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 2 -.6" result="cloud-density"/>
    <feComposite in="soft" in2="cloud-density" operator="in"/>
   </filter>
   <filter id="sky-fine" x="-20%" y="-30%" width="140%" height="160%" colorInterpolationFilters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="3" seed="8" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1.8 -.65" result="density"/>
    <feComposite in="SourceGraphic" in2="density" operator="in"/>
   </filter>
   <radialGradient id="sky-fade"><stop stopColor="white"/><stop offset=".42" stopColor="white" stopOpacity=".75"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient>
   <mask id="sky-edge"><rect width="1400" height="800" fill="url(#sky-fade)"/></mask>
   <radialGradient id="sky-core"><stop stopColor="var(--dp-warm)" stopOpacity=".65"/><stop offset=".12" stopColor="var(--dp-mid)" stopOpacity=".2"/><stop offset="1" stopColor="var(--dp-cool)" stopOpacity="0"/></radialGradient>
   <linearGradient id="sky-ribbon" x2=".8" y2="1"><stop stopColor="var(--dp-cool)" stopOpacity="0"/><stop offset=".4" stopColor="var(--dp-mid)"/><stop offset=".7" stopColor="var(--dp-warm)"/><stop offset="1" stopColor="var(--dp-mid)" stopOpacity="0"/></linearGradient>
  </defs>
  <g className="sky-clouds" filter="url(#sky-cloud)">
   <path d="M-110 70Q160 180 365 82T740 85T1170 -20" fill="none" stroke="var(--dp-cool)" strokeWidth="130" opacity=".16"/>
   <path d="M-100 92Q220 240 430 105T850 68" fill="none" stroke="var(--dp-mid)" strokeWidth="55" opacity=".22"/>
   <path d="M850 830Q1000 590 1190 650T1490 360" fill="none" stroke="var(--dp-cool)" strokeWidth="135" opacity=".13"/>
   <path d="M940 820Q1000 560 1230 620T1480 340" fill="none" stroke="var(--dp-warm)" strokeWidth="35" opacity=".15"/>
  </g>
  <g filter="url(#sky-fine)" opacity=".16"><path d="M-60 70Q220 240 420 105T880 65" stroke="var(--dp-mid)" strokeWidth="120" fill="none"/><path d="M950 820Q1050 580 1230 620T1480 340" stroke="var(--dp-cool)" strokeWidth="100" fill="none"/></g>
  <g className="sky-distance">
   <g transform="translate(1120 132) rotate(-24)">
    <ellipse rx="280" ry="105" fill="url(#sky-core)"/>
    <g filter="url(#sky-cloud)"><path d="M-300 0Q-80 -63 0 0T310 0" stroke="url(#sky-ribbon)" strokeWidth="25" fill="none" opacity=".35"/></g>
    <ellipse rx="145" ry="10" fill="url(#sky-core)"/>
   </g>
   {Array.from({length:220},(_,i)=>{const u=((i*73.19)%100)/100,v=((i*31.17)%100)/100;return <circle key={i} cx={u*1400} cy={v*800} r={i%29===0?1.1:.45} fill={i%3?'var(--dp-mid)':'var(--dp-warm)'} opacity={.12+(i%7)*.045}/>;})}
   {[{x:1170,y:122},{x:190,y:658},{x:1310,y:515}].map(p=><g key={p.x} transform={`translate(${p.x} ${p.y})`}><circle r="22" fill="url(#sky-core)"/><path d="M-6 0H6M0 -6V6" stroke="var(--dp-warm)" strokeWidth=".5" opacity=".7"/><circle r="1" fill="#f4f1ed"/></g>)}
  </g>
 </svg>;
});
