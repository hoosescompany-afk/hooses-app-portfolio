/* ============================================================================
   HOOSES — ICONES
   Estilo unico: grelha 24, traco 1.6, pontas e juntas redondas, sem preenchimento.
   O sprite e injetado no documento; usar com:
     <svg class="o-icon"><use href="#i-send"></use></svg>
   ou, em JS: Hooses.icon("send", "o-icon o-icon--lg")
   ========================================================================== */
(function (global) {
  "use strict";

  var P = {
    /* --- Navegacao e estrutura ------------------------------------------- */
    home: '<path d="M3.5 10.6 12 3.6l8.5 7v9.4a1 1 0 0 1-1 1h-4.3v-5.3a3.2 3.2 0 0 0-6.4 0V21H4.5a1 1 0 0 1-1-1z"/>',
    chat: '<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6.2L7 19.3V15.5h-.5a2 2 0 0 1-2-2z"/>',
    layers: '<path d="M12 3.4 21 8l-9 4.6L3 8z"/><path d="M3.2 12.2 12 16.7l8.8-4.5"/><path d="M3.2 16.2 12 20.7l8.8-4.5"/>',
    tasks: '<circle cx="12" cy="12" r="8.6"/><path d="M8.4 12.2l2.6 2.6 4.6-5.2"/>',
    grid: '<rect x="3.6" y="3.6" width="7" height="7" rx="2"/><rect x="13.4" y="3.6" width="7" height="7" rx="2"/><rect x="3.6" y="13.4" width="7" height="7" rx="2"/><rect x="13.4" y="13.4" width="7" height="7" rx="2"/>',
    folder: '<path d="M3.5 7.3a2 2 0 0 1 2-2h3.2l2 2.6h7.8a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    file: '<path d="M13.4 3.5H7.6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8.8a2 2 0 0 0 2-2V8.6z"/><path d="M13.4 3.5v5.1h5"/>',
    fileText: '<path d="M13.4 3.5H7.6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8.8a2 2 0 0 0 2-2V8.6z"/><path d="M13.4 3.5v5.1h5"/><path d="M8.8 13h6.4M8.8 16.4h4.4"/>',
    book: '<path d="M5 4.6A1.6 1.6 0 0 1 6.6 3h10.8a1 1 0 0 1 1 1v13.4a1 1 0 0 1-1 1H6.6A1.6 1.6 0 0 0 5 20z"/><path d="M5 4.6V20"/>',
    calendar: '<rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.4"/><path d="M3.6 9.8h16.8M8.4 3.4v3.4M15.6 3.4v3.4"/>',
    history: '<path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1"/><path d="M3.4 4.4v4.4h4.4"/><path d="M12 7.6V12l3 1.8"/>',
    menu: '<path d="M4.2 7.2h15.6M4.2 12h15.6M4.2 16.8h15.6"/>',

    /* --- Accoes ----------------------------------------------------------- */
    search: '<circle cx="11" cy="11" r="7.1"/><path d="M16.3 16.3 20.8 20.8"/>',
    plus: '<path d="M12 5.2v13.6M5.2 12h13.6"/>',
    plusSquare: '<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4.4"/><path d="M12 8.4v7.2M8.4 12h7.2"/>',
    minus: '<path d="M5.2 12h13.6"/>',
    close: '<path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8"/>',
    check: '<path d="M4.8 12.6 9.6 17.4 19.2 6.9"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M8.4 12.2l2.6 2.6 4.6-5.2"/>',
    xCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8"/>',
    arrowUp: '<path d="M12 19.2V5.2"/><path d="M6.2 11 12 5.2 17.8 11"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="M11 6.2 5.2 12 11 17.8"/>',
    arrowRight: '<path d="M5 12h14"/><path d="M13 6.2 18.8 12 13 17.8"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8.6 7H17v8.4"/>',
    arrowDown: '<path d="M12 4.8v14"/><path d="M6.2 13 12 18.8 17.8 13"/>',
    sort: '<path d="M7.6 4.4v15.2"/><path d="M4.2 8 7.6 4.4 11 8"/><path d="M16.4 19.6V4.4"/><path d="M13 16l3.4 3.6L19.8 16"/>',
    branch: '<circle cx="7" cy="5.6" r="2.4"/><circle cx="7" cy="18.4" r="2.4"/><circle cx="17" cy="9.4" r="2.4"/><path d="M7 8v8"/><path d="M17 11.8c0 3.2-2.6 4.2-5.2 4.6"/>',
    share: '<circle cx="17.4" cy="5.8" r="2.6"/><circle cx="6.6" cy="12" r="2.6"/><circle cx="17.4" cy="18.2" r="2.6"/><path d="M8.9 10.7 15.1 7.1"/><path d="M8.9 13.3l6.2 3.6"/>',
    chevronDown: '<path d="M5.4 9.2 12 15.8l6.6-6.6"/>',
    chevronUp: '<path d="M5.4 14.8 12 8.2l6.6 6.6"/>',
    chevronRight: '<path d="M9.2 5.4 15.8 12 9.2 18.6"/>',
    chevronLeft: '<path d="M14.8 5.4 8.2 12l6.6 6.6"/>',
    enter: '<path d="M19.2 5v5.6a3.2 3.2 0 0 1-3.2 3.2H5"/><path d="M9.2 18 5 13.8 9.2 9.6"/>',
    copy: '<rect x="8.8" y="8.8" width="11.4" height="11.4" rx="2.6"/><path d="M5.6 15.2h-.4A2.2 2.2 0 0 1 3 13V5.2A2.2 2.2 0 0 1 5.2 3H13a2.2 2.2 0 0 1 2.2 2.2v.4"/>',
    edit: '<path d="M4 20.2l.9-3.6a2 2 0 0 1 .53-.94L15.9 5.15a2.3 2.3 0 0 1 3.25 3.25L8.84 18.72a2 2 0 0 1-.94.53z"/><path d="M14.4 6.6 17.7 9.9"/>',
    trash: '<path d="M4.6 6.6h14.8"/><path d="M9.6 6.6V5.1A1.6 1.6 0 0 1 11.2 3.5h1.6a1.6 1.6 0 0 1 1.6 1.6v1.5"/><path d="M6.6 6.6 7.5 19a2 2 0 0 0 2 1.9h5a2 2 0 0 0 2-1.9l.9-12.4"/>',
    download: '<path d="M12 4.2v11.4"/><path d="M7.6 11.2 12 15.6l4.4-4.4"/><path d="M4.6 19.6h14.8"/>',
    upload: '<path d="M12 15.8V4.4"/><path d="M7.6 8.8 12 4.4l4.4 4.4"/><path d="M4.6 19.6h14.8"/>',
    uploadCloud: '<path d="M7.6 17.6a4.5 4.5 0 0 1-.6-8.95 6 6 0 0 1 11.55 1.7 4 4 0 0 1-1.15 7.25"/><path d="M12 20.8v-8.2"/><path d="M9.2 15.4 12 12.6l2.8 2.8"/>',
    refresh: '<path d="M20.4 12a8.4 8.4 0 0 1-14.5 5.8L3.6 15.6"/><path d="M3.6 12a8.4 8.4 0 0 1 14.5-5.8l2.3 2.2"/><path d="M20.4 4.4v4.4H16"/><path d="M3.6 19.6v-4.4H8"/>',
    stop: '<rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2.6"/>',
    play: '<path d="M7.8 5.1v13.8l11.4-6.9z"/>',
    pause: '<rect x="7" y="5.2" width="3.6" height="13.6" rx="1.6"/><rect x="13.4" y="5.2" width="3.6" height="13.6" rx="1.6"/>',
    maximize: '<path d="M9.2 4.4H4.4V9.2"/><path d="M14.8 4.4h4.8V9.2"/><path d="M19.6 14.8v4.8h-4.8"/><path d="M4.4 14.8v4.8h4.8"/>',
    externalLink: '<path d="M13.8 4.4h5.8v5.8"/><path d="M19.6 4.4 11 13"/><path d="M17.8 14.2v4.2a1.8 1.8 0 0 1-1.8 1.8H5.6a1.8 1.8 0 0 1-1.8-1.8V8a1.8 1.8 0 0 1 1.8-1.8h4.2"/>',
    link: '<path d="M10.2 13.8a3.8 3.8 0 0 0 5.6.3l2.6-2.6a3.8 3.8 0 1 0-5.4-5.4l-1.5 1.5"/><path d="M13.8 10.2a3.8 3.8 0 0 0-5.6-.3l-2.6 2.6a3.8 3.8 0 1 0 5.4 5.4l1.5-1.5"/>',
    more: '<circle cx="5.4" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18.6" cy="12" r="1.5"/>',
    moreVertical: '<circle cx="12" cy="5.4" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="18.6" r="1.5"/>',
    filter: '<path d="M3.8 5.6h16.4l-6.6 7.7v5.3l-3.2 1.8v-7.1z"/>',
    pin: '<path d="M9.4 3.8h5.2l-.7 5.4 3.3 3.1H6.8l3.3-3.1z"/><path d="M12 12.3v7.9"/>',
    star: '<path d="m12 3.8 2.6 5.3 5.8.85-4.2 4.1 1 5.8-5.2-2.75-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z"/>',
    eye: '<path d="M2.6 12S6.2 5.6 12 5.6 21.4 12 21.4 12 17.8 18.4 12 18.4 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="3.1"/>',

    /* --- Feedback --------------------------------------------------------- */
    info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2"/><path d="M12 7.9v.01"/>',
    alertCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6v5"/><path d="M12 16.1v.01"/>',
    alertTriangle: '<path d="M10.28 4.3 2.62 17.5a2 2 0 0 0 1.72 3h15.32a2 2 0 0 0 1.72-3L13.72 4.3a2 2 0 0 0-3.44 0z"/><path d="M12 9.6v4"/><path d="M12 17.1v.01"/>',
    loader: '<path d="M12 3.4a8.6 8.6 0 1 1-8.6 8.6"/>',
    lock: '<rect x="4.6" y="10.2" width="14.8" height="10.2" rx="2.6"/><path d="M8.2 10.2V7.6a3.8 3.8 0 0 1 7.6 0v2.6"/>',
    shield: '<path d="M12 3.2 4.8 6.1v5.3c0 4.3 2.9 8.2 7.2 9.4 4.3-1.2 7.2-5.1 7.2-9.4V6.1z"/><path d="M9.2 11.9l2 2 3.6-4"/>',

    /* --- IA e plataforma -------------------------------------------------- */
    sparkles: '<path d="M12 3.4 13.8 8.2 18.6 10 13.8 11.8 12 16.6 10.2 11.8 5.4 10 10.2 8.2z"/><path d="M18.4 15.4l.75 1.85 1.85.75-1.85.75L18.4 20.6l-.75-1.85-1.85-.75 1.85-.75z"/>',
    cpu: '<rect x="4.6" y="4.6" width="14.8" height="14.8" rx="3.2"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.6"/><path d="M9.4 1.8v2.8M14.6 1.8v2.8M9.4 19.4v2.8M14.6 19.4v2.8M1.8 9.4h2.8M1.8 14.6h2.8M19.4 9.4h2.8M19.4 14.6h2.8"/>',
    mic: '<rect x="9" y="3" width="6" height="11.2" rx="3"/><path d="M5.2 11.4a6.8 6.8 0 0 0 13.6 0"/><path d="M12 18.2v2.8"/>',
    attach: '<path d="M19.6 11.2 12.3 18.5a4.6 4.6 0 0 1-6.5-6.5l7.7-7.7a3.1 3.1 0 1 1 4.4 4.4l-7.6 7.6a1.55 1.55 0 0 1-2.2-2.2l6.9-6.9"/>',
    image: '<rect x="3.6" y="4.4" width="16.8" height="15.2" rx="3.2"/><circle cx="8.8" cy="9.6" r="1.7"/><path d="M4 17.4l4.5-4.5a2.1 2.1 0 0 1 2.95 0L17 18.4"/>',
    imagePlus: '<path d="M20.4 12.6V7.6a3.2 3.2 0 0 0-3.2-3.2H6.8a3.2 3.2 0 0 0-3.2 3.2v8.8a3.2 3.2 0 0 0 3.2 3.2h5.4"/><circle cx="8.8" cy="9.6" r="1.7"/><path d="M4 16.6l4.4-4.4a2.1 2.1 0 0 1 2.95 0l2.85 2.85"/><path d="M17.6 15.2v5.4M14.9 17.9h5.4"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8"/><ellipse cx="12" cy="12" rx="3.6" ry="8.6"/>',
    globeSearch: '<circle cx="11" cy="11" r="7.6"/><path d="M3.4 11h15.2"/><ellipse cx="11" cy="11" rx="3.2" ry="7.6"/><path d="M16.8 16.8 21 21"/>',
    scan: '<path d="M4 9V6.4A2.4 2.4 0 0 1 6.4 4H9"/><path d="M15 4h2.6A2.4 2.4 0 0 1 20 6.4V9"/><path d="M20 15v2.6a2.4 2.4 0 0 1-2.4 2.4H15"/><path d="M9 20H6.4A2.4 2.4 0 0 1 4 17.6V15"/><path d="M12 9.6v4.8M9.6 12h4.8"/>',
    beaker: '<path d="M9.4 3.4v5.4L4.8 17.2a2.2 2.2 0 0 0 1.9 3.3h10.6a2.2 2.2 0 0 0 1.9-3.3L14.6 8.8V3.4"/><path d="M8.2 3.4h7.6"/><path d="M7.2 14.4h9.6"/>',
    code: '<path d="M9.2 17.6 3.6 12l5.6-5.6"/><path d="M14.8 6.4 20.4 12l-5.6 5.6"/>',
    terminal: '<rect x="3.4" y="4.4" width="17.2" height="15.2" rx="3.2"/><path d="M7.4 9.6 10.6 12.8 7.4 16"/><path d="M13 16h4"/>',
    database: '<ellipse cx="12" cy="6.2" rx="7.6" ry="3.1"/><path d="M4.4 6.2v11.6c0 1.7 3.4 3.1 7.6 3.1s7.6-1.4 7.6-3.1V6.2"/><path d="M4.4 12c0 1.7 3.4 3.1 7.6 3.1s7.6-1.4 7.6-3.1"/>',
    wand: '<path d="M3.6 20.4 13.4 10.6"/><path d="M16.4 3.2v3.4M14.7 4.9h3.4"/><path d="M19.2 10.4v2.8M17.8 11.8h2.8"/><path d="m14.2 6.6 3.2 3.2"/>',
    zap: '<path d="M13.6 2.6 4.8 13.6h6.1l-1.1 7.8 8.8-11h-6.1z"/>',
    thumbUp: '<path d="M7.2 20.6V10.2l4.1-6.8a1.8 1.8 0 0 1 3.3 1.3l-.8 4.1h4.6a2 2 0 0 1 1.96 2.4l-1.36 6.9a2 2 0 0 1-1.96 1.6z"/><path d="M7.2 10.2H4.6a1.2 1.2 0 0 0-1.2 1.2v8a1.2 1.2 0 0 0 1.2 1.2h2.6"/>',
    thumbDown: '<g transform="rotate(180 12 12)"><path d="M7.2 20.6V10.2l4.1-6.8a1.8 1.8 0 0 1 3.3 1.3l-.8 4.1h4.6a2 2 0 0 1 1.96 2.4l-1.36 6.9a2 2 0 0 1-1.96 1.6z"/><path d="M7.2 10.2H4.6a1.2 1.2 0 0 0-1.2 1.2v8a1.2 1.2 0 0 0 1.2 1.2h2.6"/></g>',
    users: '<circle cx="9.2" cy="8.2" r="3.7"/><path d="M2.8 20.2a6.4 6.4 0 0 1 12.8 0"/><path d="M16.2 4.9a3.7 3.7 0 0 1 0 6.6"/><path d="M17.5 14.3a6.4 6.4 0 0 1 3.7 5.9"/>',
    user: '<circle cx="12" cy="8" r="4.1"/><path d="M4.4 20.6a7.6 7.6 0 0 1 15.2 0"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 6.8V12l3.4 2"/>',
    bell: '<path d="M18.2 9.4a6.2 6.2 0 1 0-12.4 0c0 5.1-2.1 6.3-2.1 6.3h16.6s-2.1-1.2-2.1-6.3z"/><path d="M10.2 19.2a2.1 2.1 0 0 0 3.6 0"/>',
    settings: '<path d="M3.6 8h8.2M15.4 8h5"/><path d="M3.6 16h3.8M11 16h9.4"/><circle cx="13.6" cy="8" r="2.4"/><circle cx="9.2" cy="16" r="2.4"/>',
    command: '<path d="M8.4 3.6a2.4 2.4 0 1 1 2.4 2.4H8.4zM15.6 3.6a2.4 2.4 0 1 0-2.4 2.4h2.4zM8.4 20.4a2.4 2.4 0 1 0 2.4-2.4H8.4zM15.6 20.4a2.4 2.4 0 1 1-2.4-2.4h2.4z"/><rect x="8.4" y="8.4" width="7.2" height="7.2" rx="1.2"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.2M12 19v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.8 12H5M19 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6"/>',
    /* --- Arrendamento ----------------------------------------------------- */
    building: '<path d="M4.6 20.6V5.4a1.9 1.9 0 0 1 1.9-1.9h5.6a1.9 1.9 0 0 1 1.9 1.9v15.2"/><path d="M14 20.6V10.2h3.5a1.9 1.9 0 0 1 1.9 1.9v8.5"/><path d="M3.2 20.6h17.6"/><path d="M7.6 7.8h3.2M7.6 11.4h3.2M7.6 15h3.2"/>',
    bed: '<path d="M3.4 4.8v14.4"/><path d="M3.4 9.2h15.4a1.8 1.8 0 0 1 1.8 1.8v8.2"/><path d="M3.4 16.4h17.2"/><path d="M7.4 9.2v7.2"/>',
    key: '<circle cx="8" cy="16" r="4.6"/><path d="M11.3 12.7 20.4 3.6"/><path d="m15.8 8.2 2.6 2.6M18.4 5.6l2.6 2.6"/>',
    euro: '<path d="M17.8 6.6A6.4 6.4 0 0 0 8.2 8.8a8.8 8.8 0 0 0 0 6.4 6.4 6.4 0 0 0 9.6 2.2"/><path d="M4.6 10.6h8.6M4.6 13.8h8.6"/>',
    receipt: '<path d="M5.6 3.4h12.8v17.2l-2.1-1.4-2.2 1.4-2.1-1.4-2.2 1.4-2.1-1.4-2.1 1.4z"/><path d="M8.8 8h6.4M8.8 11.6h6.4M8.8 15.2h3.6"/>',
    contract: '<path d="M13.4 3.5H7.6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8.8a2 2 0 0 0 2-2V8.6z"/><path d="M13.4 3.5v5.1h5"/><path d="M8.8 15.8c1 0 1.3-2.6 2.2-2.6s1 2.6 2 2.6c.7 0 1-.8 1.4-.8"/>',
    wrench: '<path d="M14.9 6.6a1 1 0 0 0 0 1.4l1.4 1.4a1 1 0 0 0 1.4 0l3.4-3.4a5.6 5.6 0 0 1-7.4 7.4l-6.5 6.5a2 2 0 0 1-2.8-2.8l6.5-6.5a5.6 5.6 0 0 1 7.4-7.4z"/>',
    mapPin: '<path d="M19 10.4c0 5.2-7 10.6-7 10.6s-7-5.4-7-10.6a7 7 0 0 1 14 0z"/><circle cx="12" cy="10.2" r="2.6"/>',
    bath: '<path d="M3.8 12.4h16.4V15a4.4 4.4 0 0 1-4.4 4.4H8.2A4.4 4.4 0 0 1 3.8 15z"/><path d="M6.6 12.4V6.4a2.2 2.2 0 0 1 4.1-1"/><path d="m7 19.4-1 1.8M17 19.4l1 1.8"/>',
    ruler: '<path d="m4.6 14.8 10.2-10.2a1.6 1.6 0 0 1 2.3 0l2.3 2.3a1.6 1.6 0 0 1 0 2.3L9.2 19.4a1.6 1.6 0 0 1-2.3 0l-2.3-2.3a1.6 1.6 0 0 1 0-2.3z"/><path d="m8.4 11 1.8 1.8M11.4 8l1.8 1.8M14.4 5l1.8 1.8"/>',
    phone: '<path d="M8.2 3.8 9.9 8l-2 1.6a12 12 0 0 0 6.5 6.5l1.6-2 4.2 1.7v3a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 3.2 6a2 2 0 0 1 2-2.2z"/>',
    moon: '<path d="M20.4 13.4A8.6 8.6 0 0 1 10.6 3.6a8.6 8.6 0 1 0 9.8 9.8z"/>',

    /* --- Gestao: a aplicacao de arrendamento ------------------------------ */
    eyeOff: '<path d="M3.4 3.4 20.6 20.6"/><path d="M10.2 5.9A9.6 9.6 0 0 1 12 5.6c5.8 0 9.4 6.4 9.4 6.4a16.7 16.7 0 0 1-3.2 3.9"/><path d="M6.4 6.5A16.4 16.4 0 0 0 2.6 12s3.6 6.4 9.4 6.4a9.2 9.2 0 0 0 4-.9"/><path d="M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4"/>',
    logOut: '<path d="M9.4 4.6H6.2a2 2 0 0 0-2 2v10.8a2 2 0 0 0 2 2h3.2"/><path d="M15.2 15.6 18.8 12l-3.6-3.6"/><path d="M18.8 12H9.6"/>',
    mail: '<rect x="3.4" y="5.4" width="17.2" height="13.2" rx="2.6"/><path d="m3.8 7.4 8.2 5.6 8.2-5.6"/>',
    creditCard: '<rect x="3.4" y="5.6" width="17.2" height="12.8" rx="2.6"/><path d="M3.4 10h17.2"/><path d="M7 14.6h3.6"/>',
    droplet: '<path d="M12 3.6s6 6.3 6 10.6a6 6 0 0 1-12 0c0-4.3 6-10.6 6-10.6z"/>',
    /* Desenhada para o gas. Ao lado da gota tem de se distinguir dela a 16 px,
       e o que a distingue nao e o contorno - e o bico a curvar para um lado e
       a lingua la dentro. Sem a lingua le-se uma gota com um entalhe. */
    chama: '<path d="M11 3.2c.3 2.3 1.4 3.6 3 5.2 1.7 1.7 2.6 3.3 2.6 5.3a5.6 5.6 0 0 1-11.2 0c0-1.7.7-3.1 1.9-4.3.2 1.1.8 1.8 1.7 2.1-.7-2.9-.3-5.4 2-8.3z"/><path d="M12 14.2c1.1 1.4 1.7 2.1 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.9.6-1.6 1.7-3z"/>',
    wifi: '<path d="M2.8 9.2a13.6 13.6 0 0 1 18.4 0"/><path d="M6 12.6a9 9 0 0 1 12 0"/><path d="M9.2 16a4.4 4.4 0 0 1 5.6 0"/><path d="M12 19.4v.01"/>',
    print: '<path d="M7 9V4.6h10V9"/><rect x="3.6" y="9" width="16.8" height="7.6" rx="2.2"/><path d="M7 14h10v5.4H7z"/>',
    trendingUp: '<path d="M3.6 16.8 9.4 11l3.6 3.6 7.4-7.4"/><path d="M15.4 7.2h5v5"/>',
    trendingDown: '<path d="M3.6 7.2 9.4 13l3.6-3.6 7.4 7.4"/><path d="M15.4 16.8h5v-5"/>',
    chart: '<path d="M4 20h16"/><rect x="5.6" y="10.4" width="3.4" height="7" rx="1"/><rect x="10.3" y="5.6" width="3.4" height="11.8" rx="1"/><rect x="15" y="12.8" width="3.4" height="4.6" rx="1"/>',
    userPlus: '<circle cx="10" cy="8.2" r="3.6"/><path d="M3.8 20.2c0-3.4 2.8-5.8 6.2-5.8s6.2 2.4 6.2 5.8"/><path d="M18.4 8.4v5.2M15.8 11h5.2"/>',
    percent: '<path d="M18.6 5.4 5.4 18.6"/><circle cx="7.6" cy="7.6" r="2.2"/><circle cx="16.4" cy="16.4" r="2.2"/>',
    door: '<path d="M5.6 20.4V5.6a2 2 0 0 1 2-2h8.8a2 2 0 0 1 2 2v14.8"/><path d="M3.6 20.4h16.8"/><path d="M14.2 12.4v.01"/>',
    cozinha: '<path d="M4.4 10.8h15.2v4.4a3.4 3.4 0 0 1-3.4 3.4H7.8a3.4 3.4 0 0 1-3.4-3.4z"/><path d="M4.4 13.2H3M19.6 13.2H21"/><path d="M9.6 8c.9-.8.1-1.8 1-2.6M14.2 8c.9-.8.1-1.8 1-2.6"/>',
    sofa: '<path d="M5 11.2V8.6a2.4 2.4 0 0 1 2.4-2.4h9.2A2.4 2.4 0 0 1 19 8.6v2.6"/><path d="M3.4 13.6a2 2 0 0 1 2-2h13.2a2 2 0 0 1 2 2v3.2a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1z"/><path d="M6 17.8v1.8M18 17.8v1.8"/>',
    flag: '<path d="M5.4 20.6V4.2"/><path d="M5.4 4.6c4-2.2 6.6 2 11.2-.4v9c-4.6 2.4-7.2-1.8-11.2.4"/>',
    calendarCheck: '<rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.4"/><path d="M3.6 9.8h16.8M8.4 3.4v3.4M15.6 3.4v3.4"/><path d="m9.2 14.6 2 2 3.8-4"/>',
    inbox: '<path d="M3.6 13.4h4.2l1.6 2.6h5.2l1.6-2.6h4.2"/><path d="M5.6 5.6h12.8a2 2 0 0 1 2 2v10.8a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2V7.6a2 2 0 0 1 2-2z"/>',
    megaphone: '<path d="M4 10.4v3.2a1.6 1.6 0 0 0 1.6 1.6H8l7.6 4V4.8L8 8.8H5.6A1.6 1.6 0 0 0 4 10.4z"/><path d="M18.4 9.4a3.2 3.2 0 0 1 0 5.2"/><path d="M8.4 15.4 9.6 20"/>',
    qr: '<rect x="3.6" y="3.6" width="6.4" height="6.4" rx="1.4"/><rect x="14" y="3.6" width="6.4" height="6.4" rx="1.4"/><rect x="3.6" y="14" width="6.4" height="6.4" rx="1.4"/><path d="M14 14h2.6v2.6H14zM17.8 14h2.6M14 17.8v2.6M17.8 17.8h2.6v2.6"/>',
    safe: '<rect x="3.6" y="4.4" width="16.8" height="15.2" rx="2.6"/><circle cx="12" cy="12" r="3.4"/><path d="M12 8.6v1.2M12 14.2v1.2M8.6 12h1.2M14.2 12h1.2"/><path d="M6.8 19.6v1.4M17.2 19.6v1.4"/>'

  };

  var ALIASES = {
    "message": "chat", "library": "layers", "send": "arrowUp", "stop-square": "stop",
    "regenerate": "refresh", "variation": "wand", "web": "globeSearch", "model": "cpu",
    "attachment": "attach", "spinner": "loader", "dots": "more", "warning": "alertTriangle",
    "error": "alertCircle", "success": "checkCircle", "expand": "maximize",
    "quarto": "bed", "imovel": "building", "predio": "building", "renda": "euro",
    "contrato": "contract", "manutencao": "wrench", "morada": "mapPin",
    "recibo": "receipt", "chave": "key", "area": "ruler", "inquilino": "user"
  };

  /* --- Marca ------------------------------------------------------------
     O simbolo da Hooses e a unica excecao ao estilo de linha: e preenchido e
     tem a sua propria grelha. Usa-se com .o-icon--filled, que icon() poe
     sozinho. Nunca se traca, nunca se roda, nunca se recolore por partes.  */
  var BRAND = {
    hooses: { viewBox: "0 0 90 108", body: '<path d="M89.9996 24.9228V35.9997H79.9996V30.7276L61.2391 20.7515L42.0655 10.7753L42 10.8091V0.00270414L42.0655 0.143328L42.1336 0L66.0666 12.4614L89.9996 24.9228Z"/><path d="M33.6749 45.347H48.7248V25.9998L58.3997 30.4019V48.9995V89.9992H48.7248V54.2633H33.6749L33.6749 71.9993H24L24 0H33.6749V45.347Z"/><path d="M89.999 107.999H48V97.9996H72V45.9996H82V97.9996H89.999V107.999ZM16 20.9996L9.54492 24.7936V79.9987H34V89.9987H0V18.4498H0.102539L0 18.2194L16 9.19495V20.9996Z"/>' }
  };
  var FILLED = { hooses: true };

  function resolve(name) {
    var key = ALIASES[name] || name;
    if (P[key] || BRAND[key]) return key;
    /* aceita kebab-case: alert-triangle -> alertTriangle */
    var camel = key.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
    return P[camel] ? camel : null;
  }

  function buildSprite() {
    var parts = [];
    for (var name in P) {
      if (!Object.prototype.hasOwnProperty.call(P, name)) continue;
      parts.push('<symbol id="i-' + name + '" viewBox="0 0 24 24">' + P[name] + "</symbol>");
    }
    for (var b in BRAND) {
      if (!Object.prototype.hasOwnProperty.call(BRAND, b)) continue;
      parts.push('<symbol id="i-' + b + '" viewBox="' + BRAND[b].viewBox + '">' + BRAND[b].body + "</symbol>");
    }
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    svg.innerHTML = parts.join("");
    document.body.insertBefore(svg, document.body.firstChild);
  }

  /** Devolve o markup de um icone. */
  function icon(name, cls) {
    var key = resolve(name);
    if (!key) {
      console.warn('[Hooses] icone desconhecido: "' + name + '"');
      key = "alertCircle";
    }
    var classes = cls || "o-icon";
    if (FILLED[key] && classes.indexOf("o-icon--filled") < 0) classes += " o-icon--filled";
    return '<svg class="' + classes + '" aria-hidden="true"><use href="#i-' + key + '"></use></svg>';
  }

  /** Lista de nomes disponiveis (usada pelo catalogo). */
  function iconNames() { return Object.keys(P).concat(Object.keys(BRAND)); }

  global.Hooses = global.Hooses || {};
  global.Hooses.icon = icon;
  global.Hooses.iconNames = iconNames;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildSprite);
  } else {
    buildSprite();
  }
})(window);
