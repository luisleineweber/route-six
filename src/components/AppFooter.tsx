import { ArrowUp } from 'lucide-react';
import { assetUrl } from '../data/asset-url';
import { GithubMark } from './GithubMark';
import { RouteSixMark } from './RouteSixMark';
import { useI18n } from '../i18n/use-i18n';

const repositoryUrl = 'https://github.com/luisleineweber/route-six';
export function AppFooter() {
  const { t } = useI18n();
  const newTab = <span className="sr-only">{t('footer.opensInNewTab')}</span>;
  return <footer className="app-footer">
    <div className="footer-inner">
      <div className="footer-top">
        <p className="footer-brand"><RouteSixMark />Route Six</p>
        <p className="footer-session">{t('footer.sessionNote')}</p>
        <div className="footer-links">
          <a className="footer-github" href={repositoryUrl} target="_blank" rel="noopener noreferrer"><GithubMark /><span className="footer-github-label">{t('footer.viewOnGithub')}</span>{newTab}</a>
          <a className="footer-link" href="#main">{t('footer.backToPlanner')}<ArrowUp size={16} aria-hidden="true" /></a>
        </div>
      </div>
      <div className="footer-meta">
        <p className="footer-credits">
          {t('footer.spritesFrom')} <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noopener noreferrer">PokeAPI{newTab}</a>
          {' · '}Type icons by <a href="https://github.com/partywhale/pokemon-type-icons" target="_blank" rel="noopener noreferrer">partywhale{newTab}</a>
          {' '}(<a href={assetUrl('/types/LICENSE.txt')} target="_blank" rel="noopener noreferrer">MIT licence{newTab}</a>)
        </p>
        <p>{t('footer.disclaimer')}</p>
      </div>
    </div>
  </footer>;
}
