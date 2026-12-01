import { LAZY_LEAGUE_DISCORD_URL } from '../../config';
import styles from './LazyBanner.module.css';

// Source art is 1024x400; width/height reserve the space so nothing shifts while it loads.
const W = 1024;
const H = 400;

/** Lazy League test season: the whole banner invites people into its Discord. */
export default function LazyBanner() {
  return (
    <section className={styles.banner} aria-label="Lazy League">
      <div className="container">
        <a
          className={styles.link}
          href={LAZY_LEAGUE_DISCORD_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <picture>
            <source
              type="image/webp"
              srcSet="/assets/lazyleague/banner-640.webp 640w, /assets/lazyleague/banner-1024.webp 1024w"
              sizes="(min-width: 1104px) 1024px, calc(100vw - 32px)"
            />
            <img
              className={styles.img}
              src="/assets/lazyleague/banner-1024.png"
              width={W}
              height={H}
              alt="Lazy League: League HQ, Test Season"
              decoding="async"
            />
          </picture>
          <span className={styles.cta}>
            Lazy League is in testing: join the Discord <span aria-hidden="true">→</span>
          </span>
        </a>
      </div>
    </section>
  );
}
