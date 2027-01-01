import { useEffect, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LanguagePicker } from '../components/LanguagePicker';
import { language, t } from '../i18n';
import { ACTIVE } from '../player/Player';
import logo from './logo.svg';
import compass from './photos/compass.webp';
import control from './photos/control.webp';
import group from './photos/group.webp';
import runner from './photos/runner.webp';
import './landing.css';

const screens = import.meta.glob<string>('./screens/*.webp', { eager: true, import: 'default' });
const screen = (name: string) => screens[`./screens/${language}-${name}.webp`];

const REPO = 'https://github.com/LouisStefanuto/boussole';
const GUIDE = 'https://louisstefanuto.github.io/boussole/race.html';
const PHOTOGRAPHERS = [
  ['Hendrik Morkel', 'hendrikmorkel'],
  ['Jametlene Reskp', 'reskp'],
  ['Timur Shakerzianov', 'timur_shakerzianov'],
];

function join(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const code = String(new FormData(e.currentTarget).get('invite')).trim().toUpperCase();
  location.hash = `#/?invite=${encodeURIComponent(code)}`;
}

/** The three symbols of an orienteering course: start, control, finish. */
function CourseSymbol({ step }: { step: number }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="course-symbol">
      {step === 0 && <path d="M24 5 44 39H4Z" />}
      {step > 0 && <circle cx="24" cy="24" r="19" />}
      {step === 2 && <circle cx="24" cy="24" r="12" />}
    </svg>
  );
}

export default function Landing() {
  const text = t.landing;
  const racing = Boolean(localStorage.getItem(ACTIVE));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="landing">
      <header className="landing-bar">
        <img src={logo} alt="Boussole" />
        <nav>
          <a href="#/admin">{text.organiser}</a>
          <LanguagePicker />
        </nav>
      </header>

      <main>
        <section className="hero">
          <img className="hero-photo" src={runner} alt="" />
          <div className="hero-copy">
            <h1>{text.title}</h1>
            <p>{text.lead}</p>
            {racing ? (
              <Button asChild variant="accent" size="lg" className="justify-self-start">
                <a href="#/play">{text.resume}</a>
              </Button>
            ) : (
              <>
                <form onSubmit={join} className="join">
                  <Input name="invite" required aria-label={t.register.raceCode} placeholder={t.register.raceCode} autoCapitalize="characters" autoComplete="off" />
                  <Button type="submit" variant="accent">{text.join}</Button>
                </form>
                <p className="hero-hint">{text.noCode}</p>
              </>
            )}
          </div>
          <img className="phone hero-phone" src={screen('phone-race')} alt={text.phoneShot} />
        </section>

        <section className="band">
          <h2>{text.stepsTitle}</h2>
          <ol className="course">
            {text.steps.map((step, i) => (
              <li key={step.title}>
                <CourseSymbol step={i} />
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="band split-band">
          <div className="collage">
            <img className="collage-photo" src={control} alt="" loading="lazy" />
            <img className="phone collage-phone" src={screen('phone-ready')} alt="" loading="lazy" />
          </div>
          <div className="copy">
            <h2>{text.fieldTitle}</h2>
            <p>{text.fieldText}</p>
            <img className="inset-photo" src={compass} alt="" loading="lazy" />
          </div>
        </section>

        <section className="live">
          <div className="copy">
            <h2>{text.liveTitle}</h2>
            <p>{text.liveText}</p>
          </div>
          <img className="window" src={screen('admin-live')} alt={text.liveShot} loading="lazy" />
        </section>

        <section className="outro">
          <img src={group} alt="" loading="lazy" />
          <div>
            <h2>{text.outro}</h2>
            <Button asChild variant="accent" size="lg">
              <a href={GUIDE}>{text.guide}</a>
            </Button>
          </div>
        </section>
      </main>

      <footer className="landing-foot">
        <a href={REPO}>{text.source}</a>
        <p>
          {text.credits}:{' '}
          {PHOTOGRAPHERS.map(([name, user], i) => (
            <span key={user}>{i > 0 && ', '}<a href={`https://unsplash.com/@${user}`}>{name}</a></span>
          ))}
        </p>
      </footer>
    </div>
  );
}
