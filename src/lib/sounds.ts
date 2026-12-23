/** Who recorded the sounds (ADR-017 §4), for the credits on /how-i-built. The
 *  licence record, with what each file became, is `public/audio/LICENSES.md`;
 *  a new sound needs a row in both. */
export interface SoundCredit {
  used: string;
  title: string;
  by: string;
  href: string;
  licence: string;
  licenceHref: string;
}

const CC0 = {
  licence: "CC0",
  licenceHref: "https://creativecommons.org/publicdomain/zero/1.0/",
};
const freesound = (user: string, id: number) =>
  `https://freesound.org/people/${user}/sounds/${id}/`;

export const SOUND_CREDITS: SoundCredit[] = [
  {
    used: "Keys",
    title: "Keyboard_Tactile_8",
    by: "StavSounds",
    href: freesound("StavSounds", 766639),
    ...CC0,
  },
  {
    used: "Space bar",
    title: "Computer Keyboard - single key - type 6 - space bar",
    by: "yottasounds",
    href: freesound("yottasounds", 380144),
    ...CC0,
  },
  {
    used: "Space bar",
    title: "Laptopkeyboard_Type_4_Click",
    by: "hanasmusic",
    href: freesound("hanasmusic", 841435),
    ...CC0,
  },
  {
    used: "Space bar",
    title: "Keyboard Key",
    by: "cb9382",
    href: freesound("cb9382", 867745),
    ...CC0,
  },
  {
    used: "Mouse clicks",
    title: "MouseButtonRight",
    by: "firefreak",
    href: freesound("firefreak", 45646),
    licence: "CC BY 3.0",
    licenceHref: "https://creativecommons.org/licenses/by/3.0/",
  },
  {
    used: "Double clicks",
    title: "Double click on computer mouse",
    by: "Ralph0o7",
    href: freesound("Ralph0o7", 690301),
    ...CC0,
  },
  {
    used: "Power switch and hard drive",
    title: "HardDriveSpinup",
    by: "Danwardvs",
    href: freesound("Danwardvs", 432147),
    ...CC0,
  },
  {
    used: "Chair",
    title: "Rolling chair (SoundAction 235)",
    by: "alexarje",
    href: freesound("alexarje", 863213),
    licence: "CC BY 4.0",
    licenceHref: "https://creativecommons.org/licenses/by/4.0/",
  },
  {
    used: "Footsteps",
    title: "Footsteps on hollow wood",
    by: "florianreichelt",
    href: freesound("florianreichelt", 459970),
    ...CC0,
  },
  {
    used: "Lamp switch",
    title: "Floor Lamp Switch",
    by: "Filmscore",
    href: freesound("Filmscore", 828773),
    ...CC0,
  },
  {
    used: "Door",
    title: "door opening 1",
    by: "Bowen707",
    href: freesound("Bowen707", 418215),
    ...CC0,
  },
  {
    used: "Cats",
    title: "01 Cat Miauing",
    by: "aminut",
    href: freesound("aminut", 177615),
    ...CC0,
  },
  {
    used: "The metal track, an AI-generated piece",
    title: "Pixabay music 289729",
    by: "Metalica_Senthil",
    href: "https://pixabay.com/music/metal-metallica-289729/",
    licence: "Pixabay Content License",
    licenceHref: "https://pixabay.com/service/license-summary/",
  },
];
