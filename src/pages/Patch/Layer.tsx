import { heroLines, layerCounts, scoreLines, verdictFor } from '../../data/patches/helpers.mjs';
import type { Patch } from '../../data/patches';
import { PATCH_LATEST } from '../../data/patches/meta';
import { HeroDiff, HeroHead } from './Heroes';
import { CreepCard, Empty, ItemCard, Sections } from './Lists';
import { latestLayer, layerEntryCount, viewLayer } from './patchSearch';
import styles from './Patch.module.css';

/** "What changed in 7.42a": the follow-up's own changes, grouped, in Valve's words. */
export default function Layer({ patch, q, date }: { patch: Patch; q: string; date: string }) {
  const layer = latestLayer(patch);
  if (!layer) return <Empty what="follow-up changes" />;
  const v = viewLayer(layer, q);
  const counts = layerCounts(layer);

  return (
    <div className={styles.stack}>
      <div>
        <h2 className={styles.h2}>What changed in {PATCH_LATEST}</h2>
        <p className={styles.layerIntro}>
          {PATCH_LATEST} landed on {date}, on top of {patch.version}. This tab is only its changes. Everywhere else on this page they sit
          after the {patch.version} lines, with a <span className={styles.layerTag}>{PATCH_LATEST}</span> label.
        </p>
        {!q && (
          <dl className={`${styles.stats} ${styles.layerStats}`}>
            <div><dt>Heroes</dt><dd>{counts.heroes}</dd></div>
            <div><dt>Items</dt><dd>{counts.items}</dd></div>
            <div><dt>Neutral items</dt><dd>{counts.neutralItems}</dd></div>
            <div><dt>Changes in all</dt><dd>{counts.lines}</dd></div>
          </dl>
        )}
      </div>

      {layerEntryCount(v) === 0 && <Empty what={`${PATCH_LATEST} changes`} />}

      {v.general.length > 0 && (
        <section aria-label="General">
          <h2 className={styles.h2}>General <span className={styles.n}>{v.general.length}</span></h2>
          <Sections views={v.general} q={q} />
        </section>
      )}

      {v.items.length > 0 && (
        <section aria-label="Items">
          <h2 className={styles.h2}>Items <span className={styles.n}>{v.items.length}</span></h2>
          <div className={styles.cards}>{v.items.map((x) => <ItemCard key={x.item.id} v={x} q={q} />)}</div>
        </section>
      )}

      {(v.neutralItems.length > 0 || v.neutralSections.length > 0) && (
        <section aria-label="Neutral items">
          <h2 className={styles.h2}>Neutral items <span className={styles.n}>{v.neutralItems.length + v.neutralSections.length}</span></h2>
          {v.neutralSections.length > 0 && <Sections views={v.neutralSections} q={q} />}
          <div className={styles.cards}>{v.neutralItems.map((x) => <ItemCard key={x.item.id} v={x} q={q} />)}</div>
        </section>
      )}

      {(v.creeps.length > 0 || v.creepSections.length > 0) && (
        <section aria-label="Neutral creeps">
          <h2 className={styles.h2}>Neutral creeps <span className={styles.n}>{v.creeps.length + v.creepSections.length}</span></h2>
          {v.creepSections.length > 0 && <Sections views={v.creepSections} q={q} />}
          <div className={styles.cards}>{v.creeps.map((x) => <CreepCard key={x.creep.shortName} v={x} q={q} />)}</div>
        </section>
      )}

      {v.heroes.length > 0 && (
        <section aria-label="Heroes">
          <h2 className={styles.h2}>Heroes <span className={styles.n}>{v.heroes.length}</span></h2>
          <div className={styles.cards}>
            {v.heroes.map((hv) => (
              <article key={hv.hero.shortName} className={styles.card}>
                <HeroHead v={hv} verdict={verdictFor(scoreLines(heroLines(hv.hero)))} q={q} />
                <HeroDiff v={hv} q={q} />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
