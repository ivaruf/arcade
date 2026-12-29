/**
 * names.js — what a gopher is called when others can see it.
 *
 * Strangers read these, many of them children, so a name is rolled for
 * everybody and typing one is the choice, not the task. A typed name is kept
 * to letters, a few digits, spaces, hyphens and apostrophes: no links, no
 * addresses, no telephone numbers. It is cleaned again on every device that
 * receives it, because the one that sent it may not be running this file.
 */
export const LONGEST = 18;
const KEY = 'arcade.name.v1';
const ROLL = {
  nb: [
    'Glade Raske Lure Modige Lodne Blide Stille Kvikke Søte Tøffe Ville Milde Runde Lykke'.split(' '),
    'Skyhopper Gulrot Snute Pjusken Vingefot Regnbue Potelabb Muldvarp Solstråle Nøtteknekk Tordensky Fjærlett Stjernestøv Bamsemums'.split(' '),
  ],
  en: [
    'Happy Speedy Sly Brave Fuzzy Bouncy Quiet Clever Sweet Tough Wild Gentle Round Lucky'.split(' '),
    'Cloudhop Carrot Snout Scruffy Wingfoot Rainbow Paws Digger Sunbeam Nutcrack Thunder Feather Stardust Biscuit'.split(' '),
  ],
};
const one = (list) => list[Math.floor(Math.random() * list.length)];

/** A random name, never the one already showing, or the die would seem broken. */
export function roll(lang, not = '') {
  const [first, last] = ROLL[lang] ?? ROLL.nb;
  let name;
  do name = `${one(first)} ${one(last)}`; while (name === not);
  return name;
}

export function clean(s) {
  if (typeof s !== 'string') return '';
  let digits = 0;
  const kept = [...s.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ')]
    .filter((c) => (/\d/.test(c) ? ++digits <= 3 : /[\p{Script=Latin} '’-]/u.test(c)));
  return kept.join('').replace(/ +/g, ' ').trim().slice(0, LONGEST).trim();
}

export function savedName() {
  try { return clean(localStorage.getItem(KEY) ?? ''); } catch { return ''; }
}
export function saveName(name) {
  try { localStorage.setItem(KEY, name); } catch { /* it lasts this visit only */ }
}
export const TEST = { ROLL };
