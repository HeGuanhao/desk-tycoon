// The same miniature appears on the card, in the shop and on its detail page.
// Plain fills keep the drawings self-contained when several copies share a page.
const art = {
  bodyguard: `<g transform="rotate(-7 42 35)">
    <rect x="17" y="5" width="50" height="60" rx="8" fill="#12857f" stroke="#13475b" stroke-width="3"/>
    <rect x="20" y="8" width="44" height="54" rx="6" fill="none" stroke="#ffe299" stroke-width="3"/>
    <path d="M42 14q7 5 17 6v12q0 15-17 23-17-8-17-23V20q10-1 17-6" fill="#ffc34c" stroke="#ffecae" stroke-width="2"/>
    <g fill="#814522"><ellipse cx="33" cy="32" rx="2.8" ry="3.7"/><ellipse cx="39" cy="27" rx="2.8" ry="3.7"/>
    <ellipse cx="46" cy="27" rx="2.8" ry="3.7"/><ellipse cx="52" cy="32" rx="2.8" ry="3.7"/>
    <path d="M34 40q8-15 16 0q3 7-8 4-11 3-8-4"/></g></g>`,
  clean: `<g transform="rotate(6 42 35)">
    <rect x="6" y="8" width="72" height="55" rx="10" fill="#ac5b25"/>
    <rect x="6" y="5" width="72" height="55" rx="10" fill="#ffc954"/>
    <rect x="10" y="9" width="64" height="47" rx="7" fill="#0b947d" stroke="#fff2ba" stroke-width="1.5"/>
    <path d="m40 33 18-17" stroke="#a8581b" stroke-width="7"/>
    <path d="m40 31 18-17" stroke="#ffda62" stroke-width="6"/>
    <path d="m43 28 14-14" stroke="#fff5bc" stroke-width="1.6"/>
    <path d="m36 29 8 8-7 14q-13 0-19-13z" fill="#ffd35b" stroke="#ac6020" stroke-width="2"/>
    <path d="m24 42 9-5m-4 10 8-8m-3 10 6-8" fill="none" stroke="#dd8821" stroke-width="2.4"/>
    <path d="m35 28 11 10" stroke="#9e541d" stroke-width="7"/>
    <path d="m35 27 11 10" stroke="#ffbb30" stroke-width="5"/>
    <path d="m35 26 10 9" stroke="#fff5bd" stroke-width="1.8"/>
    <path d="m28 13 2.2 6.2L37 22l-6.8 2.3L28 31l-2.5-6.7L19 22l6.5-2.8zM60 32l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ffe68a"/>
  </g>`,
  bail: `<g transform="rotate(-7 42 36)">
    <rect x="5" y="10" width="74" height="52" rx="9" fill="#97501c"/>
    <rect x="5" y="7" width="74" height="52" rx="9" fill="#ffce62"/>
    <rect x="9" y="11" width="66" height="44" rx="6" fill="#148883" stroke="#ffefb3" stroke-width="1.5"/>
    <path d="M31 32q-7-9-18-10-1 8 6 11-2 5 5 6 1 7 10 1M52 32q7-9 18-10 1 8-6 11 2 5-5 6-1 7-10 1" fill="#ebffff" stroke="#a5dddb" stroke-width="1.7"/>
    <g transform="rotate(21 42 33)" stroke="#a35613" stroke-width="2">
      <path d="M39 29h6v7h7v5h-7v3h6v5h-6v2h-6z" fill="#ffc443"/>
      <circle cx="42" cy="24" r="10" fill="#ffce62"/>
      <circle cx="42" cy="24" r="4.6" fill="#127c77" stroke="#fff1a1"/>
      <path d="M34 23q1-7 9-7m-2 19v13" fill="none" stroke="#fff7b9"/>
    </g>
    <path d="m22 13 1.7 4.3L28 19l-4.3 1.7L22 25l-1.7-4.3L16 19l4.3-1.7zm41 27 1.7 4.3L69 46l-4.3 1.7L63 52l-1.7-4.3L57 46l4.3-1.7z" fill="#ffec8f"/>
  </g>`,
  steal: `<path d="M13 33 10 9q13-4 23 9h18Q62 4 74 9l-3 24" fill="#514565"/>
    <path d="m16 27-1-12 12 6m41 6 1-12-12 6" fill="#ffa993"/>
    <path d="M4 40q4-19 27-24l11 6 11-6q23 5 27 24-13 16-38 18Q17 56 4 40" fill="#ad94d1"/>
    <path d="M6 39q16-18 36-7 20-11 36 7L54 55H30z" fill="#3e3157"/>
    <path d="M20 34q11-2 16 9-10 2-16-9m44 0q-11-2-16 9 10 2 16-9" fill="#fff6ea"/>
    <path d="M19 47q6 2 14-4l9-7 9 7q8 6 14 4-24 22-46 0" fill="#fff3e5"/>
    <path d="M36 45q6-3 12 0-6 10-12 0" fill="#452b56"/>
    <circle cx="61" cy="52" r="14" fill="#ffca42" stroke="#ba6527" stroke-width="3"/>
    <path d="m61 43 7 9-7 9-7-9z" fill="#fff1ad"/>
    <path d="m14 51 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ffe587"/>`,
  bike: `<g fill="#f9ffff" stroke="#264956" stroke-width="4.5">
     <circle cx="20" cy="47" r="14"/><circle cx="64" cy="47" r="14"/></g>
    <path d="M20 47 32 26 42 47H20m22 0 12-22H32" fill="none" stroke="#da6b22" stroke-width="5"/>
    <path d="m20 45 11-19h22" stroke="#ffbf4a" fill="none" stroke-width="2"/>
    <path d="m32 28-3-8m35 27L51 15h9q7 0 4 6" stroke="#37606b" stroke-width="4" fill="none"/>
    <path d="M23 19h12" stroke="#243e48" stroke-width="6"/><circle cx="41" cy="47" r="6" fill="#437278"/>
    <path d="m41 47 4 7h5" fill="none" stroke="white" stroke-width="2.5"/>`,
  car: `<path d="M9 34 16 21q3-7 10-7h30q7 0 10 7l8 13z" fill="#247993"/>
    <path d="M16 34 24 18h32q5 0 7 5l5 11z" fill="#c6eef0"/>
    <path d="m25 20 10-1-10 14-6 0z" fill="#fff"/><path d="M46 17 43 34" stroke="#267e98" stroke-width="4"/>
    <path d="M6 38q0-6 7-6h57q8 0 9 8l1 10-6 4H9l-5-3z" fill="#258aad"/>
    <path d="M7 37h67q4 0 5 6H5z" fill="#4ebcd5"/>
    <path d="M8 50h68" stroke="#215871" stroke-width="6"/><rect x="69" y="37" width="10" height="7" rx="3" fill="#ffe697"/>
    <path d="M6 37h8v7H5" fill="#f88050"/>
    <g fill="#c0dae4" stroke="#213b4c" stroke-width="6"><circle cx="21" cy="52" r="8"/><circle cx="62" cy="52" r="8"/></g>`,
  plan: `<path d="M12 45V26l28-15 29 15v24L40 63z" fill="#318d85"/>
    <path d="M12 24 40 10l29 14v22L40 60 12 46z" fill="#99d5c1" stroke="#297971" stroke-width="3"/>
    <path d="M13 24 40 37v23L13 46z" fill="#e0f7ef"/>
    <path d="M13 24 40 10l28 14-28 14z" fill="#fff"/>
    <g fill="#225b62"><ellipse cx="40" cy="24" rx="6" ry="3.8"/><circle cx="21" cy="35" r="3.5"/><circle cx="32" cy="47" r="3.5"/><circle cx="48" cy="47" r="3.5"/><circle cx="55" cy="40" r="3.5"/><circle cx="62" cy="33" r="3.5"/></g>
    <path d="M58 12h12v12m0-12L58 24" stroke="#e79724" stroke-width="5" fill="none"/>`,
  reverse: `<path d="M20 47V33a23 23 0 0 1 46 0v21" stroke="#216c70" stroke-width="16" fill="none"/>
    <path d="M20 44V31a23 23 0 0 1 46 0v21" stroke="#39aa90" stroke-width="11" fill="none"/>
    <path d="M19 32A23 23 0 0 1 60 17" stroke="#9ae1c9" stroke-width="3" fill="none"/>
    <path d="M4 38h33L20 60z" fill="#ffc15a" stroke="#ad671a" stroke-width="3"/>
    <path d="M10 41h20" stroke="#ffea99" stroke-width="3"/>`,
  meet: `<path d="m23 34-6 24m44-24 6 24M9 58h17m33 0h17" stroke="#405465" stroke-width="6"/>
    <g fill="#ffb83a" stroke="#f18736" stroke-width="3"><circle cx="23" cy="16" r="6"/><circle cx="61" cy="16" r="6"/></g>
    <rect x="6" y="22" width="72" height="21" rx="4" fill="#d75038" stroke="#9b3c26" stroke-width="2"/>
    <path d="m8 39 13-16h12L17 41H8zm20 2 16-18h12L40 41zm23 0 16-18h9v4L63 41z" fill="#fff9e8"/>
    <path d="M8 42h68" stroke="#8b321e" stroke-width="3"/>`,
  pit: `<path d="M14 43q3-21 28-21t28 21z" fill="#596577"/>
    <path d="M23 34q6-10 17-9" fill="none" stroke="#969eb0" stroke-width="4"/>
    <rect x="31" y="17" width="22" height="11" rx="5" fill="#b03128"/>
    <ellipse cx="42" cy="18" rx="11" ry="4" fill="#ff6952"/>
    <rect x="9" y="40" width="66" height="17" rx="8" fill="#303e50"/><path d="M11 44h62" stroke="#ffb548" stroke-width="5"/>
    <path d="m20 41-5 6m20-6-5 6m20-6-5 6m20-6-5 6" stroke="#725046" stroke-width="5"/>
    <path d="m22 18-5-6m45 6 5-7M42 9V5" stroke="#e65a32" stroke-width="4"/>`,
  lower: `<path d="M12 16h33v43H12z" fill="#f9faf3" stroke="#706b68" stroke-width="3"/>
    <path d="m45 16 10-6v43l-10 6z" fill="#baaea0"/><path d="m12 16 10-7h34l-11 7z" fill="#e78a52"/>
    <path d="M21 25h4m8 0h4m-16 11h4m8 0h4m-16 11h4m8 0h4" stroke="#6e94a2" stroke-width="6"/>
    <path d="M57 20h13v21h9L64 60 47 41h10z" fill="#ee7046" stroke="#aa482b" stroke-width="3"/>
    <path d="M60 24v17" stroke="#ffd292" stroke-width="3"/>`,
  wreck: `<path d="M12 58h27m-23 0L28 11l9 47M24 25 34 40H20l15 16" fill="none" stroke="#b8712b" stroke-width="5"/>
    <path d="M10 16h60l-8 9H10z" fill="#ffbd44" stroke="#a15b22" stroke-width="3"/>
    <path d="M61 20v19" stroke="#4c525f" stroke-width="4"/>
    <circle cx="61" cy="47" r="14" fill="#314055"/>
    <path d="M53 43q2-5 8-5" stroke="#95adbe" stroke-width="4" fill="none"/>
    <path d="m43 47 2 4m-2 8-5 2" stroke="#e87946" stroke-width="3"/>`,
  take: `<path d="M12 32 33 13l20 19v23H12z" fill="#f7f8ff" stroke="#7261aa" stroke-width="3"/>
    <path d="m8 33 25-22 24 21" stroke="#826ac0" stroke-width="7" fill="none"/>
    <rect x="22" y="35" width="11" height="20" rx="2" fill="#9c91c7"/>
    <path d="m62 34-23 22 6 6 6-6 5 4 6-6-4-5 10-10z" fill="#ffbd4d" stroke="#ac632d" stroke-width="2.5"/>
    <circle cx="66" cy="32" r="10.5" fill="#ffcc61" stroke="#ad6a26" stroke-width="3"/>
    <circle cx="68" cy="30" r="3.5" fill="#f9f2e5"/>`,
  build: `<path d="M13 33 36 13l23 20v25H13z" fill="#fffbec" stroke="#62548e" stroke-width="3"/>
    <path d="M7 33 35 10l29 23" stroke="#7959ac" stroke-width="7" fill="none"/>
    <path d="M10 29 35 9l25 20" stroke="#b693ed" stroke-width="3" fill="none"/>
    <rect x="20" y="35" width="13" height="13" rx="2" fill="#91b8c7"/><path d="M40 58V37h12v21" fill="#8471ad"/>
    <circle cx="62" cy="44" r="17" fill="#189471" stroke="white" stroke-width="3"/>
    <path d="M62 35v18m-9-9h18" stroke="white" stroke-width="5"/>`,
  guard: `<path d="M42 6q10 8 27 10v12q0 23-27 36-27-13-27-36V16Q32 14 42 6z" fill="#4795c7" stroke="#315b8c" stroke-width="3.5"/>
    <path d="M42 11q-9 6-22 8v9q0 20 22 31z" fill="#85cae7"/>
    <path d="M42 11q9 6 22 8v9q0 20-22 31" fill="none" stroke="#c2e0f7" stroke-width="2"/>
    <path d="m28 34 10 10 18-20" stroke="#246495" stroke-width="8" fill="none"/>
    <path d="m28 32 10 10 18-20" stroke="#fff" stroke-width="6" fill="none"/>`,
  pass: `<g transform="rotate(-14 42 34)"><path d="M10 16h64v12q-10 7 0 14v12H10V42q10-7 0-14z" fill="#6eaace" stroke="#306287" stroke-width="3"/>
    <path d="M25 17v36" stroke="#ebfaff" stroke-dasharray="4 5" stroke-width="3"/>
    <circle cx="48" cy="35" r="14" fill="#ffd77d" stroke="#fcaf40" stroke-width="3"/>
    <path d="m42 28 6 6 6-6m-6 6v10m-5-8h10m-10 4h10" stroke="#ae6425" fill="none" stroke-width="2.6"/>
    <path d="M34 49 62 21" stroke="#fff" stroke-width="5"/></g>`,
  proof: `<rect x="10" y="15" width="64" height="40" rx="6" fill="#f9ffff" stroke="#467097" stroke-width="3"/>
    <path d="M11 24v-3q0-5 6-5h50q6 0 6 5v3" fill="#689fc8"/>
    <circle cx="27" cy="34" r="6" fill="#5994be"/><path d="M17 47q2-8 10-8t10 8z" fill="#5994be"/>
    <path d="M42 31h20m-20 6h11" stroke="#98bad3" stroke-width="3"/>
    <circle cx="62" cy="47" r="15" fill="#30a582" stroke="white" stroke-width="3"/>
    <path d="m55 47 5 5 9-11" stroke="#fff" stroke-width="4.5" fill="none"/>`,
}

export function itemArt(id) {
  return `<svg aria-hidden="true" viewBox="0 0 84 72" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="42" cy="60" rx="30" ry="5" fill="currentColor" opacity=".14"/>${art[id]}</svg>`
}
