import Button from '../../components/Button/Button';
import { SECRETSTATS_BEX_URL, SECRETSTATS_URL } from '../../config';
import styles from './NewHeroBanner.module.css';

/** New Dota hero (out 9 Dec 2026) + SecretStats, which is collecting its first games. Copy is data, so edits are one line. */
const HERO = {
  name: 'Bex & Bogg',
  role: 'Ranged Intelligence support',
  released: 'Out now: 9 December 2026',
};

export default function NewHeroBanner() {
  return (
    <section className={styles.banner} aria-labelledby="new-hero-title">
      <div className={`container ${styles.inner}`}>
        <div>
          <p className={styles.kicker}>New Dota hero</p>
          <h2 id="new-hero-title" className={styles.headline}>{HERO.name}</h2>
          <p className={styles.role}>{HERO.role}</p>
          <p className={styles.date}>{HERO.released}</p>
        </div>
        <aside className={styles.stats} aria-labelledby="secretstats-title">
          <p className={styles.tag}>New</p>
          <h3 id="secretstats-title" className={styles.statsTitle}>
            <a href={SECRETSTATS_URL} target="_blank" rel="noopener noreferrer">SecretStats</a>
          </h3>
          <p className={styles.statsText}>
            Our new Dota stats site. Early {HERO.name} item builds, worked out from real games.
          </p>
          <Button href={SECRETSTATS_BEX_URL} className={styles.cta}>
            Early {HERO.name} builds <span aria-hidden="true">→</span>
          </Button>
          <p className={styles.note}>Collecting games now: builds sharpen as more come in.</p>
        </aside>
      </div>
    </section>
  );
}
