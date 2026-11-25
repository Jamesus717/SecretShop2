import { Link } from 'react-router-dom';
import { PATCH_LATEST, PATCH_LATEST_PATH } from '../data/patches/meta';
import styles from './LiveStrip.module.css';

/** One line under the nav, on every page. Later: next match. */
export default function LiveStrip() {
  return (
    <div className={styles.strip}>
      <div className={`container ${styles.inner}`}>
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.text}>
          <strong>Patch {PATCH_LATEST}</strong> is out. See what changed.
        </span>
        <Link to={PATCH_LATEST_PATH} className={styles.link}>Read the patch</Link>
      </div>
    </div>
  );
}
