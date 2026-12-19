// Small toy emblems on the shelf. Paths are fixed assets; user titles stay text.
const art = {
  school: ['#167e73','#65d6a8',`<path fill="#478abb" d="M15 37h50v20Q40 74 15 57Z"/><path fill="#ffe26b" d="M3 30 39 13 77 30 39 48Z"/><path fill="none" d="M39 30h29v21"/><circle cx="68" cy="55" r="5" fill="#ff804d"/>`],
  platformer: ['#aa481e','#ffac37',`<path fill="#d85339" d="m10 36 30 10 30-10v26L40 74 10 62Z"/><path fill="#ffcb3c" d="m10 36 30 10-8 11L2 46Zm60 0L40 46l9 11 29-11Z"/><path fill="#fff590" d="m39 3 6 11 14 2-10 10 2 13-12-6-12 6 3-13-10-10 13-2Z"/>`],
  racing: ['#b62041','#ff6450',`<path d="m14 70 12-59" stroke-width="6"/><path fill="#fff" d="M26 11c18-10 26 14 49 6l-7 36c-21 8-30-16-49-6Z"/><path fill="#243350" stroke="none" d="m26 11 12-1-2 13-12 1zm10 12 12 5-2 12-12-5zm14-8 12 4-2 12-12-3zm10 16 12-1-2 12-12 1zm-38 4h12l-2 11-12 1zm24 5 12 3-2 11-12-5Z"/>`],
  rpg: ['#176572','#40c8b3',`<path d="M12 35Q3 1 25 14l11 8h10l10-9Q78 2 67 38Q78 67 40 69 1 66 12 35Z" fill="#ffbd54"/><ellipse fill="#fff5d4" cx="40" cy="53" rx="18" ry="11"/><path d="M27 36v5m26-5v5m-16 7h6l-3 3Z" stroke-width="5"/>`],
  adventure: ['#3e388e','#8d83f5',`<path d="M32 13V5h16v8m-8 0v9" fill="#ffc965"/><circle cx="40" cy="45" r="29" fill="#ffbd51"/><circle cx="40" cy="45" r="22" fill="#fff6dd"/><path d="M40 28v17l12 6" fill="none" stroke-width="5"/>`],
  challenge: ['#b1275a','#ff7882',`<path d="M18 19H4q0 23 24 22m34-22h14Q74 41 52 41" fill="#ffe58a"/><path fill="#ffbe39" d="M16 12h48q-1 32-19 37v10l12 5v6H23v-6l12-5V49Q17 43 16 12Z"/><path fill="#fff" d="m40 19 4 7 8 1-6 6 1 8-7-4-7 4 1-8-6-6 8-1Z" stroke-width="2"/>`],
  cosy: ['#367949','#a1d97a',`<path fill="#fff0ba" d="M14 38h52v29H14Z"/><path fill="#f26c4d" d="m4 38 36-30 36 30-6 7L40 21 10 45Z"/><path fill="#56b59d" d="M24 67V49a7 7 0 0114 0v18Z"/><path fill="#86d8ff" d="M47 43h11v11H47Z"/>`],
  arcade: ['#59319c','#b084ff',`<path fill="#5571b8" d="M8 50h64v17H8Z"/><path fill="#fff1df" d="m8 50 10-13h46l8 13Z"/><path d="M28 40V20" stroke-width="7"/><circle fill="#ff6078" cx="28" cy="17" r="12"/><ellipse fill="#ffce45" cx="54" cy="42" rx="7" ry="4"/><path d="M16 58h14" stroke="#78f6eb"/>`],
};
export function dressCover(el,genre) {
  const item=art[genre]; if(!item) return;
  const [a,b,path]=item;
  el.classList.add('illustrated');
  el.style.background='linear-gradient(112deg,'+a+' 22%,'+b+')';
  el.insertAdjacentHTML('afterbegin',`<svg aria-hidden="true" viewBox="0 0 80 80" fill="#27334b" stroke="#27334b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`);
}
