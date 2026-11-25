import { FRIGUYS_URL } from '../config';

/** Sponsors and partners: the home "Supported by" banner + cards, and the header icons. */
export interface Sponsor {
  name: string;
  /** Website. null = no site yet (shown without a link). */
  href: string | null;
  /** Banner logo (light-on-dark art; it sits on a dark plate). */
  img: string;
  /** Small header icon (falls back to img). */
  icon?: string;
  /** Tall logos need a taller slot in the banner. */
  tall?: boolean;
  text: string;
  /** Optional bullet list shown under the text on the card. */
  points?: string[];
  /** Extra link shown on the card, e.g. a Discord invite. */
  extra?: { label: string; href: string };
}

/** Pure so a test can prove null => no link, URL => link. */
export function buildSponsors(friguysUrl: string | null): Sponsor[] {
  return [
    {
      name: 'Imprint Esports',
      href: 'https://imprint.gg/',
      img: '/assets/sponsoredimages/ImprintEsports/img1.png',
      icon: '/assets/sponsoredimages/ImprintEsports/img3.png',
      text: 'We use Imprint Esports to provide the data and statistics for our tournament website, SecretLeague tournament and streams.',
      points: [
        'Providing match data, player ratings and team ratings on our tournament website and in our Discord across SecretLeague tournament matches.',
        'Providing player, team and hero leaderboards (by average Imprint Rating) on our tournament website.',
        'Providing player, team and hero statistics on our SecretLeague tournament.',
        'Providing hero, role and team logo images on our livestreams and tournament website.',
      ],
    },
    {
      name: 'Dota 2 Ireland',
      href: 'https://dota2ireland.com/',
      img: '/assets/sponsoredimages/IDL/idlbanner.png',
      icon: '/assets/sponsoredimages/IDL/logo.png',
      text: 'The home of Irish Dota. We run the community Discord, host online and in-person events, and produce official merch. We also run the Irish Dota League, our flagship amateur league, now in its 7th season, with 26 teams across three divisions.',
    },
    {
      name: 'Duck It Games',
      href: 'https://duckitgames.co.uk/',
      img: '/assets/sponsoredimages/DuckIt/banner.webp',
      icon: '/assets/sponsoredimages/DuckIt/icon.webp',
      text: 'Duck It Games is a micro indie studio based in the UK run by one of our Admins, Lazy. Their goal is to empower everyone to make games while creating their own in the process! They pride themselves on equality and building exciting new experiences.',
      extra: { label: 'Duck It Games Discord', href: 'https://discord.gg/PVj5Db6P2M' },
    },
    {
      name: 'FriGuys',
      href: friguysUrl,
      img: '/assets/sponsoredimages/FriGuys/logo.webp',
      text: "FriGuys is a community founded by 3 mediocre humans turned pretty awful streamers. One of them being our lovely caster Falcus. The original idea? Friends, drinks, games on a certain day of the week. Since then it's expanded and changed into a broad community that plays everything from the latest friend slop, to first person shooters, dota 2 and even a successful sim racing team. While boozing may still be at our core, it's not essential and we've expanded far and away from simple Friday games with the boys.",
    },
  ];
}

export const SPONSORS: Sponsor[] = buildSponsors(FRIGUYS_URL);
