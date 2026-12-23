// SPDX-License-Identifier: MIT
// Keep the original Vector and Photo swatches available alongside the themed sets.
const collections = {
  'Studio': [
    ['Studio Ink', '142F47 4979C2 91C9BF FF603D FFCC58 FBF2DE FFFFFF 17181A'],
    ['Studio Paint', '191922 82895A 4C7873 A4492E FF8B39 D9AD73 F2E9D8 FFFFFF']
  ],
  'Identity': [
    ['Vermilion', '192E32 EB5237 E79627 EFAC4B F6E2D7 FCFBF7'],
    ['Blueprint', '1C2E4D 243D75 2F5565 4A86BF 76BDF1 DEE9F3'],
    ['Jade', '0E4039 114D43 086C5B 24AB8B D7EDE3 FCFBF7'],
    ['Lantern', '522529 AB3B30 EE9641 FFD36E F9EACF FCFBF7'],
    ['Iris', '2F253D 442954 535294 C96786 EBE4F3 FCFBF7'],
    ['Saffron', '262320 312A25 F05E27 F3AE2F FCE9C9 FCFBF7']
  ],
  'Tonal': [
    ['Grayscale', '000000 333333 666666 999999 CCCCCC FFFFFF'],
    ['Graphite', '12151A 2B3039 525866 87909F BFC7D1 F2F5F9'],
    ['Limestone', '38342F 676157 938C81 B7B2A7 DDD9CE F9F8F0'],
    ['Sepia', '291C15 5A3927 8F5B3A B77F55 DDAE81 F6E2BD'],
    ['Cyanotype', '081A40 12366C 175695 4189B9 9ACADF EAF7FA'],
    ['Blackberry', '200E24 442145 723D6E A76A98 D4A9C7 F9E9F2']
  ],
  'Landscape': [
    ['Redwood', '122E27 32614A A8B887 C66C3B 7F3727 F1E4BB'],
    ['Sierra', '233440 4C776E 9BBFB7 D6E3DB CBA970 826044'],
    ['Wildflower', '343D34 7C9256 DFCB80 FF9A5D D276A1 E4DDEB'],
    ['Rain Garden', '1C3837 46705C 92B68D D9E2C8 B9B0CF 61577F'],
    ['Lichen', '293029 666347 B4B374 E4D6A6 A2AE9B F8F4DA'],
    ['Poppy Hill', '1A3047 3A7399 A7C7D7 808C3B F88A16 F4DFB9']
  ],
  'Coast': [
    ['Golden Gate', '1E3544 6D93A3 B9D6DF F4E7CF E65B39 9D3625'],
    ['Sea Glass', '183642 277674 7CC5B5 C8E8DB F9F6E4 DEAA96'],
    ['Tidepool', '201839 324872 1B98A0 90F1C9 FFE370 F4727E'],
    ['Capri', '102968 1762C7 35A9CF D5EFEF F5CF24 FFFFF4'],
    ['Sandbar', '485B60 A2B6B0 EDEADB D7C3A3 BA8B6B 704734'],
    ['Salt Air', '335E76 88A8CC C4D7ED F9ECE2 F6BFC2 D67F77']
  ],
  'Earth & clay': [
    ['Adobe', '3B2021 913D2E CA694B E19E75 F3D7AE 49706C'],
    ['Joshua Tree', '342046 8B577A CE7A6B EDA764 FFE6AC 4C5745'],
    ['Copper', '102C32 106364 6AA497 B65D32 EE9A51 FBEACD'],
    ['Rose Quartz', '603C43 9E625E D9A4A0 F3DBCE BFB7A9 66756C'],
    ['Olive Grove', '383920 6F732E A3AA60 F1EBB7 EAA541 A6472E'],
    ['Kiln', '232221 6B403E B4412B D67B42 DBAE6B EFE6DA']
  ],
  'Editorial': [
    ['Newsprint', '131516 474A4C ABA9A3 F2EFE7 D81E28 223F93'],
    ['Oxblood', '270D17 601329 9F2D40 D3938B D4B472 F4E9D6'],
    ['Matcha', '202D20 567146 D3E4AB FBF6D9 D5ACDE 765E7A'],
    ['Ballet', '2F2631 77676C BDA8AB EAC9C6 F8ECE6 A12542'],
    ['Cobalt', '0F1434 143FC9 7096F2 E5EBFF FDF9EF F35424'],
    ['Bookcloth', '153B3B 356E65 A4C7AD E7C87B AB7942 F6EFDC']
  ],
  'Pop': [
    ['Screen Print', '15141A 184CFC FF393E FFCE0B F8F3DE 14A776'],
    ['Bubblegum', '5E0D80 C230BC FA62AE FFB6BE FFE47E 63DEE5'],
    ['Citrus', '113D38 2C9436 B9E70A FFF030 FF9900 FF4D22'],
    ['Pool Party', '201171 5B47F6 02BCEC 22F3BE FF8271 FFF14B'],
    ['Candy Shop', '802556 EA4071 FFA39F FBE29B B8E6DE 7E86D6'],
    ['Track Day', '161D2E 2E4364 E2391B FF7705 E2FF47 FFFFFF']
  ],
  'After dark': [
    ['Neon Alley', '08091C 311863 6C26D5 F10088 FF6584 00F5FC'],
    ['Aurora', '071627 112F49 3046A2 915FE8 18CD9D 9BFFD6'],
    ['Night Market', '191D24 372032 A8214A FF5045 FFBF46 0AA89C'],
    ['Ultraviolet', '100723 2C105B 5527C8 8E69FA C0B2FD E7FC6A'],
    ['Blue Hour', '0B132D 203867 495E93 9775A5 EE8E85 FFCE96'],
    ['Darkroom', '09090B 260C0C 581419 A51720 F22C23 FF9B67']
  ]
};

export const palettes = Object.values(collections).flat().map(([name, hex]) => ({
  name, colors: hex.split(' ').map(value => '#' + value)
}));

export function mountPalettes(host, {choose}) {
  let current = host.closest('.jp') ? 1 : 0;
  let color = '';
  host.classList.add('je-palettes');
  host.innerHTML = `
    <div class="pal-tools">
      <button type="button" class="pal-open" aria-haspopup="dialog">
        <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 2h5v5H2z M11 2h5v5h-5z M2 11h5v5H2z M11 11h5v5h-5z"/></svg>
        <span aria-live="polite"></span>
      </button>
      <button type="button" data-step="-1" title="Previous palette" aria-label="Previous palette"></button>
      <button type="button" data-step="1" title="Next palette" aria-label="Next palette"></button>
    </div>
    <div class="pal-strip" role="group"></div>
    <dialog class="pal-gallery" aria-label="Color palettes">
      <header><h2>Color palettes</h2><span>${palettes.length}</span>
        <button type="button" aria-label="Close palettes">×</button>
      </header>
      <div class="pal-groups"></div>
    </dialog>`;

  const open = host.querySelector('.pal-open');
  const strip = host.querySelector('.pal-strip');
  const gallery = host.querySelector('dialog');
  const groups = gallery.querySelector('.pal-groups');
  let index = 0;
  groups.innerHTML = Object.entries(collections).map(([title, sets]) =>
    `<h3>${title}</h3>` + sets.map(() => {
      const {name, colors} = palettes[index];
      return `<button type="button" data-palette="${index++}">
        <span aria-hidden="true">${colors.map(c => `<i style="background:${c}"></i>`).join('')}</span>${name}
      </button>`;
    }).join('')
  ).join('');

  function set(value) {
    color = String(value).toUpperCase();
    for (const b of strip.children) b.setAttribute('aria-pressed', b.dataset.hex === color);
  }

  function show(next) {
    current = (next + palettes.length) % palettes.length;
    const {name, colors} = palettes[current];
    open.querySelector('span').textContent = name;
    open.title = 'Browse all ' + palettes.length + ' palettes';
    open.setAttribute('aria-label', 'Browse color palettes, current palette ' + name);
    strip.setAttribute('aria-label', name + ' swatches');
    strip.innerHTML = colors.map(hex =>
      `<button type="button" data-hex="${hex}" title="${hex}" aria-label="${hex}" style="background:${hex}"></button>`
    ).join('');
    set(color);
  }

  open.onclick = () => {
    const active = groups.querySelector(`[data-palette="${current}"]`);
    groups.querySelector('[aria-current]')?.removeAttribute('aria-current');
    active.setAttribute('aria-current', 'true');
    gallery.showModal();
    active.focus({preventScroll:true});
    active.scrollIntoView({block:'nearest'});
  };
  gallery.querySelector('header button').onclick = () => gallery.close();
  // Keep gallery keys and clicks out of the editor's delegated tool handlers.
  gallery.onkeydown = event => event.stopPropagation();
  host.onclick = event => {
    event.stopPropagation();
    const button = event.target.closest('button');
    if (!button) return;
    const {step, palette, hex} = button.dataset;
    if (step) show(current + Number(step));
    else if (palette !== undefined) {
      show(Number(palette));
      gallery.close();
    } else if (hex) {
      set(hex);
      choose(hex);
    }
  };
  show(current);
  return {set};
}
