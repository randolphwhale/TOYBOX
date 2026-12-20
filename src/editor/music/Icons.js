// Original line drawings for the instrument rack.
const paths={
  marimba:'<path d="M2 16h26M4 17l-2 4m24-4 2 4" stroke="currentColor"/><g stroke="#283960" stroke-width="1"><rect x="3" y="2" width="5" height="16" rx="2" fill="#ff9e51"/><rect x="9" y="4" width="5" height="14" rx="2" fill="#ffdc62"/><rect x="15" y="6" width="5" height="12" rx="2" fill="#94ebbc"/><rect x="21" y="8" width="5" height="10" rx="2" fill="#51ccf7"/></g>',
  vibes:'<path d="M12 5V3Q15-2 18 3V5" stroke="currentColor" fill="none"/><path d="M5 6h20l-3 12H8z" fill="#fff0a5"/><path d="M9 5h12l5 3H4zM8 19h14v2H8z" fill="#71dfbf"/><path d="M15 10l1 2 3 1-3 1-1 2-1-2-3-1 3-1z" stroke="none" fill="#f49743"/>',
  drum:'<path d="M4 9v9Q15 24 26 18V9" fill="#ff9977"/><path d="M4 9l4 10 5-8 5 9 5-9 3 7" stroke="#fff0ca" fill="none"/><ellipse cx="15" cy="9" rx="11" ry="4" fill="#fff2d5"/><path d="M14 8L4 1m14 7 8-7" stroke="currentColor"/>',
  sub:'<path d="M10 6Q3 3 5 10Q-1 15 7 20Q17 22 16 14Q24 12 19 7z" fill="#ffc45d"/><path d="M11 13L24 2l3 3-15 11z" fill="#a37850"/><circle cx="11" cy="13" r="3" fill="#26365b"/><path d="M4 15l4 3" stroke="#fff0d4"/>',
  custom:'<rect x="1" y="2" width="28" height="18" rx="4" fill="#203550"/><path d="M4 12h4l3-8 4 13 4-10 3 5h4" stroke="#9df6c7" fill="none"/>',
  other:'<path d="M8 16V5l16-3v12" stroke="currentColor" fill="none" stroke-width="3"/><path d="M8 8l16-3" stroke="currentColor"/><ellipse cx="6" cy="17" rx="4.5" ry="3.5" fill="#ffd054"/><ellipse cx="21" cy="15" rx="4.5" ry="3.5" fill="#64d8c7"/>'
};
export function instrumentIcon(voice){
  return '<svg viewBox="0 0 30 22" aria-hidden="true" stroke="#26365b" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">'+
    (Object.hasOwn(paths,voice)?paths[voice]:paths.other)+'</svg>';
}
